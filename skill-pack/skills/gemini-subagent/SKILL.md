---
name: gemini-subagent
description: Delegate the current implementation, analysis, or review task to the local Gemini CLI (`gemini -p`) using the saved Gemini model and approval mode in AnySubagent without changing the active engine or persistent toggle.
---

# Gemini Subagent

Act as **Orchestrator** and delegate concrete execution to local `gemini -p` via `../../shared/scripts/run-subagent.mjs`.

## Workflow

1. **Run Gemini CLI non-interactively** with `--engine gemini`:
   - **PowerShell:**
     ```powershell
     @"
     <clear task brief, file scope, and verification checks>
     "@ | node "<pack-root>\shared\scripts\run-subagent.mjs" --engine gemini --workdir "<abs-workspace-path>"
     ```
   - **bash / zsh:**
     ```bash
     node "<pack-root>/shared/scripts/run-subagent.mjs" --engine gemini --workdir "<abs-workspace-path>" <<'EOF'
     <clear task brief, file scope, and verification checks>
     EOF
     ```
   - Add `--model <gemini-2.5-pro|gemini-2.5-flash|auto|id>` or `--sandbox <workspace-write|read-only>` (maps to `--approval-mode auto_edit|plan`) for one-off overrides.
2. **Verify & report:** Check the JSON output (`ok`, `exitCode`, `stdout`, `stderr`) and changed files, then report concisely to the user.
