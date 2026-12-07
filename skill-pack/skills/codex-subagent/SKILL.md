---
name: codex-subagent
description: Delegate the current implementation, debugging, or review task to the local OpenAI Codex CLI (`codex exec`) using the saved Codex model, reasoning effort, and sandbox in AnySubagent without changing the active engine or persistent toggle.
---

# Codex Subagent

Act as **Orchestrator** and delegate concrete execution to local `codex exec` via `../../shared/scripts/run-subagent.mjs`.

## Workflow

1. **Check saved Codex settings** (optional if inspecting defaults):
   ```bash
   node <pack-root>/shared/scripts/config.mjs status
   ```
2. **Run Codex non-interactively** with `--engine codex` (piping the task brief via stdin):
   - **PowerShell:**
     ```powershell
     @"
     <clear task brief, file scope, and verification checks>
     "@ | node "<pack-root>\shared\scripts\run-subagent.mjs" --engine codex --workdir "<abs-workspace-path>"
     ```
   - **bash / zsh:**
     ```bash
     node "<pack-root>/shared/scripts/run-subagent.mjs" --engine codex --workdir "<abs-workspace-path>" <<'EOF'
     <clear task brief, file scope, and verification checks>
     EOF
     ```
   - Add `--model <id>`, `--effort <low|medium|high|xhigh|max|ultra>`, or `--sandbox <workspace-write|read-only>` for one-off overrides.
3. **Verify & report:** Check the JSON output (`ok`, `exitCode`, `stdout`, `stderr`) and changed files, then report concisely to the user.
