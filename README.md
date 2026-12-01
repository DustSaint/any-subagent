# AnySubagent

**简体中文** · [English](README.en.md)

AnySubagent 让 Antigravity、Claude Code、Codex CLI 和 DeepSeek Harness（DSH）通过同一个 MCP 服务，把具体任务委派给本机的 Codex、Claude、DSH 或 Gemini CLI。Antigravity 可以在侧边栏切换引擎、调整设置和查看命令预览，其他宿主可通过 MCP 工具配置与调用。

## 引擎与设置

| 引擎 | 默认模型或 Profile | 思考强度 | 沙箱或权限模式 |
| --- | --- | --- | --- |
| Codex | 读取 `~/.codex/config.toml`，缺省为 `gpt-6.2-sol` | `low`、`medium`、`high`、`xhigh`、`ultra` | 原生 `workspace-write` / `read-only` |
| Claude | `opus` | `low`、`medium`、`high`、`xhigh`、`max` | `acceptEdits` / `plan` |
| DSH | `headless` | 由 Profile 决定 | 使用 Profile 的权限配置 |
| Gemini | `gemini-2.5-pro` | 由 CLI 决定 | `auto_edit` / `plan` |

- **模型和权限**：切换引擎会恢复各自保存的模型或 Profile 与思考强度。支持沙箱的引擎共用面板里的沙箱选项。实际可用的模型和权限由本机 CLI 及账号决定。
- **权限差异**：Claude 和 Gemini 的只读选项映射到各自的 `plan`，权限语义以对应 CLI 为准。DSH 依赖 Profile，遇到 `read-only` 请求会直接报错。一次性 DSH 任务建议用 `headless`，其他 Profile 的退出行为由 DSH 决定。
- **中英文界面**：面板默认自动读取宿主语言，取不到时使用浏览器语言。右上角的 **中 / EN** 会立即切换并保存选择。Hook 徽章与 MCP 摘要也使用保存的语言，自动模式下它们读取运行进程的系统语言。可以调用 `set_subagent_mode` 并传入 `{"locale":"auto"}` 恢复自动模式。

## 多宿主安装

需要 Node.js 20+。按需安装并登录要用的引擎 CLI，确认宿主的 `PATH` 可以找到对应的 `codex`、`claude`、`dsh` 或 `gemini`。

```sh
git clone https://github.com/DustSaint/any-subagent.git
cd any-subagent
npm install
npm run build
node install.mjs --target all --dry-run
```

最后一条命令会预演所有宿主的配置。选择下表中需要的命令执行，也可以去掉 `--dry-run` 一次安装全部。安装器保留已有配置和同名技能目录，并打印需要手动合并的配置。

| 宿主 | 安装命令 | 启用方式 |
| --- | --- | --- |
| Antigravity | `node install.mjs --target antigravity` | 继续使用 `~/.gemini/config/plugins/codex-switch`。如果已安装在该路径，更新原 checkout 即可。重新加载插件后打开 **AnySubagent** 面板。 |
| Claude Code | `node install.mjs --target claude` | 注册技能，使用安装器打印的 `claude --plugin-dir …/adapters/claude-code` 启动会话，加载 MCP 和 `UserPromptSubmit` hook。 |
| Codex CLI | `node install.mjs --target codex` | 注册技能，按输出合并已有的 MCP TOML 和 hook JSON。重启后用 `/mcp` 检查服务，用 `/hooks` 审阅并信任 hook。 |
| DSH | `node install.mjs --target dsh` | 注册技能，使用输出的 `dsh --profile web --patch …` 加载独立 overlay，也可以把 MCP 条目合并到现用 Profile。 |

侧边栏和可见状态徽章由 Antigravity 提供。Claude Code 和 Codex CLI 的 hook 会注入委派提示，DSH 适配器提供 MCP 工具与技能。各宿主的配置细节见 [Claude Code](adapters/claude-code/CLAUDE.md)、[Codex CLI](adapters/codex/README.md) 和 [DSH](adapters/dsh/README.md)。

### 共享状态与旧版升级

安装器默认使用 `~/.config/codex-subagent`，也可以通过 `--data-dir <路径>` 指定数据目录。Codex 和 DSH 的生成配置包含所选目录的绝对路径。要让 Antigravity 和 Claude Code 读取同一份 `state.json`，用安装器打印的 `CODEX_SUBAGENT_DATA_DIR` 环境变量启动宿主。

Antigravity 沿用 `PLUGIN_DATA` 中的旧状态，除非配置了共享路径。要迁移旧设置，可以将共享路径指向现有插件数据目录，或在各宿主关闭后将旧 `state.json` 复制到共享目录。读取旧格式时，旧模型和思考强度会纳入对应的引擎配置，语言默认使用 `auto`。运行时数据目录的优先级依次为 `--data-dir`、`CODEX_SUBAGENT_DATA_DIR`、`PLUGIN_DATA`、仓库内的 `.data`。

## 委派任务

### 一次性斜杠命令

| 命令 | 执行方式 |
| --- | --- |
| `/anysubagent <任务>` | 使用面板当前选择的引擎及其已保存设置 |
| `/codex-subagent <任务>` | 使用 Codex 及其已保存设置 |
| `/claude-subagent <任务>` | 使用 Claude 及其已保存设置 |
| `/dsh-subagent <任务>` | 使用 DSH 及其已保存的 Profile |
| `/gemini-subagent <任务>` | 使用 Gemini 及其已保存设置 |

常驻模式关闭时，以上命令仍可运行。指定引擎只对当次任务生效。在 Codex CLI 中，通过 `/skills` 选择技能，或输入 `$anysubagent`、`$codex-subagent`、`$claude-subagent`、`$dsh-subagent` 或 `$gemini-subagent` 显式调用。

### 常驻模式与委派规则

常驻模式默认关闭。开启后，支持 hook 的宿主会提示主代理按当前设置委派任务。主代理负责拆分任务、限定文件范围和复核结果。Antigravity 内置的 [rules/AGENTS.md](rules/AGENTS.md) 还会提示主代理在复杂实现开始前主动询问是否一次性委派。可以在项目自己的 `AGENTS.md` 中按团队习惯细化触发条件。

### 直接调用 MCP

用 `get_subagent_mode` 读取设置，用 `set_subagent_mode` 保存设置。旧版 `get_codex_mode` 和 `set_codex_mode` 仍可调用。以下 `run_subagent` 参数会临时用 Gemini 执行一次只读任务：

```json
{
  "engine": "gemini",
  "workdir": "C:/Projects/MyGame",
  "task": "梳理存档加载入口并列出验证点",
  "sandbox": "read-only"
}
```

`run_subagent` 需要具体任务和绝对工作目录，可选参数包括引擎、模型、思考强度、沙箱和 `timeoutSec`。默认时限为 10 分钟，最高 30 分钟，宿主可设置更短的 MCP 调用时限。结果包含退出码、标准输出、标准错误和命令预览。

## 本地开发

```sh
npm install
npm run build
node src/server.mjs --data-dir ./.data/dev
node install.mjs --target all --dry-run
```

面板源码在 `src/ui/`，构建产物为 `dist/panel.html`。MCP 服务通过 stdio 接收 JSON-RPC 请求。开发时为服务指定单独的数据目录，可以隔离日常使用的状态。
