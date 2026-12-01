import { spawn } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';

import { SUBAGENT_RUN_ENV } from './directive.mjs';
import { buildInvocation, formatCommandPreview, resolveInvocationSettings, StateValidationError } from './engines.mjs';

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
      // npm shims end by forwarding argv to Node. Launch that entry directly so cmd.exe never parses task text.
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
    // The detached child is the process group leader. Kill the CLI and its own tool subprocesses.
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

export async function runSubagent({ engine = 'codex', workdir, task, timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...overrides }) {
  const settings = resolveInvocationSettings(engine, overrides);
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1) {
    throw new StateValidationError('timeoutMs must be a positive number of milliseconds.');
  }
  if (engine === 'dsh' && settings.sandbox === 'read-only') {
    throw new StateValidationError('DSH cannot honor read-only sandbox mode. Use an engine that supports it or select workspace-write to use DSH profile permissions.');
  }

  const duration = Math.min(timeoutMs, MAX_TIMEOUT_MS);
  const invocation = buildInvocation(engine, { ...settings, workdir, task });
  const metadata = { engine, ...settings, commandPreview: formatCommandPreview({ engine, ...settings, workdir }) };
  const failed = (stderr) => ({ ok: false, exitCode: null, ...metadata, stdout: '', stderr });
  if (signal?.aborted) return failed('Subagent run was cancelled.');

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
    const cancel = () => stop('Subagent run was cancelled.');
    const timeout = setTimeout(() => stop(`Subagent run timed out after ${duration} ms.`), duration);

    function finish(exitCode, diagnostic = '') {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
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
    child.once('close', (code, exitSignal) => finish(code, exitSignal ? `Subagent was terminated by ${exitSignal}.` : ''));
    child.stdin.on('error', (error) => {
      // A CLI that exits before consuming stdin can still provide its own actionable error.
      if (error.code !== 'EPIPE' && error.code !== 'ECONNRESET') stop(`Could not send task to ${engine}: ${error.message}`);
    });
    signal?.addEventListener('abort', cancel, { once: true });
    if (signal?.aborted) cancel();
    else child.stdin.end(invocation.stdin ?? undefined);
  });
}
