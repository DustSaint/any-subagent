import { getEngines } from './engines.mjs';

export const SUBAGENT_RUN_ENV = 'CODEX_SUBAGENT_RUNNING';

function asMarkdownCode(value) {
  const runs = value.match(/`+/g);
  if (!runs) return `\`${value}\``;
  const fence = '`'.repeat(1 + runs.reduce((longest, run) => Math.max(longest, run.length), 0));
  return `${fence} ${value} ${fence}`;
}

function describeMode(state, engine, { markdown = false } = {}) {
  const show = markdown ? asMarkdownCode : (value) => value;
  const colon = markdown ? ': ' : '：';
  const fields = [`${engine.modelLabel}${colon}${show(state.model)}`];
  if (engine.supportsEffort) fields.push(`思考强度${colon}${show(state.reasoningEffort)}`);
  if (engine.supportsSandbox) fields.push(`沙箱${colon}${show(state.sandbox)}`);
  return fields.join(' · ');
}

export function formatModeSummary(state) {
  const engine = getEngines()[state.engine];
  return `${engine.label} 子代理${state.enabled ? '已开启' : '已关闭'} · ${describeMode(state, engine)}`;
}

export function formatModeBadge(state) {
  const engine = getEngines()[state.engine];
  return `⚡ **${engine.label} 子代理已开启** · ${describeMode(state, engine, { markdown: true })}`;
}

export function formatOrchestrationDirective(state) {
  const engine = getEngines()[state.engine];
  return [
    `Subagent execution mode is ENABLED via CodexSubagent. Active engine: ${engine.label}.`,
    `Current settings: ${JSON.stringify({
      engine: state.engine,
      model: state.model,
      ...(engine.supportsEffort ? { reasoningEffort: state.reasoningEffort } : {}),
      ...(engine.supportsSandbox ? { sandbox: state.sandbox } : {}),
    })}.`,
    'Act as the orchestrator: plan and scope concrete implementation tasks, then verify the results.',
    'Before delegating, call get_subagent_mode (legacy: get_codex_mode) because injected instructions may outlive their settings.',
    'Use run_subagent with the absolute workspace and a concrete task, file scope, and acceptance checks. Let it use the latest saved settings unless the user requests overrides.',
    'If automatic delegation has since been disabled, follow the user’s current request. An explicit slash command can still run once.',
    'For requests to configure the plugin or open its panel, call set_subagent_mode (legacy: set_codex_mode) or open_panel directly.',
  ].join(' ');
}
