# 项目规则片段（用于无原生 Hook 的宿主）

如果你的 AI 宿主（如 Cursor、Copilot 或纯 CLI）没有原生 `PreInvocation` Hook，可以把下面 3 行规则粘贴到项目的指令文件中，让主代理在重任务前自动检查 `anysubagent` 状态：

```markdown
## AnySubagent 子代理委派
- 在开始跨多文件实现、重构或多轮改测闭环前，先运行 `node <anysubagent-skill-dir>/scripts/config.mjs status`。
- 若 `enabled` 为 `true`，主代理负责规划与验收，具体执行委派给 `node <anysubagent-skill-dir>/scripts/run-subagent.mjs --workdir <绝对路径>`。
- 若 `enabled` 为 `false` 且改动涉及 3 个及以上文件或复杂构建闭环，先简短询问用户一次是否交由当前 AnySubagent 引擎执行。
```
