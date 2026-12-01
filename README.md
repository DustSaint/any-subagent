# CodexSubagent

CodexSubagent 让 Antigravity、Claude Code、Codex CLI 和 DeepSeek Harness（DSH）通过同一个 MCP 服务，把具体任务交给本机的 Codex、Claude、DSH 或 Gemini CLI。Antigravity 提供侧边栏面板和常驻委派提示，其他宿主可直接使用 MCP 工具。

## 多引擎支持

| 引擎 | 默认模型 / Profile | 思考强度 | 权限模式 |
| --- | --- | --- | --- |
| Codex | 读取 `~/.codex/config.toml`，缺省为 `gpt-6.2-sol` | `low`、`medium`、`high`、`xhigh`、`ultra` | 原生 `workspace-write` / `read-only` |
| Claude | `opus` | `low`、`medium`、`high`、`xhigh`、`max` | `acceptEdits` / `plan` |
| DSH | `headless` | 由 Profile 决定 | 由 Profile 决定 |
| Gemini | `gemini-2.5-pro` | 由 CLI 决定 | `auto_edit` / `plan` |

- **切换配置**：Antigravity 侧边栏中选择 **CodexSubagent**。切换引擎会恢复各自上次使用的模型和思考强度，权限模式在支持它的引擎之间共享。手动填写的模型、思考强度和权限模式还须得到本机 CLI 与当前账号支持。
- **权限边界**：Claude 和 Gemini 的映射使用各自的权限或审批模式。MCP 由宿主启动，子进程使用该运行环境以及所选引擎的限制。DSH 跟随 Profile，遇到插件的 `read-only` 请求会直接报错，避免以可写权限运行。使用 `headless` 执行一次性任务，其他 Profile 能否自动退出由 DSH 决定。
- **触发方式**：常驻开关默认关闭。开启后，由宿主 hook 提示主代理委派，主代理仍负责拆分任务和验收。开关关闭时，明确发起的一次性调用仍然有效。

## 多宿主安装

需要 Node.js 20+。按需安装并登录所用引擎的 CLI，确保对应的 `codex`、`claude`、`dsh`、`gemini` 可从宿主的 `PATH` 找到。

```sh
npm install
node install.mjs --target all --dry-run
```

将 `all` 换成单个宿主，再去掉 `--dry-run` 即可执行安装。安装器会保留已存在的配置和技能目录，遇到要手动合并的配置会打印片段。

| 宿主 | 命令 | 安装和使用 |
| --- | --- | --- |
| Antigravity | `node install.mjs --target antigravity` | 注册到 `~/.gemini/config/plugins/codex-switch`。已在此目录的旧版可直接更新。重新加载插件后，从侧边栏打开面板。 |
| Claude Code | `node install.mjs --target claude` | 注册技能，并打印 `claude --plugin-dir …/adapters/claude-code`。用该命令启动带 MCP 和 UserPromptSubmit hook 的会话。 |
| Codex CLI | `node install.mjs --target codex` | 注册技能，并安装或打印 MCP TOML 与 hook JSON。已有配置时按输出合并，再从 `/mcp` 确认服务、从 `/hooks` 确认并信任 hook。 |
| DSH | `node install.mjs --target dsh` | 注册技能并生成独立 overlay。使用输出的 `dsh --profile web --patch …` 加载，也可将 MCP 条目合并进当前 Profile。 |

宿主专用配置见 [Claude Code](adapters/claude-code/CLAUDE.md)、[Codex CLI](adapters/codex/README.md) 和 [DSH](adapters/dsh/README.md)。当前侧边栏和状态徽章由 Antigravity 提供。Claude Code 和 Codex CLI 的 hook 注入上下文，DSH overlay 注册 MCP 工具。

### 共享状态

安装器默认使用 `~/.config/codex-subagent`，也接受 `--data-dir <绝对路径>`。要让 Antigravity 和 Claude Code 也读取同一份 `state.json`，用安装器打印的 `CODEX_SUBAGENT_DATA_DIR` 环境变量启动宿主。Codex 和 DSH 生成的配置已写入选定的绝对路径。

Antigravity 沿用 `PLUGIN_DATA` 中的旧状态，除非明确配置共享路径。希望保留旧值时，可把共享路径设成现有插件数据目录，也可在各宿主关闭后将旧 `state.json` 复制到新目录。读取旧格式时会将原模型和思考强度归入 Codex，下一次保存时写入完整的多引擎格式。运行时数据目录的优先级为 `--data-dir`、`CODEX_SUBAGENT_DATA_DIR`、`PLUGIN_DATA`、仓库内 `.data`。

## 快捷命令

| 命令 | 选择 |
| --- | --- |
| `/subagent <任务>` | 面板当前选中的引擎 |
| `/codex <任务>` | Codex 和它已保存的设置 |
| `/claude <任务>` | Claude 和它已保存的设置 |
| `/dsh <任务>` | DSH 和它已保存的 Profile |

在 Codex CLI 用 `$subagent`、`$codex`、`$claude` 或 `$dsh` 显式调用已注册的技能。也可在任意已接入的宿主调用 MCP `run_subagent`。例如，以下调用临时使用 Gemini，面板仍保留原来的引擎和配置：

```json
{
  "engine": "gemini",
  "workdir": "C:/Projects/MyGame",
  "task": "梳理存档加载入口并列出验证点",
  "sandbox": "read-only"
}
```

`run_subagent` 需要任务描述和绝对工作目录。可选参数包括引擎、模型、思考强度、权限模式和 `timeoutSec`。默认时限 10 分钟，最高 30 分钟，宿主也可能设有更短的 MCP 调用时限。任务结果包含退出码、stdout、stderr 和命令预览。用 `get_subagent_mode` 读取配置，用 `set_subagent_mode` 保存配置。Antigravity 旧工具 `get_codex_mode` 和 `set_codex_mode` 仍可使用。

## 开发

```sh
npm install
npm run build
node src/server.mjs --data-dir <测试数据目录>
node install.mjs --target all --dry-run
```

面板源码位于 `src/ui/`，构建产物为 `dist/panel.html`。MCP 服务使用 stdio，运行上面的服务命令后等待 JSON-RPC 请求。可为测试单独指定数据目录，避免写入日常使用的状态。
