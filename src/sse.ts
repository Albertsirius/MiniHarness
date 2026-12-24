/**
 * MiniHarness v0.1 — 原生 SSE (Server-Sent Events) 流式帧解析器
 *
 * 为什么自己手写一次 SSE 解析？
 * 底层 HTTP 响应体是字节流（ReadableStream<Uint8Array>），TCP 分包完全不关心换行符或 UTF-8 字符边界：
 * - 一个中文字符（3字节）可能被劈成两个 TCP chunk；
 * - 一条 `data: {...}\n\n` JSON 帧可能被截断成半行；
 * - 一个 chunk 里可能粘着 3 条完整的 `data:` 事件（粘包）。
 *
 * 你的任务（Lab 01 - Step 1）：完成下面的 parseSSEStream，并用 `npm run test:sse` 跑通全部 5 个边界单测！
 */

export async function* parseSSEStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();

      if (done) {
        // 冲刷 TextDecoder 中可能残余的字节
        buffer += decoder.decode();
        break;
      }

      // TODO 1: 使用 decoder.decode(value, { stream: true }) 将字节块安全解码并追加到 buffer
      // （提示：必须传 { stream: true }，否则跨 chunk 劈开的中文 UTF-8 字节会变成乱码 ！）
      buffer += decoder.decode(value, {stream: true});
      // TODO 2: 按行切分 buffer（兼容 \r\n 和 \n），注意保留最后一条可能不完整的残行回到 buffer！
      // 例如：
      //   const lines = buffer.split(/\r?\n/);
      //   buffer = lines.pop() ?? "";
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      // TODO 3: 遍历完整行：
      //   - 忽略空行与以 ":" 开头的 SSE 心跳注释行（DeepSeek 高峰期会发送 ": keep-alive"！）
      //   - 仅处理以 "data:" 开头的行，去掉 "data:" 前缀并 trim()
      //   - 如果 payload === "[DONE]"，直接 return 结束生成器
      //   - 否则 yield payload（供上层 JSON.parse 解析）
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === "" || trimmed.startsWith(":")) {
          continue;
        }
        if (!trimmed.startsWith("data:")) {
          continue;
        }
        const payload = trimmed.slice(5).trim();
        if (payload === "") {
          continue;
        }
        if (payload === "[DONE]") {
          return;
        }
        yield payload;
      }
    }

    // TODO 4: 循环结束后，如果 buffer 里仍有残留的完整 "data:" 行，也别漏掉处理！
    const trimmed = buffer.trim();
    if (trimmed.startsWith("data:")) {
      const payload = trimmed.slice(5).trim();
      if (payload !== "" && payload !== "[DONE]") {
        yield payload;
      }
    }
    //void buffer;
  } finally { 
    reader.releaseLock();
  }
}
