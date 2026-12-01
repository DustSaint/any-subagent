import { readFileSync } from 'node:fs';
import { loadState } from '../src/state.mjs';

function asMarkdownCode(value) {
  const runs = value.match(/`+/g);
  if (!runs) return `\`${value}\``;
  const fence = '`'.repeat(1 + runs.reduce((longest, run) => Math.max(longest, run.length), 0));
  return `${fence} ${value} ${fence}`;
}

async function preInvocation() {
  const payload = JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, ''));
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return {};
  const { invocationNum } = payload;
  if (invocationNum !== undefined && !(Number.isFinite(invocationNum) && invocationNum <= 1)) return {};

  const { enabled, model, reasoningEffort, sandbox } = await loadState();
  if (!enabled) return {};

  return {
    injectSteps: [{
      systemMessage: {
        systemMessage: [
          'Codex subagent execution mode is ENABLED via codex-switch.',
          'Act as the Orchestrator: plan, decompose, and verify the work.',
          'Delegate concrete code edits, builds, and implementation tasks to the codex-executor subagent running local codex exec.',
          `Use -m ${JSON.stringify(model)} -c model_reasoning_effort="${reasoningEffort}" -s ${sandbox}.`,
          'Before delegating, call get_codex_mode to check current settings because this message can remain in conversation history. Use the latest model, reasoning effort, and sandbox. If the mode is now disabled, ignore this delegation directive.',
          'Treat the configured model ID as one literal argument. Use an argument array or escape the value for the active shell before launching.',
          'If the user is explicitly asking to toggle or configure codex-switch itself, call set_codex_mode or open_panel directly instead of delegating to Codex. Call open_panel directly when asked to open the panel.',
        ].join(' '),
        metadata: {
          user_markdown: `⚡ **Codex 子代理已开启** · 模型: ${asMarkdownCode(model)} · 思考强度: \`${reasoningEffort}\` · 沙箱: \`${sandbox}\``,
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
