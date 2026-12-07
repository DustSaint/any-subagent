#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { formatCommandPreview, getEngines } from './engines.mjs';
import { loadState, resolveDataDir, saveState } from './state.mjs';

const snippetPath = fileURLToPath(new URL('../references/agents-md-snippet.md', import.meta.url));

function output(payload) {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      'data-dir': { type: 'string' },
      engine: { type: 'string' },
      model: { type: 'string' },
      effort: { type: 'string' },
      sandbox: { type: 'string' },
      locale: { type: 'string' },
    },
  });

  const action = positionals[0] || 'status';
  const dataDir = resolveDataDir(values['data-dir']);

  if (action === 'models') {
    const engines = getEngines();
    output({ dataDir, engines });
    return;
  }

  if (action === 'rule') {
    process.stdout.write(readFileSync(snippetPath, 'utf8'));
    return;
  }

  let state;
  if (action === 'status' || action === 'get') {
    state = await loadState(dataDir);
  } else if (action === 'on' || action === 'off') {
    const patch = { enabled: action === 'on' };
    if (values.engine) patch.engine = values.engine;
    if (values.model) patch.model = values.model;
    if (values.effort) patch.reasoningEffort = values.effort;
    if (values.sandbox) patch.sandbox = values.sandbox;
    if (values.locale) patch.locale = values.locale;
    state = await saveState(dataDir, patch);
  } else if (action === 'set') {
    const patch = {};
    if (values.engine) patch.engine = values.engine;
    if (values.model) patch.model = values.model;
    if (values.effort) patch.reasoningEffort = values.effort;
    if (values.sandbox) patch.sandbox = values.sandbox;
    if (values.locale) patch.locale = values.locale;
    state = await saveState(dataDir, patch);
  } else {
    throw new Error(`Unknown action "${action}". Use: status | on | off | set | models | rule`);
  }

  const engines = getEngines();
  output({
    dataDir,
    ...state,
    presetModels: engines[state.engine].presetModels,
    availableEfforts: engines[state.engine].efforts,
    commandPreview: formatCommandPreview(state),
  });
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
