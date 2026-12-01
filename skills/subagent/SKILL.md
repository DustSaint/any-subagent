---
name: subagent
description: Run one task through the CodexSubagent engine selected in the panel.
disable-model-invocation: true
---

# Run once with the active engine

1. Build a concrete task brief from the supplied text or current request. Include file scope, acceptance checks, and the absolute workspace path.
2. Call CodexSubagent’s `run_subagent` with `task` and `workdir`. The tool uses the current engine and its saved settings even if persistent delegation is off. Forward any explicit per-call overrides.
3. Wait for the result, verify it against the brief, and report changes, checks, and any blocker.
