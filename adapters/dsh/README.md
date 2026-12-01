# AnySubagent · DeepSeek Harness 适配器

从 [AnySubagent](https://github.com/DustSaint/any-subagent) 仓库根目录运行 `npm install`，再运行 `node install.mjs --target dsh`。安装器将模板里的服务器脚本与数据目录替换为绝对路径，生成独立 overlay 并打印启动命令。加上 `--dry-run` 可以预览生成的 YAML。

```sh
dsh --profile web --patch /absolute/path/to/dsh-patch.yml
dsh --profile web --patch /absolute/path/to/dsh-patch.yml --dump-config
```

- **按需启用**：`--patch` 叠加一条独立的 `@deepseek-ai/dsh-mcp-client` 记录。用 `--dump-config` 检查组合后的配置是否包含现有兼容 ID `mcp-codex-subagent`。
- **固定到某个 Profile**：将生成的 `- insert:` 条目并入 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 的顶层列表，保留已有条目。之后直接启动该 Profile 即可。[DSH 配置叠加说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- **工具与技能**：`get_subagent_mode` 读取设置，`set_subagent_mode` 更新设置，`run_subagent` 执行一次任务。安装器会在 DSH 扫描的共享技能目录注册 `anysubagent`、`codex-subagent`、`claude-subagent`、`dsh-subagent`、`gemini-subagent`。可从支持加载技能的 Profile 使用它们。该适配器提供 MCP 和技能，常驻委派提示在带有 hook 的其他宿主中可用。[DSH MCP client](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.md)
