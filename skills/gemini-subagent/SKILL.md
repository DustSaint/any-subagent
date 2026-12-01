---
name: gemini-subagent
description: Run a task once through Gemini with its saved AnySubagent settings, regardless of the active engine or persistent switch.
disable-model-invocation: true
---

# Run once with Gemini

1. Turn the supplied text or current request into a task brief with the file scope and acceptance checks. Determine the absolute workspace path.
2. Call AnySubagent's MCP tool `run_subagent` with `engine: "gemini"`, `task`, and `workdir`. The tool uses Gemini's saved model. Pass only explicit per-run settings overrides. The call leaves the panel selection and settings unchanged.
3. Verify the result against the brief and report the changes, checks, and any blocker.
