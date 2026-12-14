import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import type { ContentBlock, Message } from "./types.ts";
import { DeepSeekProvider, buildDeepSeekPayload } from "./providers/deepseek.ts";
import { SessionTelemetry } from "./telemetry.ts";

/**
 * MiniHarness v0.1 — 零框架交互式多轮 CLI
 *
 * 运行方式（先复制 .env.example 为 .env 并填入 DEEPSEEK_API_KEY）：
 *   npm start
 *
 * 内置命令：
 *   /model     在 deepseek-chat 与 deepseek-reasoner 之间实时切换
 *   /history   打印下一轮将会全量重传的原始 JSON 请求体（直击「无状态 API」真相！）
 *   /clear     清空对话历史与统计
 *   /exit      退出程序
 */

const SYSTEM_PROMPT = [
  "You are MiniHarness v0.1, a concise and rigorous software engineering assistant.",
  "Answer clearly and directly.",
].join("\n");

async function main(): Promise<void> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey || apiKey === "sk-your-deepseek-api-key-here") {
    console.error(
      "错误：未检测到有效的 DEEPSEEK_API_KEY。\n请先复制 .env.example 为 .env，并填入你的真实 DeepSeek API Key。",
    );
    process.exit(1);
  }

  const provider = new DeepSeekProvider({
    apiKey,
    baseUrl: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
  });

  let currentModel = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";
  const messages: Message[] = [];
  const telemetry = new SessionTelemetry();

  const rl = createInterface({ input, output });

  console.log("==========================================================");
  console.log("  MiniHarness v0.1 — Zero-Framework Streaming LLM CLI");
  console.log(`  Provider: ${provider.name} | Model: ${currentModel}`);
  console.log("  Commands: /model  /history  /clear  /exit");
  console.log("==========================================================\n");

  try {
    while (true) {
      const userText = (await rl.question("You > ")).trim();
      if (!userText) continue;

      if (userText === "/exit" || userText === "/quit") {
        console.log("Bye!");
        break;
      }

      if (userText === "/clear") {
        messages.length = 0;
        telemetry.reset();
        console.log("[System] 已清空历史消息与统计。\n");
        continue;
      }

      if (userText === "/model") {
        currentModel =
          currentModel === "deepseek-chat" ? "deepseek-reasoner" : "deepseek-chat";
        console.log(`[System] 已切换模型为: ${currentModel}\n`);
        continue;
      }

      if (userText === "/history") {
        const preview = buildDeepSeekPayload({
          model: currentModel,
          system: SYSTEM_PROMPT,
          messages,
        });
        console.log("\n--- 下一轮将发送给 API 的完整历史上下文（Wire JSON） ---");
        console.log(JSON.stringify(preview, null, 2));
        console.log("---------------------------------------------------------\n");
        continue;
      }

      // 将用户输入追加到有状态的客户端历史中
      messages.push({
        role: "user",
        content: [{ type: "text", text: userText }],
      });

      const startedAt = performance.now();
      let ttftMs: number | null = null;
      let thinkingBuffer = "";
      let textBuffer = "";
      let printedThinkingHeader = false;
      let printedAnswerHeader = false;
      let usage = null;

      try {
        for await (const event of provider.stream({
          model: currentModel,
          system: SYSTEM_PROMPT,
          messages,
        })) {
          if (event.type === "thinking_delta") {
            if (ttftMs === null) ttftMs = performance.now() - startedAt;
            if (!printedThinkingHeader) {
              process.stdout.write("\n[Thinking]\n");
              printedThinkingHeader = true;
            }
            thinkingBuffer += event.delta;
            process.stdout.write(event.delta);
          } else if (event.type === "text_delta") {
            if (ttftMs === null) ttftMs = performance.now() - startedAt;
            if (!printedAnswerHeader) {
              process.stdout.write(printedThinkingHeader ? "\n\n[Assistant]\n" : "\nAssistant > ");
              printedAnswerHeader = true;
            }
            textBuffer += event.delta;
            process.stdout.write(event.delta);
          } else if (event.type === "usage") {
            usage = event.usage;
          } else if (event.type === "done") {
            process.stdout.write("\n");
            if (event.stopReason === "max_tokens") {
              console.warn("[Warning] 输出触发 max_tokens 截断！");
            }
          }
        }

        const assistantBlocks: ContentBlock[] = [];
        if (thinkingBuffer.length > 0) {
          assistantBlocks.push({ type: "thinking", thinking: thinkingBuffer });
        }
        assistantBlocks.push({ type: "text", text: textBuffer });
        messages.push({ role: "assistant", content: assistantBlocks });

        const metrics = telemetry.recordTurn({
          model: currentModel,
          ttftMs,
          totalMs: performance.now() - startedAt,
          usage,
        });
        console.log(`\n${telemetry.formatTurnSummary(metrics)}\n`);
      } catch (err) {
        // 如果本次请求失败，把刚塞进去的 user 消息回滚，避免破坏对话交替顺序
        messages.pop();
        console.error("\n[Error]", err instanceof Error ? err.message : err, "\n");
      }
    }
  } finally {
    rl.close();
  }
}

await main();
