import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';

export const REASONING_EFFORTS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'max', 'ultra']);
export const SANDBOX_MODES = Object.freeze(['workspace-write', 'read-only']);

const codexFallbackPresets = ['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-5.4', 'gpt-5.3-codex', 'gpt-5.2-codex', 'o3'];
const registry = {
  codex: { label: 'Codex', modelLabel: '模型', efforts: REASONING_EFFORTS, supportsSandbox: true },
  claude: {
    label: 'Claude', modelLabel: '模型', efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    supportsSandbox: true, model: 'opus', reasoningEffort: 'high',
    presetModels: ['opus', 'sonnet', 'haiku', 'claude-opus-4-6', 'claude-sonnet-4-6'],
  },
  dsh: {
    label: 'DSH', modelLabel: 'Profile', efforts: [], supportsSandbox: false,
    model: 'headless', reasoningEffort: null, presetModels: ['headless', 'tui', 'web'],
  },
  gemini: {
    label: 'Gemini', modelLabel: '模型', efforts: [], supportsSandbox: true,
    model: 'gemini-2.5-pro', reasoningEffort: null, presetModels: ['gemini-2.5-pro', 'gemini-2.5-flash', 'auto'],
  },
};
export const ENGINE_IDS = Object.freeze(Object.keys(registry));

export class StateValidationError extends TypeError {}

function normalizeModel(value) {
  if (typeof value !== 'string' || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) return undefined;
  return value.trim() || undefined;
}

function parseTomlString(value) {
  if (value.startsWith("'")) return value.slice(1, -1);
  // TOML also allows eight-digit Unicode escapes, including non-BMP characters.
  const jsonString = value.replace(/\\(?:U([\da-fA-F]{8})|.)/g, (escaped, unicode) => {
    if (unicode === undefined) return escaped;
    return JSON.stringify(String.fromCodePoint(Number.parseInt(unicode, 16))).slice(1, -1);
  });
  return JSON.parse(jsonString);
}

function getCodexCachedModels() {
  let raw = '';
  try {
    raw = readFileSync(join(homedir(), '.codex', 'models_cache.json'), 'utf8');
  } catch (error) {
    if (['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) return [];
    throw error;
  }

  try {
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
    if (!Array.isArray(parsed?.models)) return [];
    return parsed.models
      .filter((entry) => entry && typeof entry === 'object' && entry.visibility !== 'hide')
      .sort((a, b) => (Number.isFinite(a.priority) ? a.priority : 999) - (Number.isFinite(b.priority) ? b.priority : 999))
      .map((entry) => normalizeModel(entry.slug))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function getCodexDefaults() {
  let config = '';
  try {
    config = readFileSync(join(homedir(), '.codex', 'config.toml'), 'utf8');
  } catch (error) {
    if (!['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) throw error;
  }

  // Root values precede TOML table headers. Profile overrides must not become global defaults.
  const root = config.replace(/^\uFEFF/, '').split(/^[ \t]*\[\[?[^\]\r\n]+\]\]?[ \t]*(?:#[^\r\n]*)?\r?$/m, 1)[0];
  const entries = root.matchAll(/^[ \t]*(model|model_reasoning_effort)[ \t]*=[ \t]*("(?:[^"\\\r\n]|\\.)*"|'[^'\r\n]*')[ \t]*(?:#[^\r\n]*)?\r?$/gm);
  const settings = {};
  for (const [, key, value] of entries) {
    try {
      settings[key] = parseTomlString(value);
    } catch (error) {
      if (!(error instanceof SyntaxError || error instanceof RangeError)) throw error;
      // An invalid TOML string is not a usable CLI model or effort default.
    }
  }
  const cachedModels = getCodexCachedModels();
  const basePresets = cachedModels.length > 0 ? cachedModels : codexFallbackPresets;
  const model = normalizeModel(settings.model) ?? basePresets[0];
  const detectedEffort = settings.model_reasoning_effort;
  const reasoningEffort = REASONING_EFFORTS.includes(detectedEffort) ? detectedEffort : 'high';
  return { model, reasoningEffort, presetModels: [...new Set([model, ...basePresets])] };
}

export function validateEngine(engine) {
  if (!ENGINE_IDS.includes(engine)) {
    throw new StateValidationError(`engine must be one of: ${ENGINE_IDS.join(', ')}.`);
  }
  return engine;
}

export function getEngineDefaults(engine) {
  validateEngine(engine);
  const { model, reasoningEffort } = engine === 'codex' ? getCodexDefaults() : registry[engine];
  return { model, reasoningEffort };
}

export function getEngines() {
  return Object.fromEntries(ENGINE_IDS.map((engine) => {
    const { label, modelLabel, efforts, supportsSandbox } = registry[engine];
    const { presetModels } = engine === 'codex' ? getCodexDefaults() : registry[engine];
    return [engine, {
      label, efforts: [...efforts], presetModels: [...presetModels], modelLabel,
      supportsEffort: efforts.length > 0, supportsSandbox,
    }];
  }));
}

export function validateEngineConfig(engine, patch) {
  validateEngine(engine);
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new StateValidationError(`Settings for ${engine} must be an object.`);
  }

  const normalized = {};
  const { efforts } = registry[engine];
  for (const [key, value] of Object.entries(patch)) {
    switch (key) {
      case 'model': {
        const model = normalizeModel(value);
        if (model === undefined) {
          throw new StateValidationError('model must be a non-empty single-line model ID without control characters.');
        }
        if (engine === 'dsh' && (model === '.' || model === '..' || /[/:\\]/.test(model))) {
          throw new StateValidationError('The DSH profile must be a single directory name.');
        }
        normalized.model = model;
        break;
      }
      case 'reasoningEffort':
        if (efforts.length === 0 && value !== null) {
          throw new StateValidationError(`${registry[engine].label} does not support reasoningEffort.`);
        }
        if (efforts.length > 0 && !efforts.includes(value)) {
          throw new StateValidationError(`reasoningEffort must be one of: ${efforts.join(', ')}.`);
        }
        normalized.reasoningEffort = value;
        break;
      default:
        throw new StateValidationError(`Unknown ${registry[engine].label} setting: ${key}.`);
    }
  }
  return normalized;
}

export function validateSandbox(sandbox) {
  if (!SANDBOX_MODES.includes(sandbox)) {
    throw new StateValidationError(`sandbox must be one of: ${SANDBOX_MODES.join(', ')}.`);
  }
  return sandbox;
}

export function resolveInvocationSettings(engine, { model, reasoningEffort, sandbox = 'workspace-write' }) {
  const patch = {};
  if (model !== undefined) patch.model = model;
  if (reasoningEffort !== undefined) patch.reasoningEffort = reasoningEffort;
  const config = validateEngineConfig(engine, patch);
  const defaults = model === undefined || reasoningEffort === undefined ? getEngineDefaults(engine) : {};
  return { ...defaults, ...config, sandbox: validateSandbox(sandbox) };
}

function option(flag, value) {
  return value.startsWith('-') ? [`${flag}=${value}`] : [flag, value];
}

function engineArgs(engine, { model, reasoningEffort, sandbox, workdir, task, skipGitCheck }) {
  switch (engine) {
    case 'codex':
      return [
        'exec', ...option('-m', model), '-c', `model_reasoning_effort="${reasoningEffort}"`,
        '-s', sandbox, '-C', workdir, ...(skipGitCheck ? ['--skip-git-repo-check'] : []), '-',
      ];
    case 'claude':
      return [
        '-p', ...option('--model', model), '--effort', reasoningEffort,
        '--permission-mode', sandbox === 'read-only' ? 'plan' : 'acceptEdits',
      ];
    case 'dsh': {
      // Both the DSH launcher and the selected app parse argv. Keep prompt text out of both parsers' flags.
      const needsSeparator = typeof task === 'string' && (task.startsWith('-') || ['web', 'plugin'].includes(task));
      return [...option('--profile', model), ...(needsSeparator ? ['--', '--'] : []), task];
    }
    case 'gemini':
      return [
        ...(typeof task === 'string' && task.startsWith('-') ? [`--prompt=${task}`] : ['-p', task]),
        ...option('-m', model), '--approval-mode', sandbox === 'read-only' ? 'plan' : 'auto_edit',
      ];
  }
}

export function buildInvocation(engine, { workdir, task, ...options }) {
  const settings = resolveInvocationSettings(engine, options);
  if (typeof workdir !== 'string' || !isAbsolute(workdir) || workdir.includes('\0')) {
    throw new StateValidationError('workdir must be an absolute directory path.');
  }
  if (typeof task !== 'string' || !task.trim() || task.includes('\0')) {
    throw new StateValidationError('task must be non-empty text without NUL characters.');
  }

  const cwd = resolve(workdir);
  return {
    command: engine,
    args: engineArgs(engine, { ...settings, workdir: cwd, task, skipGitCheck: engine === 'codex' && !existsSync(join(cwd, '.git')) }),
    stdin: engine === 'codex' || engine === 'claude' ? task : null,
    cwd,
  };
}

function powerShellArg(value) {
  if (/^[\w./:\\-]+$/.test(value)) return value;
  return `'${value.replace(/['‘’]/gu, '$&$&')}'`;
}

export function formatCommandPreview({ engine = 'codex', workdir, ...options }) {
  const settings = resolveInvocationSettings(engine, options);
  const currentDir = Symbol('current PowerShell directory');
  const prompt = Symbol('PowerShell task variable');
  const cwd = workdir === undefined ? currentDir : resolve(workdir);
  const args = engineArgs(engine, {
    ...settings, workdir: cwd, task: prompt,
    skipGitCheck: engine === 'codex' && typeof cwd === 'string' && !existsSync(join(cwd, '.git')),
  }).map((arg) => {
    if (arg === currentDir) return '(Get-Location).Path';
    if (arg === prompt) return '$task';
    return powerShellArg(arg);
  });
  const pipe = engine === 'codex' || engine === 'claude' ? '$task | ' : '';
  const preview = `${pipe}${engine} ${args.join(' ')}`;
  if (engine === 'codex' || cwd === currentDir) return preview;
  return `Push-Location -LiteralPath ${powerShellArg(cwd)}\ntry { ${preview} } finally { Pop-Location }`;
}
