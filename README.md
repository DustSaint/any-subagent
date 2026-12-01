# CodexSubagent — Antigravity Plugin

一个用于 Google Antigravity 的原生插件，提供**右侧边栏可视化控制面板**、**`/codex` 单次触发技能**与 **`PreInvocation` 自动注入 Hook**，让你随时切换是否由本地 `codex` CLI 子代理执行落地任务，并自由选择 Codex 模型、思考强度与沙箱模式。

## 功能特性

- **可视化控制面板（MCP App）**：支持从 Antigravity 右侧边栏（`+` 号）或左侧导航栏打开「CodexSubagent」面板：
  - 一键开启/关闭 Codex 子代理常驻模式（状态持久化保存在插件数据目录）
  - 选择预置或自定义 Codex 模型（自动读取本机 `~/.codex/config.toml` 默认值）
  - 切换思考强度（`low` / `medium` / `high` / `xhigh` / `ultra`）
  - 切换沙箱模式（`workspace-write` / `read-only`）并实时预览 `codex exec` 参数
- **自动联动 Hook（`PreInvocation`）**：开关打开时，每轮对话自动注入编排指令并在对话流中展示一行当前状态；开关关闭时零干扰。
- **`/codex` 快捷技能**：即使常驻开关关闭，输入 `/codex <你的任务>` 也可按面板当前配置单次调用 `codex-executor` 执行。
- **重任务主动询问**：常驻开关关闭时，遇到跨多文件或需要多轮改测的重落地任务，主代理会先简短询问是否交由 Codex 子代理执行。
- **内置 `codex-executor` 子代理**：安装插件即自带，无需手动定义。

## 环境要求

1. **Antigravity**（桌面端或 CLI）
2. **Node.js 20+**（确保 `node` 和 `npm` 在 `PATH` 中可用）
3. **OpenAI Codex CLI**（已安装并完成登录，命令行可执行 `codex --version`）

## 快速安装

### Windows (PowerShell)

```powershell
git clone https://github.com/DustSaint/antigravity-codex-subagent.git "$env:USERPROFILE\.gemini\config\plugins\codex-switch"
cd "$env:USERPROFILE\.gemini\config\plugins\codex-switch"
npm install
```

### macOS / Linux

```bash
git clone https://github.com/DustSaint/antigravity-codex-subagent.git ~/.gemini/config/plugins/codex-switch
cd ~/.gemini/config/plugins/codex-switch
npm install
```

> Antigravity 会自动发现 `~/.gemini/config/plugins/` 下的插件，无需手动编辑 `config.json`；安装完成后在下一轮对话即可生效。

## 使用方式

- **侧边栏面板**：在右侧辅助边栏点 `+` 选择 **「Codex 开关」**，或在对话里说“打开 Codex 开关面板”。
- **口头切换**：直接对主代理说“开 codex high”、“把 codex 模型换成 gpt-5.4”或“关 codex”。
- **单次调用**：在输入框输入 `/codex <任务描述>`，无视常驻开关状态直接按面板配置执行一次。

## 二次开发

面板 UI 源码位于 `src/ui/`，打包产物为单文件 `dist/panel.html`。修改前端代码后运行：

```bash
npm run build
```

重新打开侧边栏面板即可看到最新界面。
