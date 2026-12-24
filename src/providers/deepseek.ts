import type {
  LLMProvider,
  Message,
  StopReason,
  StreamEvent,
  StreamParams,
  UsageStats,
} from "../types.ts";
import { parseSSEStream } from "../sse.ts";

/** DeepSeek (OpenAI Chat Completions 兼容协议) 请求报文消息格式 */
export interface DeepSeekWireMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
}

/** DeepSeek SSE 单帧 JSON 结构（仅声明本阶段用到的字段） */
interface DeepSeekStreamChunk {
  choices?: Array<{
    delta?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    prompt_cache_hit_tokens?: number;
    prompt_cache_miss_tokens?: number;
  } | null;
}

export interface DeepSeekProviderConfig {
  apiKey: string;
  baseUrl?: string;
}

/**
 * 将内部统一 Message[] 翻译为 DeepSeek Wire 协议消息数组。
 *
 * 【真实 Harness 细节提醒】
 * 当使用 `deepseek-reasoner` 进行普通多轮对话（未带 tools 参数）时：
 * 必须只把 `type === "text"` 的内容拼接进 `content`，**不要**把上一轮的 `thinking` 块回传给 API！
 * （到第 2 章接入 Tool Calling 后，同一轮多步工具调用期间我们再专门处理 `reasoning_content` 回传。）
 */
export function buildDeepSeekPayload(params: StreamParams): {
  model: string;
  messages: DeepSeekWireMessage[];
  stream: true;
  stream_options: { include_usage: true };
  temperature?: number;
  max_tokens?: number;
} {
  const wireMessages: DeepSeekWireMessage[] = [];

  if (params.system.trim().length > 0) {
    wireMessages.push({ role: "system", content: params.system });
  }

  for (const msg of params.messages) {
    const textContent = msg.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    wireMessages.push({
      role: msg.role,
      content: textContent,
    });
  }

  return {
    model: params.model,
    messages: wireMessages,
    stream: true,
    stream_options: { include_usage: true },
    ...(params.temperature !== undefined ? { temperature: params.temperature } : {}),
    ...(params.maxTokens !== undefined ? { max_tokens: params.maxTokens } : {}),
  };
}

function mapFinishReason(reason: string | null | undefined): StopReason {
  switch (reason) {
    case "stop":
      return "end_turn";
    case "tool_calls":
      return "tool_use";
    case "length":
      return "max_tokens";
    case "content_filter":
      return "content_filter";
    default:
      return "end_turn";
  }
}

export class DeepSeekProvider implements LLMProvider {
  readonly name = "deepseek";
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(config: DeepSeekProviderConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl ?? "https://api.deepseek.com").replace(/\/+$/, "");
  }

  /**
   * 你的任务（Lab 01 - Step 2）：
   * 使用原生 fetch 调用 `${this.baseUrl}/chat/completions`，解析 SSE 流并逐帧 yield StreamEvent。
   */
  async *stream(params: StreamParams): AsyncIterable<StreamEvent> {
    const payload = buildDeepSeekPayload(params);

    // TODO 1: 使用全局 fetch() 发送 POST 请求：
    //   - URL: `${this.baseUrl}/chat/completions`
    //   - Headers:
    //       "Content-Type": "application/json"
    //       "Authorization": `Bearer ${this.apiKey}`
    //   - body: JSON.stringify(payload)
    //   - signal: params.signal
    //
    // 检查 !response.ok 时，读取 await response.text() 并抛出清晰错误（含 HTTP 状态码与错误信息）。
    // 检查 !response.body 时抛出错误。
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: params.signal,
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`请求失败 (HTTP ${response.status}): ${errText}`);
    }
    if (!response.body) {
      throw new Error("返回响应体为空 (response.body is null）");
    }
    // TODO 2: 使用 `for await (const rawData of parseSSEStream(response.body))` 迭代每一帧 JSON：
    //   - JSON.parse(rawData) as DeepSeekStreamChunk
    //   - 如果 choice?.delta?.reasoning_content 有值 → yield { type: "thinking_delta", delta: ... }
    //   - 如果 choice?.delta?.content 有值           → yield { type: "text_delta", delta: ... }
    //   - 如果 choice?.finish_reason 有值            → 记录 stopReason = mapFinishReason(...)
    //   - 如果 chunk.usage 存在                      → 组装 UsageStats 并 yield { type: "usage", usage }

    let stopReason: StopReason = "end_turn";

    for await (const rawData of parseSSEStream(response.body)) {
      const chunk = JSON.parse(rawData) as DeepSeekStreamChunk;
      const choice = chunk.choices?.[0];

      if (choice?.delta?.reasoning_content) {
        yield {type: "thinking_delta", delta: choice.delta.reasoning_content};
      }

      if (choice?.delta?.content) {
        yield {type: "text_delta", delta: choice.delta.content}
      }

      if (choice?.finish_reason) {
        stopReason = mapFinishReason(choice.finish_reason);
      }

      if (chunk.usage) {
        const usage: UsageStats = {
          promptTokens: chunk.usage.prompt_tokens ?? 0,
          completionTokens: chunk.usage.completion_tokens ?? 0,
          totalTokens: chunk.usage.total_tokens ?? 0,
          cacheHitTokens: chunk.usage.prompt_cache_hit_tokens ?? 0,
          cacheMissTokens: chunk.usage.prompt_cache_miss_tokens ?? 0,
        };
        yield {type: "usage", usage}; 
      }
    }
    // TODO 3: 流结束后，yield { type: "done", stopReason }
    yield {type: "done", stopReason};
    
  }
}
