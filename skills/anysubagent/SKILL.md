---
name: anysubagent
description: Run the current task once with the engine selected in the AnySubagent panel, even when persistent mode is off.
disable-model-invocation: true
---

# Run once with the selected engine

1. Turn the supplied text or current request into a task brief with the file scope and acceptance checks. Determine the absolute workspace path.
2. Call AnySubagent's MCP tool `run_subagent` with `task` and `workdir`. Omit `engine` so the tool uses the current selection and its saved settings. Pass only explicit per-run settings overrides. The call works with persistent mode off and leaves settings unchanged.
3. Verify the result against the brief and report the changes, checks, and any blocker.
