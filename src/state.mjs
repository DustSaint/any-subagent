import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REASONING_EFFORTS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'ultra']);
export const SANDBOX_MODES = Object.freeze(['workspace-write', 'read-only']);

const presetModels = ['gpt-6.2-sol', 'gpt-5.4', 'gpt-5.3-codex', 'gpt-5.2-codex', 'o3'];
const localDataDir = fileURLToPath(new URL('../.data', import.meta.url));

export class StateValidationError extends TypeError {}

export function resolveDataDir(override) {
  return resolve(override || process.env.PLUGIN_DATA || localDataDir);
}

function normalizeModel(value) {
  if (typeof value !== 'string' || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) return undefined;
  return value.trim() || undefined;
}

function parseTomlString(value) {
  // TOML also allows eight-digit Unicode escapes, including non-BMP characters.
  const jsonString = value.replace(/\\(?:U([\da-fA-F]{8})|.)/g, (escaped, unicode) => {
    if (unicode === undefined) return escaped;
    return JSON.stringify(String.fromCodePoint(Number.parseInt(unicode, 16))).slice(1, -1);
  });
  return JSON.parse(jsonString);
}

export function getCodexDefaults() {
  let config = '';
  try {
    config = readFileSync(join(homedir(), '.codex', 'config.toml'), 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  // Root values precede TOML table headers. Profile overrides must not become global defaults.
  const root = config.replace(/^\uFEFF/, '').split(/^[ \t]*\[\[?[^\]\r\n]+\]\]?[ \t]*(?:#[^\r\n]*)?\r?$/m, 1)[0];
  const entries = root.matchAll(/^[ \t]*(model|model_reasoning_effort)[ \t]*=[ \t]*("(?:[^"\\\r\n]|\\.)*")[ \t]*(?:#[^\r\n]*)?\r?$/gm);
  const settings = Object.fromEntries(Array.from(entries, ([, key, value]) => [key, parseTomlString(value)]));
  const model = normalizeModel(settings.model) ?? presetModels[0];
  const detectedEffort = settings.model_reasoning_effort;
  const reasoningEffort = REASONING_EFFORTS.includes(detectedEffort) ? detectedEffort : 'high';

  return { model, reasoningEffort, presetModels: [...new Set([model, ...presetModels])] };
}

export function validateStatePatch(patch) {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new StateValidationError('Codex settings must be an object.');
  }

  const normalized = {};
  for (const [key, value] of Object.entries(patch)) {
    switch (key) {
      case 'enabled':
        if (typeof value !== 'boolean') {
          throw new StateValidationError('enabled must be a boolean.');
        }
        normalized.enabled = value;
        break;
      case 'model': {
        const model = normalizeModel(value);
        if (model === undefined) {
          throw new StateValidationError('model must be a non-empty single-line model ID without control characters.');
        }
        normalized.model = model;
        break;
      }
      case 'reasoningEffort':
        if (!REASONING_EFFORTS.includes(value)) {
          throw new StateValidationError(`reasoningEffort must be one of: ${REASONING_EFFORTS.join(', ')}.`);
        }
        normalized.reasoningEffort = value;
        break;
      case 'sandbox':
        if (!SANDBOX_MODES.includes(value)) {
          throw new StateValidationError(`sandbox must be one of: ${SANDBOX_MODES.join(', ')}.`);
        }
        normalized.sandbox = value;
        break;
      default:
        throw new StateValidationError(`Unknown Codex setting: ${key}.`);
    }
  }
  return normalized;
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
  if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) {
    throw new StateValidationError('state.json must contain an object.');
  }
  const { updatedAt, ...fields } = stored;
  const state = validateStatePatch(fields);
  if (updatedAt !== undefined && (typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt)))) {
    throw new StateValidationError('state.json contains an invalid updatedAt timestamp.');
  }

  const defaults = state.model !== undefined && state.reasoningEffort !== undefined ? state : getCodexDefaults();
  return {
    enabled: state.enabled ?? false,
    model: state.model ?? defaults.model,
    reasoningEffort: state.reasoningEffort ?? defaults.reasoningEffort,
    sandbox: state.sandbox ?? 'workspace-write',
    updatedAt: updatedAt === undefined ? new Date().toISOString() : new Date(updatedAt).toISOString(),
  };
}

export async function saveState(dataDir, patch) {
  const dir = resolveDataDir(dataDir);
  const settings = validateStatePatch(patch);
  if (Object.keys(settings).length === 0) return loadState(dir);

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
    state = { ...current, ...settings, updatedAt: new Date().toISOString() };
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
