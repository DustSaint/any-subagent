---
name: dsh-subagent
description: Run a task once through DeepSeek Harness with its saved AnySubagent profile, regardless of the active engine or persistent switch.
disable-model-invocation: true
---

# Run once with DSH

1. Turn the supplied text or current request into a task brief with the file scope and acceptance checks. Determine the absolute workspace path.
2. Call AnySubagent's MCP tool `run_subagent` with `engine: "dsh"`, `task`, and `workdir`. The tool uses DSH's saved profile. Use `model` if the user requests a profile for this run. DSH follows its profile permissions and the tool rejects `read-only` runs with DSH. If the task requires read-only access, report that limitation and let the user choose another engine.
3. Verify the result against the brief and report the changes, checks, and any blocker.
