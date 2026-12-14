---
title: 给 10 年软件工程师的 15 分钟 TypeScript 核心语法速通卡
tags:
  - typescript
  - cheatsheet
  - miniharness
status: active
created: 2026-12-13
---

# 给 10 年软件工程师的 15 分钟 TypeScript 速通卡（Agent Harness 实战版）

> [!info] 设计目的
> 你不需要花两周背诵 TypeScript 全部冷门特性。读懂 **Pi / DeepSeek Harness / Claude Code** 以及手写 **`MiniHarness`**，80% 的代码只用到下面 **7 个核心语法**！

---

## 1. 结构化类型（Structural Typing / 鸭子类型检查）

与 Java/C# 的「名义类型（Nominal Typing）」不同，TS 看**形状（字段和类型）**而不是看类名：

```typescript
// interface 与 type 90% 场景可互换；定义对象协议常用 interface，联合类型必须用 type
export interface UsageStats {
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number; // ? 表示可选字段（等价于 number | undefined）
}

// 任何包含 inputTokens 和 outputTokens 的对象都满足 UsageStats，无需显式 implements
const stats: UsageStats = { inputTokens: 120, outputTokens: 45 };
```

---

## 2. 可辨识联合类型（Discriminated Unions）— Agent 协议的灵魂！

这是你在 **Pi、Codex TS 协议、MCP SDK** 里每天都会见到的头号写法（类比 Rust 的 `enum` / Tagged Union）：

```typescript
export type StreamEvent =
  | { type: "text_delta"; delta: string }
  | { type: "thinking_delta"; delta: string }
  | { type: "usage"; stats: UsageStats }
  | { type: "done"; stopReason: "end_turn" | "tool_use" | "max_tokens" };

function handleEvent(ev: StreamEvent) {
  switch (ev.type) {
    case "text_delta":
      // TS 编译器自动收窄（Narrowing）类型：这里 ev.delta 必然是 string！
      process.stdout.write(ev.delta);
      break;
    case "usage":
      // 这里 ev.stats 必然存在，访问 ev.delta 会直接编译报错
      console.log(ev.stats.inputTokens);
      break;
    case "done":
      console.log("Stopped:", ev.stopReason);
      break;
  }
}
```

> [!tip] 为什么不用 `enum`？
> 现代 TS（尤其是 Node 24 原生类型剥离模式）全面推荐 **字符串字面量联合类型**（如 `type Role = "system" | "user" | "assistant" | "tool"`），零运行时代码生成、序列化 JSON 天然可读！

---

## 3. 异步生成器（`async function*` & `AsyncIterable<T>`）— 流式推理的优雅抽象

把 SSE 流、Agent 事件流建模成 `AsyncIterable`，消费端用 `for await (...)` 就能像遍历数组一样拉取实时 Token：

```typescript
// 生产者：用 async function* 和 yield 逐个产出事件
async function* streamNumbers(): AsyncGenerator<number> {
  yield 1;
  yield 2;
}

// 消费者：for await 自动等待每个异步块，而且随时可以 break 提前终止流
for await (const n of streamNumbers()) {
  console.log(n);
}
```

---

## 4. `null` / `undefined` 安全操作符（`?.` 与 `??`）

解析 LLM 返回的嵌套 JSON（如 `chunk.choices?.[0]?.delta?.content`）时极度好用：

```typescript
// ?. 可选链：任一层为 null/undefined 直接短路返回 undefined，绝不抛 NullPointerException
const delta = parsed.choices?.[0]?.delta?.content;

// ?? 空值合并：只在左侧为 null 或 undefined 时取右侧默认值（注意：0 和 "" 不会触发默认值！）
const hitTokens = usage.prompt_cache_hit_tokens ?? 0;
```

---

## 5. `AbortController` / `AbortSignal` — 贯穿全链路的优雅取消机制

类比 Go 的 `context.WithCancel` 或 C# 的 `CancellationToken`：

```typescript
const controller = new AbortController();

// 传给 fetch：一旦调用 controller.abort()，底层 TCP/HTTP 流立即干净中止
const response = await fetch("https://api.deepseek.com/chat/completions", {
  method: "POST",
  signal: controller.signal,
  // ...
});
```

---

## 6. Node 24 原生运行 `.ts` 的 3 条黄金约定

你本机是 **Node.js v24.17.0**，可以直接执行 `node src/cli.ts` 跑 TypeScript！只要遵守下面 3 条极简约定，就永远不会踩模块报错坑：

1. **导入仅用于类型的符号时写 `import type`**：
   ```typescript
   import type { Message, StreamEvent } from "./types.ts"; // 运行时会被直接抹掉
   import { parseSSEStream } from "./sse.ts";              // 运行时保留实际 JS 导入
   ```
2. **相对路径导入写明 `.ts` 后缀**：例如 `"./types.ts"`（Node 24 原生 ESM 要求显式后缀）。
3. **类字段显式声明，不用构造函数简写**：
   ```typescript
   export class DeepSeekProvider {
     private readonly apiKey: string;
     constructor(apiKey: string) {
       this.apiKey = apiKey;
     }
   }
   ```

---

## 7. 常用内置工具速查（零依赖！）

| 需求 | Node 24 内置模块 / API |
| :--- | :--- |
| 发起 HTTP 流式请求 | 全局 `fetch()` + `response.body` (`ReadableStream<Uint8Array>`) |
| 字节流转 UTF-8 文本（防多字节中文截断！） | 全局 `new TextDecoder("utf-8")` 配合 `decoder.decode(chunk, { stream: true })` |
| 加载 `.env` 密钥 | 启动命令直接加 `node --env-file=.env src/cli.ts` |
| 终端交互输入 | `import { createInterface } from "node:readline/promises"` |
| 计时（精确到毫秒） | 全局 `performance.now()` |
| 单元测试 | `import { describe, it } from "node:test"` + `import assert from "node:assert/strict"` |
