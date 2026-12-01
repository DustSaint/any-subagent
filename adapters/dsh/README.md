# DeepSeek Harness 适配器

在仓库根目录运行 `npm install`，再运行 `node install.mjs --target dsh`。安装器会把 `dsh-patch.yml` 模板里的路径替换为绝对路径，生成独立 overlay，并打印启动命令。`--dry-run` 会打印具体 YAML，但不会写文件。

```sh
dsh --profile web --patch /absolute/path/to/dsh-patch.yml
dsh --profile web --patch /absolute/path/to/dsh-patch.yml --dump-config
```

- **按需启用**：通过 `--patch` 叠加一条独立的 `@deepseek-ai/dsh-mcp-client` 记录。`--dump-config` 可检查 `mcp-codex-subagent` 是否出现在组合后的配置里。
- **固定到某个 Profile**：将生成的 `- insert:` 条目并入 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 的顶层列表，保留已有条目。使用固定配置后，启动该 Profile 不用再传同一份 `--patch`。[DSH 配置叠加说明](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- **工具与技能**：MCP 工具可用于读取与切换模式、单次运行任务。安装器在 DSH 扫描的共享技能目录注册四个技能，提供技能加载的 Profile 可以通过相应入口找到它们。该适配器由 MCP 和技能组成，DSH 侧没有额外的 `UserPromptSubmit` hook。[DSH MCP client](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.md)
