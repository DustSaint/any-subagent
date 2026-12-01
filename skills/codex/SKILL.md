---
name: codex
description: Delegate the current task's execution to the `codex-executor` subagent using the model, reasoning effort, and sandbox configured in the `codex-switch` plugin. Triggered via `/codex` even when the persistent switch is OFF.
---

# `/codex` — Run Task with Codex Subagent

Use this skill whenever the user invokes `/codex` (with or without inline instructions) to execute the current task through the `codex-executor` subagent, pulling its runtime parameters from the `codex-switch` plugin.

## Workflow

1. **Read Codex Switch configuration**:
   - Call `codex-switch_codex-switch` → `get_codex_mode` (`Arguments: {}`) to fetch the live `model`, `reasoningEffort`, and `sandbox`.
   - **Ignore `enabled: false`**: invoking `/codex` is an explicit per-request override to run via `codex-executor` right now without needing to flip the persistent switch ON.
   - If the user's message explicitly overrides a parameter for this run (e.g., asking for `read-only` review or a specific model/effort), apply that override for this call only (do not change saved `codex-switch` state unless the user asks to save it).
   - If `get_codex_mode` cannot be read, report the error to the user and stop before delegating.

2. **Plan and Delegate to `codex-executor`**:
   - Act as Orchestrator: clarify scope, decompose independent subtasks if needed, and define acceptance/verification criteria.
   - Launch `codex-executor` via `invoke_subagent` with:
     - Absolute workspace path
     - Concrete task brief, owned file scope, and verification checks
     - `model`, `reasoningEffort`, and `sandbox` from Step 1
   - For parallel write tasks in the same repo, either assign strictly disjoint files or use `Workspace: "share"` / `"branch"`.
   - For follow-ups on the same subtask, message the existing `codex-executor` via `send_message`.

3. **Review and Report**:
   - Wait for `codex-executor` to finish, verify the reported changes/checks, and present a concise summary to the user.
