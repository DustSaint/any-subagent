---
name: claude
description: Run one task through Claude with its saved CodexSubagent settings.
disable-model-invocation: true
---

# Run once with Claude

1. Build a concrete task brief from the supplied text or current request. Include file scope, acceptance checks, and the absolute workspace path.
2. Call CodexSubagent’s `run_subagent` with `engine: "claude"`, `task`, and `workdir`. The tool loads Claude’s saved model and effort even if another engine is selected or persistent delegation is off. Forward any explicit settings overrides in this call only.
3. Wait for the result, verify it against the brief, and report changes, checks, and any blocker.
