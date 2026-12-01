# AnySubagent

[简体中文](README.md) · **English**

AnySubagent lets Antigravity, Claude Code, Codex CLI, and DeepSeek Harness (DSH) delegate specific tasks to a local Codex, Claude, DSH, or Gemini CLI through a shared MCP service. In Antigravity, you can switch engines, adjust settings, and preview commands from the side pane. Other hosts can configure and invoke the service through its MCP tools.

## Engines and settings

| Engine | Default model or profile | Reasoning effort | Sandbox or permission mode |
| --- | --- | --- | --- |
| Codex | Reads `~/.codex/config.toml`, with `gpt-6.2-sol` as the fallback | `low`, `medium`, `high`, `xhigh`, `ultra` | Native `workspace-write` / `read-only` |
| Claude | `opus` | `low`, `medium`, `high`, `xhigh`, `max` | `acceptEdits` / `plan` |
| DSH | `headless` | Set by the profile | Uses the profile's permissions |
| Gemini | `gemini-2.5-pro` | Set by the CLI | `auto_edit` / `plan` |

- **Models and permissions.** Switching engines restores the saved model or profile and reasoning effort for the selected engine. Engines that support sandboxing share the panel's sandbox setting. Available models and permissions depend on the local CLI and account.
- **Permission differences.** Read-only mode selects `plan` in Claude and Gemini, with semantics defined by their respective CLIs. DSH uses profile permissions and rejects `read-only` requests. Use the `headless` profile for one-off DSH tasks. When other profiles exit is up to DSH.
- **Chinese and English UI.** The panel follows the host language by default, falling back to the browser language. The **中 / EN** control in the top right switches immediately and saves your choice. The hook badge and MCP summaries also use the saved language. In auto mode, they follow the system locale of the running process. To restore auto mode, call `set_subagent_mode` with `{"locale":"auto"}`.

## Installation across hosts

Requires Node.js 20 or later. Install and sign in to the CLI for each engine you want to use. Make sure the host can find `codex`, `claude`, `dsh`, or `gemini` on its `PATH`.

```sh
git clone https://github.com/DustSaint/any-subagent.git
cd any-subagent
npm install
npm run build
node install.mjs --target all --dry-run
```

The final command previews installation for every host. Use a command from the table to install a specific host, or drop `--dry-run` to install all of them. The installer preserves existing configuration and skill directories with matching names, and prints any configuration you need to merge manually.

| Host | Install command | How to enable |
| --- | --- | --- |
| Antigravity | `node install.mjs --target antigravity` | The plugin still uses `~/.gemini/config/plugins/codex-switch`. If it is already installed there, update the existing checkout. Reload the plugin and open the **AnySubagent** panel. |
| Claude Code | `node install.mjs --target claude` | Registers skills. Start Claude with the printed `claude --plugin-dir …/adapters/claude-code` command to load the MCP server and `UserPromptSubmit` hook. |
| Codex CLI | `node install.mjs --target codex` | Registers skills and prints merge instructions for existing MCP TOML and hook JSON. After restarting, use `/mcp` to check the server and `/hooks` to review and trust the hook. |
| DSH | `node install.mjs --target dsh` | Registers skills. Load the standalone overlay with the printed `dsh --profile web --patch …` command, or merge the MCP entry into your current profile. |

Antigravity provides the side pane and visible status badge. The Claude Code and Codex CLI hooks inject delegation instructions. The DSH adapter provides MCP tools and skills. See the host-specific guides for [Claude Code](adapters/claude-code/CLAUDE.md), [Codex CLI](adapters/codex/README.md), and [DSH](adapters/dsh/README.md).

### Shared state and upgrades

The installer defaults to `~/.config/codex-subagent`. Use `--data-dir <path>` to choose another directory. The generated Codex and DSH configurations include its absolute path. Launch Antigravity and Claude Code with the printed `CODEX_SUBAGENT_DATA_DIR` environment variable to share the same `state.json`.

Antigravity keeps using the existing state under `PLUGIN_DATA` unless you configure a shared directory. To migrate existing settings, point the shared path at the existing plugin data directory, or close the hosts and copy the old `state.json` into the shared directory. When reading an older state file, AnySubagent imports its model and reasoning effort into the relevant engine's settings and defaults the language to `auto`. Runtime data-directory precedence is `--data-dir`, `CODEX_SUBAGENT_DATA_DIR`, `PLUGIN_DATA`, then `.data` within the repository.

## Delegating tasks

### One-off slash commands

| Command | What it runs |
| --- | --- |
| `/anysubagent <task>` | The currently selected engine with its saved settings |
| `/codex-subagent <task>` | Codex with its saved settings |
| `/claude-subagent <task>` | Claude with its saved settings |
| `/dsh-subagent <task>` | DSH with its saved profile |
| `/gemini-subagent <task>` | Gemini with its saved settings |

These commands work with persistent mode off. An explicitly named engine applies to that run only. In Codex CLI, select a skill via `/skills`, or invoke it by typing `$anysubagent`, `$codex-subagent`, `$claude-subagent`, `$dsh-subagent`, or `$gemini-subagent`.

### Persistent mode and delegation rules

Persistent mode is off by default. When enabled, hosts with a hook prompt the main agent to delegate using the current settings. The main agent is responsible for breaking down the work, setting its file scope, and reviewing the result. Antigravity's bundled [rules/AGENTS.md](rules/AGENTS.md) also prompts the main agent to offer one-off delegation before complex implementation work. Use your project's own `AGENTS.md` to refine the threshold for your team.

### Calling MCP tools directly

Use `get_subagent_mode` to read settings and `set_subagent_mode` to save them. The legacy `get_codex_mode` and `set_codex_mode` names still work. These `run_subagent` arguments select Gemini for one read-only task:

```json
{
  "engine": "gemini",
  "workdir": "C:/Projects/MyGame",
  "task": "Map the save-loading entry points and list what to verify",
  "sandbox": "read-only"
}
```

`run_subagent` requires a concrete task and an absolute working directory. Optional arguments include engine, model, reasoning effort, sandbox, and `timeoutSec`. The default timeout is 10 minutes and the maximum is 30 minutes. The host may impose a shorter MCP call timeout. The result includes the exit code, standard output, standard error, and command preview.

## Local development

```sh
npm install
npm run build
node src/server.mjs --data-dir ./.data/dev
node install.mjs --target all --dry-run
```

Panel sources are in `src/ui/` and the build output is `dist/panel.html`. The MCP service receives JSON-RPC requests over stdio. Use a separate data directory during development to isolate everyday settings.
