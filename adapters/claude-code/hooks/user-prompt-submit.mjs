import { loadPromptContext } from '../../prompt-context.mjs';

const additionalContext = await loadPromptContext();
const result = additionalContext === undefined ? {} : {
  hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext },
};
console.log(JSON.stringify(result));
