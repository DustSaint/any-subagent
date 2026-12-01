import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  ENGINE_IDS,
  formatCommandPreview,
  getEngines,
  SANDBOX_MODES,
  StateValidationError,
} from './engines.mjs';
import { formatModeSummary, SUBAGENT_RUN_ENV } from './directive.mjs';
import { runSubagent } from './runner.mjs';
import {
  LOCALES,
  loadState,
  resolveDataDir,
  resolveLocale,
  saveState,
  validateStatePatch,
} from './state.mjs';

const panelFile = new URL('../dist/panel.html', import.meta.url);
const panelResource = {
  uri: 'ui://codex-switch/panel.html',
  name: 'AnySubagent Panel',
  mimeType: 'text/html;profile=mcp-app',
  _meta: { ui: { prefersBorder: false } },
};
const resourceNotFound = -32002;
const emptyInput = { type: 'object', properties: {} };
const appAndModel = { ui: { visibility: ['model', 'app'] } };
const engineOptions = {
  engine: { type: 'string', enum: ENGINE_IDS },
  model: { type: 'string' },
  reasoningEffort: { type: 'string', enum: ['low', 'medium', 'high', 'xhigh', 'ultra', 'max'] },
  sandbox: { type: 'string', enum: SANDBOX_MODES },
};
const getModeTool = {
  description: 'Get the active subagent mode, the saved settings for each engine, and engine capabilities.',
  inputSchema: emptyInput,
  _meta: appAndModel,
};
const setModeTool = {
  description: 'Update subagent mode. Engine changes restore that engine’s saved settings. Model and effort apply to the selected engine.',
  inputSchema: {
    type: 'object',
    properties: { enabled: { type: 'boolean' }, locale: { type: 'string', enum: LOCALES }, ...engineOptions },
    additionalProperties: false,
  },
  _meta: appAndModel,
};

const tools = [
  {
    name: 'open_panel',
    description: 'Open the AnySubagent side pane to toggle delegation and configure the active engine.',
    inputSchema: emptyInput,
    _meta: {
      ui: { resourceUri: panelResource.uri },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'AnySubagent' },
          { type: 'global', title: 'AnySubagent' },
        ],
      },
    },
  },
  { name: 'get_codex_mode', ...getModeTool, description: 'Legacy name for get_subagent_mode.' },
  { name: 'set_codex_mode', ...setModeTool, description: 'Legacy name for set_subagent_mode.' },
  { name: 'get_subagent_mode', ...getModeTool },
  { name: 'set_subagent_mode', ...setModeTool },
  {
    name: 'run_subagent',
    description: 'Run one concrete task using the selected or specified local engine. The workdir must be an absolute directory. Saved settings and the persistent switch are unaffected.',
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', minLength: 1 },
        workdir: { type: 'string', minLength: 1 },
        ...engineOptions,
        timeoutSec: { type: 'number', minimum: 1, maximum: 1800 },
      },
      required: ['task', 'workdir'],
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model'] } },
  },
];

const toolCopy = {
  'zh-CN': {
    completed: (engine) => `${engine} 子代理执行完成`,
    failed: (engine, exitCode) => `${engine} 子代理执行失败 · 退出码：${exitCode ?? '无'}`,
    runError: '无法执行子代理任务。',
    saveError: '无法保存子代理设置。',
    readError: '无法读取子代理设置。',
  },
  en: {
    completed: (engine) => `${engine} subagent run completed`,
    failed: (engine, exitCode) => `${engine} subagent run failed · Exit code: ${exitCode ?? 'unavailable'}`,
    runError: 'Could not run the subagent task.',
    saveError: 'Could not save subagent settings.',
    readError: 'Could not read subagent settings.',
  },
};

function stateResult(state) {
  const engines = getEngines();
  return {
    content: [{ type: 'text', text: formatModeSummary(state) }],
    structuredContent: {
      ...state,
      presetModels: engines[state.engine].presetModels,
      engines,
      commandPreview: formatCommandPreview(state),
    },
  };
}

async function runTool(dataDir, args, signal) {
  if (process.env[SUBAGENT_RUN_ENV] === '1') {
    throw new StateValidationError('A delegated subagent cannot call run_subagent again.');
  }
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new StateValidationError('run_subagent arguments must be an object.');
  }
  const { task, workdir, timeoutSec, ...overrides } = args;
  for (const key of ['enabled', 'locale']) {
    if (Object.hasOwn(overrides, key)) {
      throw new StateValidationError(`run_subagent does not accept ${key}.`);
    }
  }
  if (timeoutSec !== undefined && (!Number.isFinite(timeoutSec) || timeoutSec < 1 || timeoutSec > 1800)) {
    throw new StateValidationError('timeoutSec must be a number between 1 and 1800.');
  }

  const state = await loadState(dataDir);
  const settings = validateStatePatch(overrides, state.engine);
  const engine = settings.engine ?? state.engine;
  const result = await runSubagent({
    ...state.engineConfigs[engine],
    sandbox: state.sandbox,
    ...settings,
    engine,
    task,
    workdir,
    timeoutMs: timeoutSec === undefined ? undefined : timeoutSec * 1000,
    signal,
  });
  const copy = toolCopy[resolveLocale(state.locale)];
  const label = getEngines()[engine].label;
  const output = [result.ok ? copy.completed(label) : copy.failed(label, result.exitCode)];
  if (result.stdout) output.push(result.stdout);
  if (result.stderr) output.push(`stderr:\n${result.stderr}`);
  return {
    ...(result.ok ? {} : { isError: true }),
    content: [{ type: 'text', text: output.join('\n\n') }],
    structuredContent: result,
  };
}

async function readPanel(uri) {
  if (uri !== panelResource.uri) {
    throw new McpError(resourceNotFound, 'Resource not found', { uri });
  }

  try {
    const text = await readFile(panelFile, 'utf8');
    // Hosts use the content item's UI metadata when mounting the panel.
    const { mimeType, _meta } = panelResource;
    return { contents: [{ uri, mimeType, text, _meta }] };
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new McpError(resourceNotFound, 'Panel bundle is missing. Run npm run build in the plugin directory.', { uri });
    }
    console.error('[codex-switch] Could not read the panel bundle:', error);
    throw new McpError(ErrorCode.InternalError, 'Could not read the panel bundle.', { uri });
  }
}

async function callTool(dataDir, { name, arguments: args = {} }, signal) {
  if (!tools.some((tool) => tool.name === name)) {
    throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`);
  }

  const savesState = name === 'set_codex_mode' || name === 'set_subagent_mode';
  const runsTask = name === 'run_subagent';
  try {
    if (runsTask) return await runTool(dataDir, args, signal);
    const state = savesState ? await saveState(dataDir, args) : await loadState(dataDir);
    return stateResult(state);
  } catch (error) {
    let text;
    if (error instanceof StateValidationError) {
      text = error.message;
    } else {
      console.error(`[codex-switch] ${name} failed:`, error);
      // If the state could not be read, use the system language to report the original failure.
      const state = savesState || runsTask ? await loadState(dataDir).catch(() => undefined) : undefined;
      const copy = toolCopy[resolveLocale(state?.locale)];
      text = runsTask ? copy.runError : savesState ? copy.saveError : copy.readError;
    }
    return { isError: true, content: [{ type: 'text', text }] };
  }
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: { 'data-dir': { type: 'string' } },
  });
  const dataDir = resolveDataDir(values['data-dir']);
  const server = new Server({ name: 'codex-switch', version: '0.1.0' }, {
    capabilities: { tools: {}, resources: {} },
  });

  server.onerror = (error) => console.error('[codex-switch] MCP transport error:', error);
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));
  server.setRequestHandler(ListResourcesRequestSchema, () => ({ resources: [panelResource] }));
  server.setRequestHandler(ListResourceTemplatesRequestSchema, () => ({ resourceTemplates: [] }));
  server.setRequestHandler(ReadResourceRequestSchema, ({ params }) => readPanel(params.uri));
  server.setRequestHandler(CallToolRequestSchema, ({ params }, { signal }) => callTool(dataDir, params, signal));

  await server.connect(new StdioServerTransport());
}

try {
  await main();
} catch (error) {
  console.error('[codex-switch] Could not start the MCP server:', error);
  process.exitCode = 1;
}
