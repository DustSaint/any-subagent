import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { ENGINE_IDS, getEngineDefaults, StateValidationError, validateEngine, validateEngineConfig, validateSandbox } from './engines.mjs';

export { ENGINE_IDS, getCodexDefaults, getEngines, REASONING_EFFORTS, SANDBOX_MODES, StateValidationError } from './engines.mjs';

export const LOCALES = Object.freeze(['auto', 'zh-CN', 'en']);

export function resolveDataDir(override) {
  const dir = override || process.env.ANYSUBAGENT_DATA_DIR || process.env.CODEX_SUBAGENT_DATA_DIR || join(homedir(), '.config', 'anysubagent');
  if (dir === '~') return homedir();
  return resolve(/^~[/\\]/.test(dir) ? join(homedir(), dir.slice(2)) : dir);
}

function validateObject(value, subject) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new StateValidationError(`${subject} must be an object.`);
  }
}

export function validateStatePatch(patch, activeEngine = 'codex') {
  validateObject(patch, 'Subagent settings');
  const engine = Object.hasOwn(patch, 'engine') ? validateEngine(patch.engine) : activeEngine;
  const normalized = {};
  const config = {};
  for (const [key, value] of Object.entries(patch)) {
    switch (key) {
      case 'enabled':
        if (typeof value !== 'boolean') throw new StateValidationError('enabled must be a boolean.');
        normalized.enabled = value;
        break;
      case 'engine':
        normalized.engine = engine;
        break;
      case 'model':
      case 'reasoningEffort':
        config[key] = value;
        break;
      case 'sandbox':
        normalized.sandbox = validateSandbox(value);
        break;
      case 'locale':
        if (!LOCALES.includes(value)) throw new StateValidationError(`locale must be one of: ${LOCALES.join(', ')}.`);
        normalized.locale = value;
        break;
      default:
        throw new StateValidationError(`Unknown subagent setting: ${key}.`);
    }
  }
  return { ...normalized, ...validateEngineConfig(engine, config) };
}

export async function loadState(dataDir) {
  const statePath = join(resolveDataDir(dataDir), 'state.json');
  let raw = '{}';
  try {
    raw = await readFile(statePath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const stored = JSON.parse(raw.replace(/^\uFEFF/, ''));
  validateObject(stored, 'state.json');
  const { updatedAt, engineConfigs: savedConfigs = {}, ...fields } = stored;
  const { enabled = false, engine = 'codex', sandbox = 'workspace-write', locale = 'auto', ...legacyConfig } =
    validateStatePatch(fields);
  validateObject(savedConfigs, 'engineConfigs');
  const validatedConfigs = Object.fromEntries(
    Object.entries(savedConfigs).map(([id, config]) => [id, validateEngineConfig(id, config)]),
  );

  const engineConfigs = Object.fromEntries(ENGINE_IDS.map((id) => {
    const config = { ...(id === engine ? legacyConfig : {}), ...validatedConfigs[id] };
    const complete = config.model !== undefined && config.reasoningEffort !== undefined;
    return [id, complete ? config : { ...getEngineDefaults(id), ...config }];
  }));

  return {
    enabled,
    engine,
    sandbox,
    locale,
    engineConfigs,
    ...engineConfigs[engine],
    updatedAt: updatedAt === undefined ? new Date().toISOString() : new Date(updatedAt).toISOString(),
  };
}

export async function saveState(dataDir, patch) {
  const dir = resolveDataDir(dataDir);
  validateObject(patch, 'Subagent settings');
  if (Object.keys(patch).length === 0) return loadState(dir);

  await mkdir(dir, { recursive: true });
  const current = await loadState(dir);
  const {
    engine = current.engine,
    enabled = current.enabled,
    sandbox = current.sandbox,
    locale = current.locale,
    ...config
  } = validateStatePatch(patch, current.engine);
  const activeConfig = { ...current.engineConfigs[engine], ...config };
  const engineConfigs = { ...current.engineConfigs, [engine]: activeConfig };
  const state = {
    enabled,
    engine,
    sandbox,
    locale,
    engineConfigs,
    ...activeConfig,
    updatedAt: new Date().toISOString(),
  };

  const statePath = join(dir, 'state.json');
  const tempPath = join(dir, `state.${randomUUID()}.tmp`);
  try {
    await writeFile(tempPath, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    await rename(tempPath, statePath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
  return state;
}
