/**
 * MiniHarness v0.1 — 核心领域类型定义（对标 pi-ai 的最小统一协议层）
 *
 * 架构设计意图：
 * 1. 上层 Harness / CLI 永远只面向这里定义的统一结构编程，与 DeepSeek / OpenAI / Anthropic 具体 JSON 格式解耦。
 * 2. Message.content 设计为 ContentBlock[] 数组而非简单 string，
 *    为第 2 章加入 ToolUseBlock / ToolResultBlock 留出无缝扩展口！
 */

export type Role = "system" | "user" | "assistant" | "tool";

export interface TextBlock {
  type: "text";
  text: string;
}

export interface ThinkingBlock {
  type: "thinking";
  thinking: string;
  /** 某些模型（如 Claude）多轮工具调用回传思考块时需要加密签名，提前预留 */
  signature?: string;
}

/** v0.2 将在此联合类型中追加 ToolUseBlock | ToolResultBlock */
export type ContentBlock = TextBlock | ThinkingBlock;

export interface Message {
  role: Role;
  content: ContentBlock[];
}

export type StopReason =
  | "end_turn"
  | "tool_use"
  | "max_tokens"
  | "content_filter"
  | "error";

export interface UsageStats {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** DeepSeek 原生返回的磁盘前缀缓存命中 Token 数（降本核心指标！） */
  cacheHitTokens: number;
  /** DeepSeek 原生返回的未命中缓存、重新计算的 Token 数 */
  cacheMissTokens: number;
}

/**
 * 可辨识联合类型（Discriminated Union）：
 * 流式输出期间，Provider 逐帧 yield 这些标准化事件给上层 Harness。
 */
export type StreamEvent =
  | { type: "thinking_delta"; delta: string }
  | { type: "text_delta"; delta: string }
  | { type: "usage"; usage: UsageStats }
  | { type: "done"; stopReason: StopReason };

export interface StreamParams {
  model: string;
  system: string;
  messages: Message[];
  temperature?: number;
  maxTokens?: number;
  /** 为 Ch05 运行中打断（Cancellation & Steering）预留的取消信号 */
  signal?: AbortSignal;
}

export interface LLMProvider {
  readonly name: string;
  stream(params: StreamParams): AsyncIterable<StreamEvent>;
}
