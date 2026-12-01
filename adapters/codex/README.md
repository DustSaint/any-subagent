# Codex CLI 适配器

在仓库根目录运行 `npm install`，然后运行 `node install.mjs --target codex`。安装器会注册用户级技能，并输出与你的仓库路径和数据目录匹配的 MCP 与 hook 配置。预演可加 `--dry-run`。已有配置保留，按下方说明合并。

## MCP

在 `~/.codex/config.toml`（设置了 `CODEX_HOME` 时使用该目录）加入配置。将路径改成绝对路径，Windows 下可以使用正斜杠。

```toml
[mcp_servers.codex-subagent]
command = "node"
args = ["/absolute/path/to/codex-switch/src/server.mjs", "--data-dir", "~/.config/codex-subagent"]
```

重新打开 Codex 后可用 `/mcp` 检查，MCP 提供 `get_subagent_mode`、`set_subagent_mode` 和 `run_subagent`。[Codex MCP 文档](https://developers.openai.com/codex/mcp)

## Hook 与技能

- **自动注入**：把安装器打印的 `UserPromptSubmit` 命令加入该目录中的 `hooks.json`，与现有 `hooks.UserPromptSubmit` 数组并列合并。已有 TOML 内联 hook 的情况下，可按 Codex 文档加入同一个配置来源。新开会话后通过 `/hooks` 审阅并信任该 hook。MCP 参数与 hook 的 `--data-dir` 要一致。[Codex hooks 文档](https://developers.openai.com/codex/hooks#userpromptsubmit)
- **单次调用**：安装器让 `~/.agents/skills` 发现仓库的四个技能，遇到同名技能会保留现有版本。也可将仓库 `skills/` 中需要的子目录放到项目 `.agents/skills/`。在 Codex CLI 用 `/skills` 选中技能，或输入 `$subagent`、`$codex`、`$claude`、`$dsh` 显式引用。[Codex 技能文档](https://developers.openai.com/codex/skills)
