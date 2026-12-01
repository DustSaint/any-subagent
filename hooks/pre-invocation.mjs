import { readFileSync } from 'node:fs';
import { formatModeBadge, formatOrchestrationDirective, SUBAGENT_RUN_ENV } from '../src/directive.mjs';
import { loadState, resolveLocale } from '../src/state.mjs';

async function preInvocation() {
  if (process.env[SUBAGENT_RUN_ENV] === '1') return {};
  const payload = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const { invocationNum } = payload;
  if (invocationNum !== undefined && !(Number.isFinite(invocationNum) && invocationNum <= 1)) return {};

  const state = await loadState();
  if (!state.enabled) return {};

  return {
    injectSteps: [{
      systemMessage: {
        systemMessage: formatOrchestrationDirective(state),
        metadata: {
          user_markdown: formatModeBadge(state, resolveLocale(state.locale)),
        },
      },
    }],
  };
}

let result = {};
try {
  result = await preInvocation();
} catch {
  // Invalid hook input or unreadable state must not block the host invocation.
}
process.stdout.write(`${JSON.stringify(result)}\n`);
