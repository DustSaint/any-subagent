# AnySubagent · Codex CLI 适配器

从 [AnySubagent](https://github.com/DustSaint/any-subagent) 仓库根目录运行 `npm install`，然后运行 `node install.mjs --target codex`。加上 `--dry-run` 可以预演。安装器注册用户级技能，为现有配置打印需要合并的 MCP 和 hook 条目。

## MCP

在 `~/.codex/config.toml`（设置了 `CODEX_HOME` 时使用该目录）加入下列配置。将路径替换为绝对路径，Windows 下可以使用正斜杠。现有的 `codex-subagent` 服务名可以继续使用。

```toml
[mcp_servers.codex-subagent]
command = "node"
args = ["/absolute/path/to/any-subagent/src/server.mjs", "--data-dir", "/absolute/path/to/codex-subagent-data"]
```

重新打开 Codex 后用 `/mcp` 检查。`get_subagent_mode` 读取设置，`set_subagent_mode` 更新设置，`run_subagent` 执行一次任务。`get_codex_mode` 和 `set_codex_mode` 仍兼容旧调用。[Codex MCP 文档](https://developers.openai.com/codex/mcp)

## Hook 与技能

- **常驻委派**：按安装器输出把 `UserPromptSubmit` 配置组并入 `hooks.json` 的 `hooks.UserPromptSubmit` 数组。已有 TOML 内联 hook 时，可按 Codex 文档加入同一个配置来源。MCP 参数与 hook 命令的 `--data-dir` 应一致。新开会话后通过 `/hooks` 审阅并信任该 hook。[Codex hooks 文档](https://developers.openai.com/codex/hooks#userpromptsubmit)
- **一次性委派**：安装器把五个技能注册到 `~/.agents/skills`，并保留已有同名目录。也可将仓库 `skills/` 中需要的子目录放到项目 `.agents/skills/`。通过 `/skills` 选择，或者输入 `$anysubagent`、`$codex-subagent`、`$claude-subagent`、`$dsh-subagent`、`$gemini-subagent`。这些技能在常驻开关关闭时也可使用。[Codex 技能文档](https://developers.openai.com/codex/skills)
