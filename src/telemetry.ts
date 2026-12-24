import type { UsageStats } from "./types.ts";

/**
 * MiniHarness v0.1 — 可观测遥测面板（TTFT / 耗时 / KV-Cache 命中率 / 费用与累计消耗）
 *
 * 10 年工程师第一原则：不可观测的系统，无法优化！
 * 从第 1 章起就养成盯紧 TTFT、Cache Hit Rate 和 Cumulative Input Tokens 的习惯。
 */

export interface TurnMetrics {
  turnIndex: number;
  model: string;
  ttftMs: number | null;
  totalMs: number;
  usage: UsageStats | null;
  cacheHitRate: number;
  estimatedCostUsd: number;
}

/**
 * 参考单价（USD / 1M tokens，可随 DeepSeek 官网最新定价微调）
 * 注意观察：Cache Hit 单价通常只有 Cache Miss 的 1/10！
 */
const PRICE_PER_MILLION_USD = {
  cacheHitInput: 0.028,
  cacheMissInput: 0.28,
  output: 0.42,
} as const;

export class SessionTelemetry {
  private turns: TurnMetrics[] = [];
  private cumulativePromptTokens = 0;
  private cumulativeCompletionTokens = 0;
  private cumulativeCostUsd = 0;

  /**
   * 你的任务（Lab 01 - Step 3）：
   * 1. 根据 usage 计算缓存命中率 cacheHitRate（0 ~ 1，注意防分母为 0！）
   * 2. 根据 PRICE_PER_MILLION_USD 计算本轮估算费用 estimatedCostUsd
   * 3. 累加 cumulativePromptTokens / cumulativeCompletionTokens / cumulativeCostUsd
   * 4. 返回 TurnMetrics 并记录到 this.turns
   */
  recordTurn(params: {
    model: string;
    ttftMs: number | null;
    totalMs: number;
    usage: UsageStats | null;
  }): TurnMetrics {
    const usage = params.usage;
    let cacheHitRate = 0;
    let estimatedCostUsd = 0;

    if (usage) {
      // TODO: 计算 cacheHitRate = cacheHitTokens / promptTokens（当 promptTokens > 0）
      // TODO: 计算 estimatedCostUsd =
      //   (cacheHitTokens * cacheHitInput + cacheMissTokens * cacheMissInput + completionTokens * output) / 1_000_000
      // TODO: 更新三个 cumulative* 累计值
      if (usage.promptTokens > 0) {
        cacheHitRate = usage.cacheHitTokens / usage.promptTokens;
      }
      estimatedCostUsd = (usage.cacheHitTokens * PRICE_PER_MILLION_USD.cacheHitInput 
        + usage.cacheMissTokens * PRICE_PER_MILLION_USD.cacheMissInput 
        + usage.completionTokens * PRICE_PER_MILLION_USD.output) 
        / 1_000_000;
      this.cumulativePromptTokens += usage.promptTokens;
      this.cumulativeCompletionTokens += usage.completionTokens;
      this.cumulativeCostUsd += estimatedCostUsd;  
    }

    const metrics: TurnMetrics = {
      turnIndex: this.turns.length + 1,
      model: params.model,
      ttftMs: params.ttftMs,
      totalMs: params.totalMs,
      usage,
      cacheHitRate,
      estimatedCostUsd,
    };

    this.turns.push(metrics);
    return metrics;
  }

  reset(): void {
    this.turns = [];
    this.cumulativePromptTokens = 0;
    this.cumulativeCompletionTokens = 0;
    this.cumulativeCostUsd = 0;
  }

  formatTurnSummary(m: TurnMetrics): string {
    const ttft = m.ttftMs !== null ? `${m.ttftMs.toFixed(0)}ms` : "N/A";
    const total = `${m.totalMs.toFixed(0)}ms`;
    if (!m.usage) {
      return `[Telemetry] model=${m.model} | TTFT=${ttft} | total=${total} | usage=N/A`;
    }
    const hitPct = `${(m.cacheHitRate * 100).toFixed(1)}%`;
    return [
      `[Turn #${m.turnIndex} | ${m.model}]`,
      `TTFT=${ttft} total=${total}`,
      `in=${m.usage.promptTokens} (cache_hit=${m.usage.cacheHitTokens} / ${hitPct})`,
      `out=${m.usage.completionTokens}`,
      `cost=$${m.estimatedCostUsd.toFixed(6)}`,
      `| Session累计 in=${this.cumulativePromptTokens} out=${this.cumulativeCompletionTokens} cost=$${this.cumulativeCostUsd.toFixed(6)}`,
    ].join(" ");
  }
}
