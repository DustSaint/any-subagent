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
  getCodexDefaults,
  loadState,
  REASONING_EFFORTS,
  resolveDataDir,
  SANDBOX_MODES,
  saveState,
  StateValidationError,
} from './state.mjs';

const panelFile = new URL('../dist/panel.html', import.meta.url);
const panelResource = {
  uri: 'ui://codex-switch/panel.html',
  name: 'CodexSubagent 面板',
  mimeType: 'text/html;profile=mcp-app',
  _meta: { ui: { prefersBorder: false } },
};
const resourceNotFound = -32002;
const emptyInput = { type: 'object', properties: {} };
const appAndModel = { ui: { visibility: ['model', 'app'] } };

const tools = [
  {
    name: 'open_panel',
    description: 'Open the Codex subagent switch side-pane panel to toggle Codex execution, model, and reasoning effort.',
    inputSchema: emptyInput,
    _meta: {
      ui: { resourceUri: panelResource.uri },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'CodexSubagent' },
          { type: 'global', title: 'CodexSubagent' },
        ],
      },
    },
  },
  {
    name: 'get_codex_mode',
    description: 'Get the current Codex subagent switch state (enabled, model, reasoningEffort, sandbox).',
    inputSchema: emptyInput,
    _meta: appAndModel,
  },
  {
    name: 'set_codex_mode',
    description: 'Update the Codex subagent switch state (enabled, model, reasoningEffort, sandbox).',
    inputSchema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
        model: { type: 'string' },
        reasoningEffort: { type: 'string', enum: REASONING_EFFORTS },
        sandbox: { type: 'string', enum: SANDBOX_MODES },
      },
      additionalProperties: false,
    },
    _meta: appAndModel,
  },
];

function stateResult(state, presetModels) {
  const { enabled, model, reasoningEffort, sandbox } = state;
  const status = enabled ? '已开启' : '已关闭';
  const summary = `Codex 子代理${status} · 模型：${model} · 思考强度：${reasoningEffort} · 沙箱：${sandbox}`;
  return {
    content: [{ type: 'text', text: summary }],
    structuredContent: { ...state, presetModels },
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

async function callTool(dataDir, { name, arguments: args = {} }) {
  if (!tools.some((tool) => tool.name === name)) {
    throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${name}`);
  }

  try {
    const { presetModels } = getCodexDefaults();
    const state = name === 'set_codex_mode' ? await saveState(dataDir, args) : await loadState(dataDir);
    return stateResult(state, presetModels);
  } catch (error) {
    let text;
    if (error instanceof StateValidationError) {
      text = error.message;
    } else {
      console.error(`[codex-switch] ${name} failed:`, error);
      text = name === 'set_codex_mode' ? '无法保存 Codex 开关设置。' : '无法读取 Codex 开关设置。';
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
  server.setRequestHandler(CallToolRequestSchema, ({ params }) => callTool(dataDir, params));

  await server.connect(new StdioServerTransport());
}

try {
  await main();
} catch (error) {
  console.error('[codex-switch] Could not start the MCP server:', error);
  process.exitCode = 1;
}
