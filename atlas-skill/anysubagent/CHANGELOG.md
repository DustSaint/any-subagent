# Changelog

## 0.1.0

- 初始发布 `anysubagent` 多引擎子代理技能包：支持 Codex、Claude Code、DSH（DeepSeek Harness）、Gemini CLI 四大无头子代理调度。
- 提供零依赖配置工具 `scripts/config.mjs`（支持 `status`、`on`、`off`、`set`、`models`、`rule`）与执行器 `scripts/run-subagent.mjs`。
- 自动读取本机 `~/.codex/config.toml` 与 `~/.codex/models_cache.json`，无需手写模型列表。
- 提供 `references/agents-md-snippet.md`，方便在无原生 Hook 的宿主中启用常驻自动委派。
