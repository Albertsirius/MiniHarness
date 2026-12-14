---
title: MiniHarness 实战项目蓝图 (v0.1 → v1.0)
tags:
  - project
  - miniharness
  - roadmap
status: planning
created: 2026-12-13
---

# 主线演进项目：`MiniHarness` 工程蓝图（`v0.1` → `v1.0`）

返回总控台：[00-MOC-AI-Agent-Harness.md](../00-Course-Overview/00-MOC-AI-Agent-Harness.md) | 完整大纲：[01-Syllabus.md](../00-Course-Overview/01-Syllabus.md)

![MiniHarness 演进路线图](../assets/diagrams/03-miniharness-evolution-roadmap.svg)

---

## 一、已确认技术栈

> [!tip] 已锁定：**TypeScript + Node.js 24 原生运行时 + DeepSeek API**
> - **零构建摩擦**：Node.js 24 原生支持直接执行 `.ts` 文件（自动剥离类型注解），无需配置 Webpack / Babel / ts-node！
> - **零框架起步**：`v0.1` 完全使用 Node 内置 API（`fetch`、`ReadableStream`、`TextDecoder`、`node:readline/promises`、`node:test`、`AbortController`），亲手摸清每一帧网络报文。
> - **配套语法速通**：如果你刚接触 TypeScript，请先花 15 分钟浏览 [TS-Cheatsheet-for-10Y-SWE.md](./TS-Cheatsheet-for-10Y-SWE.md)。

---

## 二、最终演进目标目录结构（`v1.0` 终态预告）

前期（Ch01–Ch04）我们保持极简单包结构，避免过早工程化；到 Ch05 引入 App Server 时再自然重构为清晰的 Monorepo 分层（亲身体验架构演进！）：

```text
03-MiniHarness-Project/
├── packages/
│   ├── ai/               # (Ch01) 多模型 Wire 协议抽象 & SSE 流式网关 (对标 pi-ai)
│   ├── core/             # (Ch02-Ch08) Agent Loop、4原语工具、上下文引擎、Tree JSONL、Steering、策略/沙箱、插件与子代理
│   ├── app-server/       # (Ch05-Ch06) JSON-RPC over stdio (JSONL) 解耦服务端 + 异步审批流 (对标 Codex App Server)
│   ├── cli/              # (Ch01-Ch05) 交互式终端客户端
│   └── evals/            # (Ch09) OTel Trace、Record-Replay 确定性回归测试与自动化 Benchmark Runner
├── skills/               # (Ch07) SKILL.md 渐进式披露技能目录
├── plugins/              # (Ch07) 自定义热插拔插件与 MCP 配置
└── eval-tasks/           # (Ch09) 真实代码修复任务评测集
```

---

## 三、版本里程碑验收清单

| 版本 | 对应章节 | 核心新增能力 | 关键验收标准 |
| :--- | :---: | :--- | :--- |
| `v0.1` | Ch01 | 零框架 HTTP/SSE 流式网关 + Token/TTFT/费用面板 | 终端流畅多轮对话，`/history` 可见原始全量消息报文 |
| `v0.2` | Ch02 | `AgentLoop` + 4 原语工具 (`read/write/edit/bash`) | 自主定位并修复一个真实仓库 Bug，跑通单测 |
| `v0.3` | Ch03 | Offloading 落盘 + Auto-Compaction + KV-Cache 监控 | 长对话不爆窗口，Cache Hit Rate 可观测 |
| `v0.4` | Ch04 | Append-Only Tree JSONL + `AGENTS.md` + 长程接力 | 支持退出重进恢复会话、`/tree` 查看分支、`/fork` 回溯 |
| `v0.5` | Ch05 | `core / app-server / cli` 解耦 + Abort + Steering 队列 | 运行中可实时打断并转向，可通过 JSON-RPC 驱动 |
| `v0.6` | Ch06 | 权限策略引擎 + 异步人工 Approval + 受限执行沙箱 | 高危操作自动挂起等人工确认，越界路径/敏感变量被拦截 |
| `v0.7` | Ch07 | 可逆插件容器 + Hooks + `SKILL.md` + MCP Client | 成功挂载外部 MCP Server，卸载插件不留残留副作用 |
| `v0.8` | Ch08 | `spawn_subagent` 隔离 + Coder/Evaluator 验收闭环 | 主上下文保持整洁，独立 Evaluator 拦截并打回缺陷代码 |
| `v0.9` | Ch09 | OTel Span 导出 + VCR 确定性回放 + 5 任务 Eval Runner | 1 秒零费用跑完核心回归测试 + 输出 `pass@k` 成绩单 |
| `v1.0` | Ch10 | 自举交付 + 文档完备 | 用 `MiniHarness v1.0` 自己给自己提交 1 个真实 Feature Commit |
