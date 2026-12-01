import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';

const engines = ['codex', 'claude', 'dsh', 'gemini'] as const;
const sandboxes = ['workspace-write', 'read-only'] as const;

interface Settings {
  enabled: boolean;
  engine: typeof engines[number];
  model: string;
  reasoningEffort: string | null;
  sandbox: typeof sandboxes[number];
}

interface Mode extends Settings {
  updatedAt: string;
  presetModels: string[];
  modelLabel: string;
  efforts: string[];
  supportsEffort: boolean;
  supportsSandbox: boolean;
  commandPreview: string;
}

type ToolResult = Awaited<ReturnType<App['callServerTool']>>;
type HostContext = ReturnType<App['getHostContext']>;
type Status = 'progress' | 'success' | 'error';

const app = new App({ name: 'codex-switch', version: '0.1.0' }, {});
const form = document.querySelector<HTMLFormElement>('#configuration')!;
const controls = document.querySelector<HTMLFieldSetElement>('#settings')!;
const switchInput = document.querySelector<HTMLInputElement>('#mode-toggle')!;
const modeBadge = document.querySelector<HTMLElement>('#mode-badge')!;
const engineInputs = document.querySelectorAll<HTMLInputElement>('input[name="engine"]');
const presets = document.querySelector<HTMLSelectElement>('#preset-model')!;
const modelLabel = document.querySelector<HTMLLabelElement>('#model-label')!;
const customModelLabel = document.querySelector<HTMLLabelElement>('#custom-model-label')!;
const modelInput = document.querySelector<HTMLInputElement>('#custom-model')!;
const applyButton = document.querySelector<HTMLButtonElement>('#apply-model')!;
const effortFields = document.querySelector<HTMLFieldSetElement>('#effort-fields')!;
const effortOptions = document.querySelector<HTMLElement>('#effort-options')!;
const sandboxOptions = document.querySelector<HTMLElement>('#sandbox-options')!;
const sandboxNote = document.querySelector<HTMLElement>('#sandbox-note')!;
const sandboxInputs = document.querySelectorAll<HTMLInputElement>('input[name="sandbox"]');
const preview = document.querySelector<HTMLElement>('#command-preview')!;
const status = document.querySelector<HTMLElement>('#save-status')!;
const retryButton = document.querySelector<HTMLButtonElement>('#retry')!;

let savedMode: Mode | undefined;
let busy = false;
let connected = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function modeFrom(result: ToolResult): Mode {
  if (result.isError) {
    const detail = result.content.find((block) => block.type === 'text');
    throw new Error(detail?.text || '服务未能完成请求。');
  }

  const data = result.structuredContent;
  const engine = engines.find((choice) => choice === data?.engine);
  const sandbox = sandboxes.find((choice) => choice === data?.sandbox);
  const metadata = engine && isRecord(data?.engines) ? data.engines[engine] : undefined;
  if (
    !data || !engine || !sandbox || !isRecord(metadata) ||
    typeof data.enabled !== 'boolean' || typeof data.model !== 'string' ||
    typeof data.updatedAt !== 'string' || typeof data.commandPreview !== 'string' ||
    !isStringList(data.presetModels) || !isStringList(metadata.efforts) ||
    typeof metadata.modelLabel !== 'string' || typeof metadata.supportsEffort !== 'boolean' ||
    typeof metadata.supportsSandbox !== 'boolean'
  ) {
    throw new Error('服务返回的配置格式不正确。');
  }

  const reasoningEffort = metadata.efforts.find((effort) => effort === data.reasoningEffort) ?? null;
  if (metadata.supportsEffort !== (reasoningEffort !== null)) {
    throw new Error('服务返回的思考强度与当前引擎不匹配。');
  }

  return {
    enabled: data.enabled,
    engine,
    model: data.model,
    reasoningEffort,
    sandbox,
    updatedAt: data.updatedAt,
    presetModels: data.presetModels,
    modelLabel: metadata.modelLabel,
    efforts: metadata.efforts,
    supportsEffort: metadata.supportsEffort,
    supportsSandbox: metadata.supportsSandbox,
    commandPreview: data.commandPreview,
  };
}

function applyHostContext(context: HostContext) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
}

function setStatus(message: string, tone: Status, retry = false) {
  status.textContent = message;
  status.dataset.tone = tone;
  retryButton.hidden = !retry;
}

function updateControls() {
  controls.disabled = busy || !connected || !savedMode;
  form.setAttribute('aria-busy', String(busy));
  const draft = modelInput.value.trim();
  applyButton.disabled = !draft || draft === savedMode?.model;
}

function customValue(mode: Mode) {
  return mode.presetModels.includes(mode.model) ? '' : mode.model;
}

function effortSegment(effort: string) {
  const label = document.createElement('label');
  label.className = 'segment';
  const radio = document.createElement('input');
  radio.className = 'sr-only';
  radio.type = 'radio';
  radio.name = 'effort';
  radio.value = effort;
  label.append(radio, effort);
  return label;
}

function render(mode: Mode) {
  switchInput.checked = mode.enabled;
  modeBadge.dataset.enabled = String(mode.enabled);
  modeBadge.textContent = mode.enabled ? '已开启' : '已关闭';

  for (const input of engineInputs) input.checked = input.value === mode.engine;

  modelLabel.textContent = mode.modelLabel;
  const customLabel = mode.engine === 'dsh' ? '自定义 Profile' : '自定义模型';
  const customHint = mode.engine === 'dsh' ? customLabel : `${customLabel} ID`;
  customModelLabel.textContent = customHint;
  modelInput.placeholder = customHint;
  const presetSelected = mode.presetModels.includes(mode.model);
  const customOption = new Option(customLabel, '', false, !presetSelected);
  customOption.disabled = true;
  presets.replaceChildren(customOption, ...mode.presetModels.map((model) => (
    new Option(model, model, false, mode.model === model)
  )));

  const effortInputs = effortOptions.querySelectorAll<HTMLInputElement>('input');
  if (effortInputs.length !== mode.efforts.length || mode.efforts.some((effort, index) => effortInputs[index].value !== effort)) {
    effortOptions.replaceChildren(...mode.efforts.map(effortSegment));
  }
  for (const input of effortOptions.querySelectorAll<HTMLInputElement>('input')) {
    input.checked = input.value === mode.reasoningEffort;
  }
  effortFields.hidden = !mode.supportsEffort;
  effortFields.disabled = !mode.supportsEffort;
  sandboxOptions.hidden = !mode.supportsSandbox;
  sandboxNote.hidden = mode.supportsSandbox;
  sandboxNote.textContent = mode.sandbox === 'read-only'
    ? 'DSH 的权限由 Profile 决定。当前全局沙箱为只读，插件会拦截 DSH 执行。可切换到其他引擎修改沙箱。'
    : 'DSH 的权限由当前 Profile 决定。';
  for (const input of sandboxInputs) {
    input.disabled = !mode.supportsSandbox;
    input.checked = input.value === mode.sandbox;
  }

  preview.textContent = mode.commandPreview;
}

function acceptMode(mode: Mode, replaceDraft = false) {
  const hasDraft = savedMode && modelInput.value !== customValue(savedMode);
  if (!hasDraft || replaceDraft || mode.engine !== savedMode?.engine) modelInput.value = customValue(mode);
  savedMode = mode;
  render(mode);
  updateControls();
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : '请重试。';
}

async function refresh() {
  if (busy) return;
  busy = true;
  updateControls();
  setStatus(connected ? '正在读取配置…' : '正在连接 Antigravity…', 'progress');

  try {
    if (!connected) {
      await app.connect(undefined, { timeout: 10000 });
      connected = true;
      applyHostContext(app.getHostContext());
    }

    const result = await app.callServerTool({ name: 'get_subagent_mode', arguments: {} }, { timeout: 10000 });
    acceptMode(modeFrom(result));
    setStatus('', 'progress');
  } catch (error) {
    setStatus(`读取失败：${errorText(error)}`, 'error', true);
  } finally {
    busy = false;
    updateControls();
  }
}

async function save(patch: Partial<Settings>, replaceDraft = false) {
  if (busy || !connected || !savedMode) return;
  const previous = savedMode;
  const focused = document.activeElement;
  busy = true;
  updateControls();
  setStatus('正在保存…', 'progress');

  try {
    const result = await app.callServerTool({ name: 'set_subagent_mode', arguments: patch }, { timeout: 20000 });
    acceptMode(modeFrom(result), replaceDraft);
    setStatus('已保存', 'success');
  } catch (error) {
    render(previous);
    setStatus(`保存失败：${errorText(error)}`, 'error', true);
  } finally {
    busy = false;
    updateControls();
    if (focused instanceof HTMLElement && document.hasFocus() && document.activeElement === document.body) {
      // Disabling the fieldset can move keyboard focus away during the request.
      const target = focused === applyButton && applyButton.disabled ? modelInput : focused;
      target.focus({ preventScroll: true });
    }
  }
}

app.ontoolinput = () => {
  if (!busy && !savedMode) setStatus('正在读取配置…', 'progress');
};

app.ontoolresult = (result) => {
  if (busy || !connected) return;
  try {
    const mode = modeFrom(result);
    // Antigravity may deliver the open_panel snapshot after the direct state read.
    if (!savedMode || mode.updatedAt > savedMode.updatedAt) {
      acceptMode(mode);
      setStatus('', 'progress');
    }
  } catch (error) {
    if (!savedMode) setStatus(`读取失败：${errorText(error)}`, 'error', true);
  }
};

app.onhostcontextchanged = applyHostContext;

app.onclose = () => {
  connected = false;
  updateControls();
  if (!busy) setStatus('Antigravity 连接已断开。', 'error', true);
};

switchInput.addEventListener('change', () => void save({ enabled: switchInput.checked }));
for (const input of engineInputs) {
  input.addEventListener('change', () => void save({ engine: input.value as Settings['engine'] }));
}
presets.addEventListener('change', () => void save({ model: presets.value }));
modelInput.addEventListener('input', updateControls);
retryButton.addEventListener('click', () => void refresh());

effortOptions.addEventListener('change', (event) => {
  if (event.target instanceof HTMLInputElement) void save({ reasoningEffort: event.target.value });
});
for (const input of sandboxInputs) {
  input.addEventListener('change', () => void save({ sandbox: input.value as Settings['sandbox'] }));
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const model = modelInput.value.trim();
  if (model && model !== savedMode?.model) void save({ model }, true);
});

void refresh();
