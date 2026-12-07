# AnySubagent — Multi-Engine AI Subagent Skill Pack

Orchestrate and delegate coding, refactoring, and review tasks from **any AI coding agent** (Claude Code, Cursor, GitHub Copilot, Codex CLI, Antigravity, Gemini CLI, DSH, and 20+ other SKILL.md-compatible hosts) to your local headless CLI subagents: **Codex**, **Claude Code**, **DSH (DeepSeek Harness)**, and **Gemini CLI**.

Zero external npm dependencies. Pure text + built-in Node.js (`>=20`) scripts.

## Included Skills (6)

- **`anysubagent-switch`** (`/anysubagent-switch`): Toggle persistent subagent mode (`on` / `off`), switch the active engine (`codex` / `claude` / `dsh` / `gemini`), choose models (auto-discovers live Codex models from `~/.codex/models_cache.json`), set reasoning effort (`low` / `medium` / `high` / `xhigh` / `max` / `ultra`), set sandbox (`workspace-write` / `read-only`), and generate a drop-in `AGENTS.md` / `CLAUDE.md` rule for hosts without native hooks.
- **`anysubagent`** (`/anysubagent`): Execute the current task using whichever engine and settings are currently active in `anysubagent-switch`.
- **`codex-subagent`** (`/codex-subagent`): One-shot delegation to local `codex exec` using your saved Codex model, effort, and sandbox.
- **`claude-subagent`** (`/claude-subagent`): One-shot delegation to local `claude -p` using your saved Claude model, effort, and permission mode.
- **`dsh-subagent`** (`/dsh-subagent`): One-shot delegation to local `dsh --profile <profile>` using your saved DSH profile.
- **`gemini-subagent`** (`/gemini-subagent`): One-shot delegation to local `gemini -p` using your saved Gemini model and approval mode.

## Requirements

- **Node.js 20+** on `PATH`
- At least one supported CLI installed and authenticated locally (`codex`, `claude`, `dsh`, or `gemini`)

## Full Antigravity Plugin (Optional)

Want the native Antigravity side-pane UI panel and `PreInvocation` hook? See the open-source companion repository: https://github.com/DustSaint/any-subagent
