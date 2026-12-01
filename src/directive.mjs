import { getEngines } from './engines.mjs';
import { resolveLocale } from './state.mjs';

export const SUBAGENT_RUN_ENV = 'CODEX_SUBAGENT_RUNNING';

function asMarkdownCode(value) {
  const runs = value.match(/`+/g);
  if (!runs) return `\`${value}\``;
  const fence = '`'.repeat(1 + runs.reduce((longest, run) => Math.max(longest, run.length), 0));
  return `${fence} ${value} ${fence}`;
}

const modeCopy = {
  'zh-CN': { model: '模型', profile: '配置档', effort: '思考强度', sandbox: '沙箱', on: '子代理已开启', off: '子代理已关闭', colon: '：' },
  en: { model: 'Model', profile: 'Profile', effort: 'Reasoning Effort', sandbox: 'Sandbox', on: 'subagent mode is on', off: 'subagent mode is off', colon: ': ' },
};

function describeMode(state, locale, { markdown = false } = {}) {
  const engine = getEngines()[state.engine];
  const copy = modeCopy[locale];
  const show = markdown ? asMarkdownCode : (value) => value;
  const field = (label, value) => `${label}${copy.colon}${show(value)}`;
  const fields = [field(state.engine === 'dsh' ? copy.profile : copy.model, state.model)];
  if (engine.supportsEffort) fields.push(field(copy.effort, state.reasoningEffort));
  if (engine.supportsSandbox) fields.push(field(copy.sandbox, state.sandbox));
  const title = `${engine.label} ${state.enabled ? copy.on : copy.off}`;
  return [markdown ? `**${title}**` : title, ...fields].join(' · ');
}

export function formatModeSummary(state) {
  return describeMode(state, resolveLocale(state.locale));
}

export function formatModeBadge(state, locale = resolveLocale(state.locale)) {
  return `⚡ ${describeMode(state, locale, { markdown: true })}`;
}

export function formatOrchestrationDirective(state) {
  const engine = getEngines()[state.engine];
  return [
    `Subagent execution mode is ENABLED via AnySubagent. Active engine: ${engine.label}.`,
    `Current settings: ${JSON.stringify({
      engine: state.engine,
      model: state.model,
      ...(engine.supportsEffort ? { reasoningEffort: state.reasoningEffort } : {}),
      ...(engine.supportsSandbox ? { sandbox: state.sandbox } : {}),
    })}.`,
    'Act as the orchestrator: plan and scope concrete implementation tasks, then verify the results.',
    'Before delegating, call get_subagent_mode (legacy: get_codex_mode) because injected instructions may outlive their settings.',
    'Use run_subagent with the absolute workspace and a concrete task, file scope, and acceptance checks. Let it use the latest saved settings unless the user requests overrides.',
    'If automatic delegation has since been disabled, follow the user’s current request. Explicit one-shot commands still work: /anysubagent, /codex-subagent, /claude-subagent, /dsh-subagent, and /gemini-subagent.',
    'For requests to configure the plugin or open its panel, call set_subagent_mode (legacy: set_codex_mode) or open_panel directly.',
  ].join(' ');
}
