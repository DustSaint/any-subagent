# AnySubagent · Claude Code

- 用 `get_subagent_mode` 查看开关和各引擎保存的配置。用 `set_subagent_mode` 更新开关、引擎、模型、思考强度、沙箱或语言。旧工具名 `get_codex_mode` 和 `set_codex_mode` 仍可用。
- 用 `run_subagent` 委派一项明确的任务，提供 `task` 和绝对路径 `workdir`。如需临时选引擎，传 `engine: "codex"`、`"claude"`、`"dsh"` 或 `"gemini"`。本次传参不会改动面板设置。
- 常驻模式开启后，根据 `UserPromptSubmit` 的指令委派可执行的工作，核对输出、验证结果与未完成项。
- 单次运行用 `/anysubagent` 调用当前选中的引擎，或用 `/codex-subagent`、`/claude-subagent`、`/dsh-subagent`、`/gemini-subagent` 调用指定引擎的已保存配置。常驻模式关闭时，这五条命令仍可用。

从 [AnySubagent 仓库](https://github.com/DustSaint/any-subagent) 克隆完整项目，在仓库根目录运行 `node install.mjs --target claude` 注册用户级技能，再用 `claude --plugin-dir <仓库路径>/adapters/claude-code` 启动。适配器会载入同一仓库的 `src/`，因此请保留完整目录结构。MCP 和 hook 默认共用 `~/.config/codex-subagent/state.json`，可用 `CODEX_SUBAGENT_DATA_DIR` 切换目录。
