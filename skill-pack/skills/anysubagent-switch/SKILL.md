---
name: anysubagent-switch
description: Toggle AnySubagent persistent delegation mode on/off, switch the active subagent engine (Codex, Claude, DSH, or Gemini), choose models and reasoning effort, list live local Codex models, or print the AGENTS.md persistent-mode snippet. Use when the user asks to configure, switch, or inspect AnySubagent settings.
---

# AnySubagent Switch

Manage persistent subagent settings stored in `~/.config/anysubagent/state.json` (overridable via `ANYSUBAGENT_DATA_DIR`) using the bundled zero-dependency Node script at `../../shared/scripts/config.mjs`.

## Commands

Run `node <pack-root>/shared/scripts/config.mjs` from the terminal (replacing `<pack-root>` with the directory containing `shared/scripts/config.mjs`):

- **Inspect current state & live command preview:**
  ```bash
  node <pack-root>/shared/scripts/config.mjs status
  ```
- **Turn persistent delegation mode ON or OFF (optionally updating engine/model/effort/sandbox in one call):**
  ```bash
  node <pack-root>/shared/scripts/config.mjs on --engine codex --model gpt-6.2-astra --effort high --sandbox workspace-write
  node <pack-root>/shared/scripts/config.mjs off
  ```
- **Switch engine or update parameters without changing the on/off toggle:**
  ```bash
  node <pack-root>/shared/scripts/config.mjs set --engine claude --model opus --effort max
  node <pack-root>/shared/scripts/config.mjs set --engine dsh --model headless
  node <pack-root>/shared/scripts/config.mjs set --engine gemini --model gemini-2.5-pro --sandbox read-only
  ```
- **List all available engines, live Codex models (auto-read from `~/.codex/models_cache.json`), and supported effort levels:**
  ```bash
  node <pack-root>/shared/scripts/config.mjs models
  ```
- **Show the drop-in `AGENTS.md` / `CLAUDE.md` snippet (for hosts without native PreInvocation hooks):**
  ```bash
  node <pack-root>/shared/scripts/config.mjs rule
  ```

## Workflow

1. Parse the user's request (`status`, `on`, `off`, `models`, `rule`, or parameter changes like engine, model, effort, sandbox).
2. Run the corresponding `config.mjs` command.
3. Report the updated active engine, model/profile, reasoning effort, sandbox, on/off status, and command preview concisely.
4. When the user turns persistent mode **ON** in a host without native hooks (e.g., Cursor or Copilot), also offer the 3-line snippet from `config.mjs rule` (or `../../shared/references/agents-md-snippet.md`) so the host automatically checks `config.mjs status` before heavy tasks.
