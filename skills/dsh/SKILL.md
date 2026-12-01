---
name: dsh
description: Run one task through DeepSeek Harness with its saved CodexSubagent profile.
disable-model-invocation: true
---

# Run once with DSH

1. Build a concrete task brief from the supplied text or current request. Include file scope, acceptance checks, and the absolute workspace path.
2. Call CodexSubagent’s `run_subagent` with `engine: "dsh"`, `task`, and `workdir`. The tool loads DSH’s saved profile even if another engine is selected or persistent delegation is off. Use `model` for an explicit profile override. DSH applies its own profile permissions and this runner cannot satisfy a read-only request using DSH.
3. Wait for the result, verify it against the brief, and report changes, checks, and any blocker.
