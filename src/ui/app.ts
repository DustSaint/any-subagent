import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';

const efforts = ['low', 'medium', 'high', 'xhigh', 'ultra'] as const;
const sandboxes = ['workspace-write', 'read-only'] as const;

interface Settings {
  enabled: boolean;
  model: string;
  reasoningEffort: typeof efforts[number];
  sandbox: typeof sandboxes[number];
}

interface Mode extends Settings {
  updatedAt: string;
  presetModels: string[];
}

type ToolResult = Awaited<ReturnType<App['callServerTool']>>;
type HostContext = ReturnType<App['getHostContext']>;
type Status = 'progress' | 'success' | 'error';

const app = new App({ name: 'codex-switch', version: '0.1.0' }, {});
const form = document.querySelector<HTMLFormElement>('#configuration')!;
const controls = document.querySelector<HTMLFieldSetElement>('#settings')!;
const switchInput = document.querySelector<HTMLInputElement>('#mode-toggle')!;
const modeBadge = document.querySelector<HTMLElement>('#mode-badge')!;
const presets = document.querySelector<HTMLSelectElement>('#preset-model')!;
const modelInput = document.querySelector<HTMLInputElement>('#custom-model')!;
const applyButton = document.querySelector<HTMLButtonElement>('#apply-model')!;
const effortInputs = document.querySelectorAll<HTMLInputElement>('input[name="effort"]');
const sandboxInputs = document.querySelectorAll<HTMLInputElement>('input[name="sandbox"]');
const preview = document.querySelector<HTMLElement>('#command-preview')!;
const status = document.querySelector<HTMLElement>('#save-status')!;
const retryButton = document.querySelector<HTMLButtonElement>('#retry')!;

let savedMode: Mode | undefined;
let busy = false;
let connected = false;

function modeFrom(result: ToolResult): Mode {
  if (result.isError) {
    const detail = result.content.find((block) => block.type === 'text');
    throw new Error(detail?.text || '服务未能完成请求。');
  }

  const data = result.structuredContent;
  const reasoningEffort = efforts.find((effort) => effort === data?.reasoningEffort);
  const sandbox = sandboxes.find((choice) => choice === data?.sandbox);
  if (
    !data || typeof data.enabled !== 'boolean' || typeof data.model !== 'string' ||
    !reasoningEffort || !sandbox ||
    typeof data.updatedAt !== 'string' || !Array.isArray(data.presetModels) ||
    !data.presetModels.every((model) => typeof model === 'string')
  ) {
    throw new Error('服务返回的配置格式不正确。');
  }
  return {
    enabled: data.enabled,
    model: data.model,
    reasoningEffort,
    sandbox,
    updatedAt: data.updatedAt,
    presetModels: data.presetModels,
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

function render(mode: Mode) {
  switchInput.checked = mode.enabled;
  modeBadge.dataset.enabled = String(mode.enabled);
  modeBadge.textContent = mode.enabled ? '已开启' : '已关闭';

  const presetSelected = mode.presetModels.includes(mode.model);
  const customOption = new Option('自定义模型', '', false, !presetSelected);
  customOption.disabled = true;
  presets.replaceChildren(customOption, ...mode.presetModels.map((model) => (
    new Option(model, model, false, mode.model === model)
  )));

  for (const input of effortInputs) input.checked = input.value === mode.reasoningEffort;
  for (const input of sandboxInputs) input.checked = input.value === mode.sandbox;

  // The preview is a PowerShell command line. Show model metacharacters literally.
  const modelArgument = mode.model.replace(/[`"“”$]/g, '`$&');
  const modelFlag = mode.model.startsWith('-') ? '-m=' : '-m ';
  preview.textContent = `codex exec ${modelFlag}"${modelArgument}" -c 'model_reasoning_effort="${mode.reasoningEffort}"' -s ${mode.sandbox}`;
}

function acceptMode(mode: Mode, replaceDraft = false) {
  const hasDraft = savedMode && modelInput.value !== customValue(savedMode);
  if (!hasDraft || replaceDraft) modelInput.value = customValue(mode);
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

    const result = await app.callServerTool({ name: 'get_codex_mode', arguments: {} }, { timeout: 10000 });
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
  render({ ...previous, ...patch });
  setStatus('正在保存…', 'progress');

  try {
    const result = await app.callServerTool({ name: 'set_codex_mode', arguments: patch }, { timeout: 20000 });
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
presets.addEventListener('change', () => void save({ model: presets.value }));
modelInput.addEventListener('input', updateControls);
retryButton.addEventListener('click', () => void refresh());

for (const input of effortInputs) {
  input.addEventListener('change', () => void save({ reasoningEffort: input.value as Settings['reasoningEffort'] }));
}
for (const input of sandboxInputs) {
  input.addEventListener('change', () => void save({ sandbox: input.value as Settings['sandbox'] }));
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const model = modelInput.value.trim();
  if (model && model !== savedMode?.model) void save({ model }, true);
});

void refresh();
