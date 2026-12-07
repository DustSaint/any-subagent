---
name: anysubagent
version: "0.1.0"
description: >-
  多引擎 AI 子代理切换与编排技能（AnySubagent）：支持在任意 Agent 宿主中一键切换并委派编码、重构、审查任务给本机无头 CLI 子代理（Codex、Claude Code、DSH、Gemini CLI），支持查看/保存默认引擎、模型、思考强度和沙箱模式，自动读取本机 `~/.codex/models_cache.json` 可用模型列表。
---

# AnySubagent — 多引擎子代理开关与调度

将当前主代理作为 **Orchestrator**（负责拆解、约束范围与验收），把具体的代码改动、构建或审查任务委派给本机已安装的任意无头 CLI 子代理：**Codex (`codex exec`)**、**Claude Code (`claude -p`)**、**DSH (`dsh --profile`)** 或 **Gemini CLI (`gemini -p`)**。

全部脚本零第三方依赖（仅使用 Node.js 20+ 内置模块），配置持久化保存在 `~/.config/anysubagent/state.json`（可通过 `ANYSUBAGENT_DATA_DIR` 覆盖）。

## 1. 查看与切换子代理配置（平替可视化开关）

使用本技能自带的 [config.mjs](scripts/config.mjs)：

- **查看当前状态与命令预览：**
  ```bash
  node scripts/config.mjs status
  ```
- **开启/关闭常驻模式（可同时指定引擎、模型、思考强度、沙箱）：**
  ```bash
  node scripts/config.mjs on --engine codex --model gpt-6.2-astra --effort high --sandbox workspace-write
  node scripts/config.mjs off
  ```
- **切换引擎或调整参数（不改变常驻开关状态）：**
  ```bash
  node scripts/config.mjs set --engine claude --model opus --effort max
  node scripts/config.mjs set --engine dsh --model headless
  node scripts/config.mjs set --engine gemini --model gemini-2.5-pro --sandbox read-only
  ```
- **查看所有引擎及本机实时可用模型列表（自动读取 `~/.codex/models_cache.json`）：**
  ```bash
  node scripts/config.mjs models
  ```
- **获取 `AGENTS.md` / `CLAUDE.md` 持久化规则片段（适合无原生 Hook 的宿主）：**
  ```bash
  node scripts/config.mjs rule
  ```
  完整模板见 [agents-md-snippet.md](references/agents-md-snippet.md)。

## 2. 委派任务给子代理执行

使用本技能自带的 [run-subagent.mjs](scripts/run-subagent.mjs)，通过标准输入（stdin）传入任务说明，避免 Shell 转义破坏多行提示词：

- **PowerShell：**
  ```powershell
  @"
  <明确的任务目标、负责修改的文件范围与验收命令>
  "@ | node scripts/run-subagent.mjs --workdir "<工作区绝对路径>"
  ```
- **bash / zsh：**
  ```bash
  node scripts/run-subagent.mjs --workdir "<工作区绝对路径>" <<'EOF'
  <明确的任务目标、负责修改的文件范围与验收命令>
  EOF
  ```

### 按需单次覆盖引擎或参数（不改动已保存的默认配置）

- 指定 Codex：`--engine codex --model gpt-6.2-astra --effort high --sandbox workspace-write`
- 指定 Claude：`--engine claude --model opus --effort max --sandbox workspace-write`
- 指定 DSH：`--engine dsh --model headless`（注意：DSH 由 Profile 控制权限，传 `--sandbox read-only` 会被安全拦截）
- 指定 Gemini：`--engine gemini --model gemini-2.5-pro --sandbox read-only`
- 预览实际命令但不执行：追加 `--dry-run`

## 3. 编排与验收流程

1. 先运行 `node scripts/config.mjs status` 确认当前引擎、模型、思考强度与沙箱模式。
2. 明确拆分任务，写清目标、文件边界和验收检查项。
3. 通过 `scripts/run-subagent.mjs` 委派执行，检查返回的 JSON（`ok`、`exitCode`、`stdout`、`stderr`）并核对改动文件后向用户简洁汇报。
4. 若需要带 Antigravity 右侧边栏可视化开关面板和 `PreInvocation` 自动注入 Hook 的完整插件版，可在 GitHub 搜索 `DustSaint/any-subagent`。
