# Persistent Mode Snippet for `AGENTS.md` / `CLAUDE.md`

For hosts without native `PreInvocation` hooks (such as Cursor, GitHub Copilot, or plain CLI setups), add these 3 lines to your project's `AGENTS.md` or `CLAUDE.md` so your main agent automatically checks `anysubagent-switch` before heavy implementation work:

```markdown
## AnySubagent Delegation
- Before substantial multi-file implementation, refactoring, or edit-build-test loops, check `node <skill-pack>/shared/scripts/config.mjs status`.
- If `enabled` is `true`, act as Orchestrator (plan, decompose, verify) and delegate concrete execution via `node <skill-pack>/shared/scripts/run-subagent.mjs --workdir <abs-path>`.
- If `enabled` is `false` and the task spans 3+ files or a multi-step build/test loop, briefly ask the user once whether to delegate to the active AnySubagent engine.
```
