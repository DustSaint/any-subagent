import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENGINE_IDS, getEngineDefaults, StateValidationError, validateEngine, validateEngineConfig, validateSandbox } from './engines.mjs';

export { getCodexDefaults, REASONING_EFFORTS, SANDBOX_MODES, StateValidationError } from './engines.mjs';

export const LOCALES = Object.freeze(['auto', 'zh-CN', 'en']);

const localDataDir = fileURLToPath(new URL('../.data', import.meta.url));

export function resolveLocale(locale, hostLocale) {
  if (locale === 'zh-CN' || locale === 'en') return locale;
  const detectedLocale = hostLocale || new Intl.DateTimeFormat().resolvedOptions().locale;
  return detectedLocale.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export function resolveDataDir(override) {
  const dir = override || process.env.CODEX_SUBAGENT_DATA_DIR || process.env.PLUGIN_DATA || localDataDir;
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
        if (typeof value !== 'boolean') {
          throw new StateValidationError('enabled must be a boolean.');
        }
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
        if (!LOCALES.includes(value)) {
          throw new StateValidationError(`locale must be one of: ${LOCALES.join(', ')}.`);
        }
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
  const validatedConfigs = Object.fromEntries(Object.entries(savedConfigs).map(([id, config]) => [id, validateEngineConfig(id, config)]));
  if (updatedAt !== undefined && (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt)))) {
    throw new StateValidationError('state.json contains an invalid updatedAt timestamp.');
  }

  // Legacy snapshots only stored the active model and effort at the top level.
  const engineConfigs = Object.fromEntries(ENGINE_IDS.map((id) => {
    const config = { ...(id === engine ? legacyConfig : {}), ...validatedConfigs[id] };
    const complete = config.model !== undefined && config.reasoningEffort !== undefined;
    return [id, complete ? config : { ...getEngineDefaults(id), ...config }];
  }));
  return {
    enabled, engine, sandbox, locale, engineConfigs, ...engineConfigs[engine],
    updatedAt: updatedAt === undefined ? new Date().toISOString() : new Date(updatedAt).toISOString(),
  };
}

export async function saveState(dataDir, patch) {
  const dir = resolveDataDir(dataDir);
  validateObject(patch, 'Subagent settings');
  if (Object.keys(patch).length === 0) return loadState(dir);

  // Only writers need the locking dependency. Hook readers see the old or new complete file.
  const { default: lockfile } = await import('proper-lockfile');
  const statePath = join(dir, 'state.json');
  let lockError;
  await mkdir(dir, { recursive: true });
  const release = await lockfile.lock(dir, {
    lockfilePath: `${statePath}.lock`,
    // Give a crashed writer's lock enough time to expire during this request.
    retries: { retries: 30, factor: 1.5, minTimeout: 15, maxTimeout: 500 },
    onCompromised(error) { lockError = error; },
  });

  const tempPath = join(dir, `state.${randomUUID()}.tmp`);
  let state;
  try {
    const current = await loadState(dir);
    // A concurrent update may have switched engines while this writer waited for the lock.
    const {
      engine = current.engine, enabled = current.enabled, sandbox = current.sandbox, locale = current.locale, ...config
    } = validateStatePatch(patch, current.engine);
    const activeConfig = { ...current.engineConfigs[engine], ...config };
    const engineConfigs = { ...current.engineConfigs, [engine]: activeConfig };
    state = { enabled, engine, sandbox, locale, engineConfigs, ...activeConfig, updatedAt: new Date().toISOString() };
    await writeFile(tempPath, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    if (lockError) throw lockError;
    await rename(tempPath, statePath);
  } catch (error) {
    // Preserve the write error when cleanup or lock release also fails.
    await Promise.allSettled([rm(tempPath, { force: true }), release()]);
    throw error;
  }

  await release();
  return state;
}
