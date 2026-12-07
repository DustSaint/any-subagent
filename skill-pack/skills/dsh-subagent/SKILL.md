---
name: dsh-subagent
description: Delegate the current task to the local DeepSeek Harness CLI (`dsh --profile <profile>`) using the saved DSH profile in AnySubagent without changing the active engine or persistent toggle.
---

# DSH Subagent

Act as **Orchestrator** and delegate concrete execution to local `dsh` via `../../shared/scripts/run-subagent.mjs`.

## Workflow

1. **Run DSH non-interactively** with `--engine dsh`:
   - **PowerShell:**
     ```powershell
     @"
     <clear task brief, file scope, and verification checks>
     "@ | node "<pack-root>\shared\scripts\run-subagent.mjs" --engine dsh --workdir "<abs-workspace-path>"
     ```
   - **bash / zsh:**
     ```bash
     node "<pack-root>/shared/scripts/run-subagent.mjs" --engine dsh --workdir "<abs-workspace-path>" <<'EOF'
     <clear task brief, file scope, and verification checks>
     EOF
     ```
   - Pass `--model <profile>` (default: `headless`) to override the DSH profile for this run.
   - Note: DSH permissions are controlled by its profile, so `run-subagent.mjs` refuses `--sandbox read-only` to prevent unintended writes.
2. **Verify & report:** Check the JSON output (`ok`, `exitCode`, `stdout`, `stderr`) and changed files, then report concisely to the user.
