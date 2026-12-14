import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseSSEStream } from "../src/sse.ts";

/** 工具函数：把多个 Uint8Array 切片构造成模拟网络的 ReadableStream */
function makeByteStream(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<string[]> {
  const results: string[] = [];
  for await (const item of parseSSEStream(stream)) {
    results.push(item);
  }
  return results;
}

describe("parseSSEStream（离线边界测试 · 无需 API Key）", () => {
  const enc = new TextEncoder();

  it("1. 正常解析多条 data 帧并在 [DONE] 处终止", async () => {
    const raw = [
      'data: {"id":1,"delta":"Hi"}\n\n',
      'data: {"id":2,"delta":"!"}\n\n',
      "data: [DONE]\n\n",
      'data: {"should":"be_ignored"}\n\n',
    ].join("");

    const frames = await collect(makeByteStream([enc.encode(raw)]));
    assert.deepEqual(frames, ['{"id":1,"delta":"Hi"}', '{"id":2,"delta":"!"}']);
  });

  it("2. 正确处理跨 chunk 断包（半行 JSON 被拆分到两个 TCP 包）", async () => {
    const frames = await collect(
      makeByteStream([
        enc.encode('data: {"hel'),
        enc.encode('lo":"world"}\n\ndata: [DONE]\n\n'),
      ]),
    );
    assert.deepEqual(frames, ['{"hello":"world"}']);
  });

  it("3. 正确处理跨 chunk 劈开的中文 UTF-8 多字节字符（不能出乱码！）", async () => {
    // "你好" 的 UTF-8 共 6 字节，故意从第 2 字节处劈开！
    const fullBytes = enc.encode('data: {"text":"你好"}\n\n');
    const splitAt = enc.encode('data: {"text":"').length + 2;
    const part1 = fullBytes.slice(0, splitAt);
    const part2 = fullBytes.slice(splitAt);

    const frames = await collect(makeByteStream([part1, part2]));
    assert.deepEqual(frames, ['{"text":"你好"}']);
  });

  it("4. 忽略 SSE 心跳注释行 (: keep-alive) 并兼容 CRLF (\\r\\n)", async () => {
    const raw = ": keep-alive\r\n\r\ndata: {\"ok\":true}\r\n\r\n";
    const frames = await collect(makeByteStream([enc.encode(raw)]));
    assert.deepEqual(frames, ['{"ok":true}']);
  });

  it("5. 流结束时没有尾随换行符也不丢最后一条数据", async () => {
    const raw = 'data: {"last":true}';
    const frames = await collect(makeByteStream([enc.encode(raw)]));
    assert.deepEqual(frames, ['{"last":true}']);
  });
});
