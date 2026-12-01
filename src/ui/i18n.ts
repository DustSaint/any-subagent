export type UiLocale = 'zh-CN' | 'en';
export type LocaleSetting = 'auto' | UiLocale;

export function resolveUiLocale(setting: LocaleSetting | undefined, hostLocale?: string): UiLocale {
  if (setting === 'zh-CN' || setting === 'en') return setting;
  const candidate = hostLocale || (typeof navigator !== 'undefined' ? navigator.language : '') || 'zh-CN';
  return candidate.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export interface Messages {
  modeTitle: string;
  modeHint: string;
  enabled: string;
  disabled: string;
  loadingBadge: string;
  engineLegend: string;
  modelLabel: string;
  profileLabel: string;
  loadingPresets: string;
  customModel: string;
  customModelId: string;
  customProfile: string;
  apply: string;
  effortLegend: string;
  sandboxLegend: string;
  workspaceWrite: string;
  readOnly: string;
  dshSandboxNormal: string;
  dshSandboxReadOnly: string;
  previewTitle: string;
  previewWaiting: string;
  connecting: string;
  loading: string;
  saving: string;
  saved: string;
  disconnected: string;
  retry: string;
  readFailed: (detail: string) => string;
  saveFailed: (detail: string) => string;
  fallbackError: string;
  serviceError: string;
  invalidPayload: string;
  invalidEffort: string;
  tipAria: string;
  tipTitle: string;
  tipLine1: string;
  tipLine2: string;
  langAria: string;
}

export const messages: Record<UiLocale, Messages> = {
  'zh-CN': {
    modeTitle: '子代理常驻模式',
    modeHint: '在新一轮对话中自动启用所选引擎',
    enabled: '已开启',
    disabled: '已关闭',
    loadingBadge: '读取中',
    engineLegend: '子代理引擎',
    modelLabel: '模型',
    profileLabel: 'Profile',
    loadingPresets: '读取预设模型…',
    customModel: '自定义模型',
    customModelId: '自定义模型 ID',
    customProfile: '自定义 Profile',
    apply: '应用',
    effortLegend: '思考强度',
    sandboxLegend: '沙箱',
    workspaceWrite: '工作区可写',
    readOnly: '只读',
    dshSandboxNormal: 'DSH 的权限由当前 Profile 决定。',
    dshSandboxReadOnly: 'DSH 的权限由 Profile 决定。当前全局沙箱为只读，插件会拦截 DSH 执行；可切换到其他引擎修改沙箱。',
    previewTitle: '命令预览',
    previewWaiting: '等待配置…',
    connecting: '正在连接 Antigravity…',
    loading: '正在读取配置…',
    saving: '正在保存…',
    saved: '已保存',
    disconnected: 'Antigravity 连接已断开。',
    retry: '重新读取',
    readFailed: (detail) => `读取失败：${detail}`,
    saveFailed: (detail) => `保存失败：${detail}`,
    fallbackError: '请重试。',
    serviceError: '服务未能完成请求。',
    invalidPayload: '服务返回的配置格式不正确。',
    invalidEffort: '服务返回的思考强度与当前引擎不匹配。',
    tipAria: '使用备注',
    tipTitle: '使用备注',
    tipLine1: '即使总开关关闭，也可以随时用 <code>/anysubagent</code> 按当前面板引擎单次执行，或用 <code>/codex-subagent</code>、<code>/claude-subagent</code>、<code>/dsh-subagent</code>、<code>/gemini-subagent</code> 直调指定引擎。',
    tipLine2: '插件已在 <code>rules/AGENTS.md</code> 中内置主动询问规则：遇到跨多文件或较复杂的落地任务时，Antigravity 会先询问是否委派子代理；如需自定义触发门槛，可在自己的 <code>AGENTS.md</code> 中补充规则。',
    langAria: '切换界面语言',
  },
  en: {
    modeTitle: 'Persistent Subagent Mode',
    modeHint: 'Auto-delegate new turns to the selected engine',
    enabled: 'ON',
    disabled: 'OFF',
    loadingBadge: 'Loading',
    engineLegend: 'Subagent Engine',
    modelLabel: 'Model',
    profileLabel: 'Profile',
    loadingPresets: 'Loading presets…',
    customModel: 'Custom model',
    customModelId: 'Custom model ID',
    customProfile: 'Custom profile',
    apply: 'Apply',
    effortLegend: 'Reasoning Effort',
    sandboxLegend: 'Sandbox',
    workspaceWrite: 'Workspace Write',
    readOnly: 'Read-Only',
    dshSandboxNormal: 'DSH permissions are managed by the active profile.',
    dshSandboxReadOnly: 'DSH permissions are managed by its profile. Global sandbox is Read-Only, so DSH runs are blocked; switch engines to change sandbox.',
    previewTitle: 'Command Preview',
    previewWaiting: 'Waiting for settings…',
    connecting: 'Connecting to Antigravity…',
    loading: 'Loading settings…',
    saving: 'Saving…',
    saved: 'Saved',
    disconnected: 'Disconnected from Antigravity.',
    retry: 'Retry',
    readFailed: (detail) => `Load failed: ${detail}`,
    saveFailed: (detail) => `Save failed: ${detail}`,
    fallbackError: 'Please try again.',
    serviceError: 'The server could not complete the request.',
    invalidPayload: 'Invalid configuration returned by server.',
    invalidEffort: 'Reasoning effort does not match the active engine.',
    tipAria: 'Tips',
    tipTitle: 'Tips',
    tipLine1: 'Even when persistent mode is OFF, run <code>/anysubagent</code> to use the active panel engine once, or <code>/codex-subagent</code>, <code>/claude-subagent</code>, <code>/dsh-subagent</code>, <code>/gemini-subagent</code> to target a specific engine.',
    tipLine2: 'Built-in <code>rules/AGENTS.md</code> prompts Antigravity to ask before heavy multi-file implementation work. You can also add custom trigger rules in your own <code>AGENTS.md</code>.',
    langAria: 'Switch language',
  },
};
