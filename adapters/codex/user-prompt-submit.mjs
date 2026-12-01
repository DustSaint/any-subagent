import { loadPromptContext } from '../prompt-context.mjs';

const additionalContext = await loadPromptContext();
// Codex CLI reads the event envelope. Keep the simple field for direct callers.
const result = additionalContext === undefined ? {} : {
  additionalContext,
  hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext },
};
console.log(JSON.stringify(result));
