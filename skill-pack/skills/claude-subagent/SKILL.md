---
name: claude-subagent
description: Delegate the current implementation, refactoring, or review task to the local Claude Code CLI (`claude -p`) using the saved Claude model, effort level, and permission mode in AnySubagent without changing the active engine or persistent toggle.
---

# Claude Subagent

Act as **Orchestrator** and delegate concrete execution to local `claude -p` via `../../shared/scripts/run-subagent.mjs`.

## Workflow

1. **Run Claude Code non-interactively** with `--engine claude` (piping the task brief via stdin):
   - **PowerShell:**
     ```powershell
     @"
     <clear task brief, file scope, and verification checks>
     "@ | node "<pack-root>\shared\scripts\run-subagent.mjs" --engine claude --workdir "<abs-workspace-path>"
     ```
   - **bash / zsh:**
     ```bash
     node "<pack-root>/shared/scripts/run-subagent.mjs" --engine claude --workdir "<abs-workspace-path>" <<'EOF'
     <clear task brief, file scope, and verification checks>
     EOF
     ```
   - Add `--model <opus|sonnet|haiku|full-id>`, `--effort <low|medium|high|xhigh|max>`, or `--sandbox <workspace-write|read-only>` (maps to `--permission-mode acceptEdits|plan`) for one-off overrides.
2. **Verify & report:** Check the JSON output (`ok`, `exitCode`, `stdout`, `stderr`) and changed files, then report concisely to the user.
