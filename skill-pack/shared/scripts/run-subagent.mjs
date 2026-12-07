#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { parseArgs } from 'node:util';

import { buildInvocation, formatCommandPreview, resolveInvocationSettings, StateValidationError } from './engines.mjs';
import { loadState, resolveDataDir } from './state.mjs';

const SUBAGENT_RUN_ENV = 'CODEX_SUBAGENT_IN_RUN';
const DEFAULT_TIMEOUT_MS = 10 * 60_000;
const MAX_TIMEOUT_MS = 30 * 60_000;
const OUTPUT_LIMIT = 200 * 1024;

function isFile(path) {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

function npmScriptFor(shim, extension) {
  const contents = readFileSync(shim, 'utf8');
  const pattern = extension === '.cmd'
    ? /"%_prog%"\s+"%dp0%[\\/]([^"\r\n]+\.[cm]?js)"\s+%\*\s*$/i
    : /&\s+"node\$exe"\s+"\$basedir[\\/]([^"\r\n]+\.[cm]?js)"\s+\$args\s*$/im;
  const match = contents.match(pattern);
  return match && resolve(dirname(shim), match[1]);
}

function resolveLaunch(command, args) {
  if (process.platform !== 'win32') return { command, args };
  for (const entry of (process.env.PATH ?? '').split(delimiter)) {
    const directory = entry.trim().replace(/^"(.*)"$/, '$1');
    if (!directory) continue;
    const executable = resolve(directory, `${command}.exe`);
    if (isFile(executable)) return { command: executable, args };

    let unsupported;
    for (const extension of ['.cmd', '.ps1']) {
      const shim = resolve(directory, `${command}${extension}`);
      if (!isFile(shim)) continue;
      const script = npmScriptFor(shim, extension);
      if (script && isFile(script)) {
        const localNode = resolve(directory, 'node.exe');
        return { command: isFile(localNode) ? localNode : process.execPath, args: [script, ...args] };
      }
      unsupported = shim;
    }
    if (unsupported) {
      throw new Error(`Cannot launch ${unsupported} without a shell. Put the native executable or a standard npm CLI shim on PATH.`);
    }
  }
  throw new Error(`${command} was not found on PATH.`);
}

function decodeOutput(buffer, maxBytes) {
  const text = new StringDecoder('utf8').write(buffer);
  if (Buffer.byteLength(text) <= maxBytes) return text;
  return new StringDecoder('utf8').write(Buffer.from(text).subarray(0, maxBytes));
}

function captureOutput(child) {
  const buffers = { stdout: Buffer.alloc(OUTPUT_LIMIT), stderr: Buffer.alloc(OUTPUT_LIMIT) };
  const lengths = { stdout: 0, stderr: 0 };
  let remaining = OUTPUT_LIMIT;

  for (const name of ['stdout', 'stderr']) {
    child[name].on('data', (chunk) => {
      const length = Math.min(chunk.length, remaining);
      if (length === 0) return;
      chunk.copy(buffers[name], lengths[name], 0, length);
      lengths[name] += length;
      remaining -= length;
    });
  }

  return (diagnostic) => {
    const suffix = diagnostic ? `${lengths.stderr ? '\n' : ''}${diagnostic}` : '';
    const stderr = decodeOutput(buffers.stderr.subarray(0, lengths.stderr), OUTPUT_LIMIT - Buffer.byteLength(suffix)) + suffix;
    const stdout = decodeOutput(buffers.stdout.subarray(0, lengths.stdout), OUTPUT_LIMIT - Buffer.byteLength(stderr));
    return { stdout, stderr };
  };
}

function terminateProcessTree(child) {
  if (child.pid === undefined) return;
  if (process.platform !== 'win32') {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch (error) {
      if (error.code !== 'ESRCH') child.kill('SIGKILL');
    }
    return;
  }
  const fallback = () => child.kill();
  const taskkill = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
  try {
    const killer = spawn(taskkill, ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, shell: false });
    killer.once('error', fallback);
    killer.once('close', (code) => { if (code !== null && code !== 0) fallback(); });
  } catch {
    fallback();
  }
}

export async function runSubagent({ engine = 'codex', workdir, task, timeoutMs = DEFAULT_TIMEOUT_MS, ...overrides }) {
  if (process.env[SUBAGENT_RUN_ENV] === '1') {
    throw new StateValidationError('A delegated subagent cannot invoke run-subagent recursively.');
  }
  const settings = resolveInvocationSettings(engine, overrides);
  if (engine === 'dsh' && settings.sandbox === 'read-only') {
    throw new StateValidationError('DSH cannot honor read-only sandbox mode. Choose another engine or set sandbox to workspace-write.');
  }

  const duration = Math.min(Math.max(1000, timeoutMs), MAX_TIMEOUT_MS);
  const invocation = buildInvocation(engine, { ...settings, workdir, task });
  const metadata = { engine, ...settings, commandPreview: formatCommandPreview({ engine, ...settings, workdir }) };
  const failed = (stderr) => ({ ok: false, exitCode: null, ...metadata, stdout: '', stderr });

  let child;
  try {
    const launch = resolveLaunch(invocation.command, invocation.args);
    child = spawn(launch.command, launch.args, {
      cwd: invocation.cwd,
      env: { ...process.env, [SUBAGENT_RUN_ENV]: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
      windowsHide: true,
      detached: process.platform !== 'win32',
    });
  } catch (error) {
    return failed(`Could not start ${engine}: ${error.message}`);
  }

  return new Promise((resolveResult) => {
    const output = captureOutput(child);
    let finished = false;
    const timeout = setTimeout(() => stop(`Subagent run timed out after ${duration} ms.`), duration);

    function finish(exitCode, diagnostic = '') {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      resolveResult({ ok: exitCode === 0 && !diagnostic, exitCode, ...metadata, ...output(diagnostic) });
    }

    function stop(diagnostic) {
      if (finished) return;
      finish(null, diagnostic);
      terminateProcessTree(child);
      child.stdin.destroy();
      child.stdout.destroy();
      child.stderr.destroy();
    }

    child.once('error', (error) => finish(null, `Could not start ${engine}: ${error.message}`));
    child.once('close', (code, exitSignal) => finish(code, exitSignal ? `Subagent terminated by ${exitSignal}.` : ''));
    child.stdin.on('error', (error) => {
      if (error.code !== 'EPIPE' && error.code !== 'ECONNRESET') stop(`Could not send task to ${engine}: ${error.message}`);
    });
    child.stdin.end(invocation.stdin ?? undefined);
  });
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      'data-dir': { type: 'string' },
      engine: { type: 'string' },
      model: { type: 'string' },
      effort: { type: 'string' },
      sandbox: { type: 'string' },
      workdir: { type: 'string' },
      task: { type: 'string' },
      'timeout-sec': { type: 'string' },
      'dry-run': { type: 'boolean' },
    },
  });

  const dataDir = resolveDataDir(values['data-dir']);
  const state = await loadState(dataDir);
  const engine = values.engine || state.engine;
  const savedForEngine = state.engineConfigs[engine] || {};
  const model = values.model ?? savedForEngine.model;
  const reasoningEffort = values.effort !== undefined ? values.effort : savedForEngine.reasoningEffort;
  const sandbox = values.sandbox || state.sandbox;
  const workdir = resolve(values.workdir || process.cwd());
  const task = values.task ?? (process.stdin.isTTY ? '' : readFileSync(0, 'utf8'));

  if (!task || !task.trim()) {
    throw new Error('Provide a non-empty task via --task or stdin.');
  }

  if (values['dry-run']) {
    const settings = resolveInvocationSettings(engine, { model, reasoningEffort, sandbox });
    const invocation = buildInvocation(engine, { ...settings, workdir, task });
    process.stdout.write(`${JSON.stringify({ dryRun: true, engine, ...settings, workdir, command: invocation.command, args: invocation.args, commandPreview: formatCommandPreview({ engine, ...settings, workdir }) }, null, 2)}\n`);
    return;
  }

  const timeoutMs = values['timeout-sec'] ? Number(values['timeout-sec']) * 1000 : DEFAULT_TIMEOUT_MS;
  const result = await runSubagent({ engine, model, reasoningEffort, sandbox, workdir, task, timeoutMs });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
