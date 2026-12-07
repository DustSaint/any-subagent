---
name: anysubagent
description: Delegate concrete implementation, refactoring, build, or review tasks to the currently active AnySubagent engine (Codex, Claude, DSH, or Gemini) using saved settings from anysubagent-switch, even when persistent mode is OFF.
---

# AnySubagent — Delegate to Active Engine

Act as **Orchestrator** (plan, clarify scope, verify results) and delegate concrete execution to whichever local CLI subagent engine is currently selected in `anysubagent-switch`.

## Workflow

1. **Read active configuration:**
   ```bash
   node <pack-root>/shared/scripts/config.mjs status
   ```
   Ignore `enabled: false`: invoking this skill is an explicit one-shot delegation request that leaves the saved persistent toggle unchanged.
2. **Prepare a concrete task brief:** Include the exact goal, owned files, constraints, and verification commands.
3. **Execute via the zero-dependency runner** (pipe the task brief on stdin so shell quoting never corrupts multiline prompts):
   - **PowerShell:**
     ```powershell
     @"
     <clear task brief, file scope, and acceptance checks>
     "@ | node "<pack-root>\shared\scripts\run-subagent.mjs" --workdir "<abs-workspace-path>"
     ```
   - **bash / zsh:**
     ```bash
     node "<pack-root>/shared/scripts/run-subagent.mjs" --workdir "<abs-workspace-path>" <<'EOF'
     <clear task brief, file scope, and acceptance checks>
     EOF
     ```
   - Pass `--model`, `--effort`, or `--sandbox` only if the user explicitly requested a one-off override for this run.
4. **Verify & report:** Inspect the JSON result (`ok`, `exitCode`, `stdout`, `stderr`), verify changed files, and summarize concisely for the user.
