import { parseArgs } from 'node:util';
import { formatOrchestrationDirective, SUBAGENT_RUN_ENV } from '../src/directive.mjs';
import { loadState } from '../src/state.mjs';

export const defaultSharedDataDir = '~/.config/codex-subagent';

export async function loadPromptContext() {
  // A delegated engine can have the same hooks enabled in its own host.
  if (process.env[SUBAGENT_RUN_ENV] === '1') return undefined;

  const { values } = parseArgs({ options: { 'data-dir': { type: 'string' } } });
  const dataDir = values['data-dir'] || process.env.CODEX_SUBAGENT_DATA_DIR || defaultSharedDataDir;
  const state = await loadState(dataDir);
  return state.enabled ? formatOrchestrationDirective(state) : undefined;
}
