# CodexSubagent · Claude Code

- 用 `get_subagent_mode` 查看开关及各引擎保存的模型配置。用 `set_subagent_mode` 更新开关、引擎、模型、思考强度或沙箱。
- 用 `run_subagent` 委派一项明确的任务，提供 `task` 和绝对路径 `workdir`。如需临时选引擎，传 `engine: "codex"`、`"claude"`、`"dsh"` 或 `"gemini"`。本次传参不会改动面板设置。
- 常驻模式开启后，根据 `UserPromptSubmit` 的指令委派可执行的工作，回收子代理的实际输出、验证结果与未完成项。常驻模式关闭时，用户仍可主动要求单次运行。

用 `claude --plugin-dir <仓库路径>/adapters/claude-code` 从 checkout 加载。这个本地适配器引用同一 checkout 的 `src/`，因此请保留完整目录结构。MCP 和 hook 默认共用 `~/.config/codex-subagent/state.json`，用 `CODEX_SUBAGENT_DATA_DIR` 切换目录。安装器可注册用户级技能，让 `/subagent`、`/codex`、`/claude` 和 `/dsh` 直接可用。
