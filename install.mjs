import { lstat, mkdir, readFile, realpath, symlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = dirname(fileURLToPath(import.meta.url));
const userHome = homedir();
const windows = process.platform === 'win32';
const targets = ['antigravity', 'claude', 'codex', 'dsh'];
const skills = ['anysubagent', 'codex-subagent', 'claude-subagent', 'dsh-subagent', 'gemini-subagent'];
const serverFile = join(root, 'src', 'server.mjs');
const usage = `AnySubagent · https://github.com/DustSaint/any-subagent\nUsage: node install.mjs --target ${targets.join('|')}|all [--dry-run] [--data-dir <path>]`;

function absolutePath(value) {
  if (value === '~') return userHome;
  return /^[~][/\\]/.test(value) ? resolve(userHome, value.slice(2)) : resolve(value);
}

function shellPath(value) {
  return windows
    ? `'${value.replace(/['‘’]/g, (quote) => quote.repeat(2))}'`
    : `'${value.replaceAll("'", "'\"'\"'")}'`;
}

function hookCommand(scriptFile, dataDir) {
  const command = `node ${shellPath(scriptFile)} --data-dir ${shellPath(dataDir)}`;
  if (!windows) return command;

  // Codex may launch hooks through PowerShell or cmd.exe on Windows.
  if (/[%!`$"“”\r\n]/.test(scriptFile + dataDir)) {
    const encoded = Buffer.from(`${command}; exit $LASTEXITCODE`, 'utf16le').toString('base64');
    return `powershell.exe -NoProfile -EncodedCommand ${encoded}`;
  }
  return `node "${scriptFile.replaceAll('\\', '/')}" --data-dir "${dataDir.replaceAll('\\', '/')}"`;
}

async function linkDirectory(source, destination, dryRun) {
  if (dryRun) {
    console.log(`  [dry-run] register if absent: ${destination} -> ${source}`);
    return;
  }

  try {
    const existing = await realpath(destination);
    const linked = relative(await realpath(source), existing) === '';
    console.log(`  ${linked ? 'Already registered' : 'Existing directory preserved'}: ${destination}`);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await mkdir(dirname(destination), { recursive: true });
    try {
      await symlink(source, destination, windows ? 'junction' : 'dir');
      console.log(`  Registered ${destination} -> ${source}`);
    } catch (linkError) {
      if (linkError.code !== 'EEXIST') throw linkError;
      console.log(`  Existing path preserved: ${destination}`);
    }
  }
}

async function writeNewFile(file, content, dryRun) {
  if (dryRun) {
    console.log(`  [dry-run] create if absent: ${file}`);
    return false;
  }

  await mkdir(dirname(file), { recursive: true });
  try {
    await writeFile(file, content, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    console.log(`  Created ${file}`);
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const matches = (await lstat(file)).isFile() && await readFile(file, 'utf8') === content;
    console.log(`  ${matches ? 'Already configured' : 'Existing file preserved'}: ${file}`);
    return matches;
  }
}

async function registerSkills(homeDir, dryRun, registered) {
  if (registered.has(homeDir)) return;
  registered.add(homeDir);
  for (const skill of skills) {
    await linkDirectory(join(root, 'skills', skill), join(homeDir, 'skills', skill), dryRun);
  }
}

const installers = {
  async antigravity({ dryRun }) {
    await linkDirectory(root, join(userHome, '.gemini', 'config', 'plugins', 'codex-switch'), dryRun);
    console.log('  Start Antigravity with the shared environment above to use the same state in the panel and hook.');
  },

  async claude({ dryRun, registered }) {
    const claudeHome = absolutePath(process.env.CLAUDE_CONFIG_DIR || '~/.claude');
    await registerSkills(claudeHome, dryRun, registered);
    console.log(`  claude --plugin-dir ${shellPath(join(root, 'adapters', 'claude-code'))}`);
  },

  async codex({ dryRun, dataDir, registered }) {
    const codexHome = absolutePath(process.env.CODEX_HOME || '~/.codex');
    await registerSkills(join(userHome, '.agents'), dryRun, registered);
    const configFile = join(codexHome, 'config.toml');
    const mcpConfig = `[mcp_servers.codex-subagent]\ncommand = "node"\nargs = ${JSON.stringify([serverFile, '--data-dir', dataDir])}\n`;
    const hookFile = join(codexHome, 'hooks.json');
    const scriptFile = join(root, 'adapters', 'codex', 'user-prompt-submit.mjs');
    const hook = { type: 'command', command: hookCommand(scriptFile, dataDir), timeout: 5 };
    const hooks = { hooks: { UserPromptSubmit: [{ hooks: [hook] }] } };
    const hookConfig = `${JSON.stringify(hooks, null, 2)}\n`;

    const configured = await writeNewFile(configFile, mcpConfig, dryRun);
    if (!configured) console.log(`  Add or update only this table in ${configFile}:\n${mcpConfig}`);

    // Avoid activating a hook against a user config whose MCP registration is unknown.
    const hookConfigured = (configured || dryRun) && await writeNewFile(hookFile, hookConfig, dryRun);
    if (!hookConfigured) console.log(`  Merge the UserPromptSubmit group into ${hookFile}:\n${hookConfig}`);
    console.log(`  Hook source: ${scriptFile}`);
    console.log('  Restart Codex, check /mcp and review the hook in /hooks.');
  },

  async dsh({ dryRun, dataDir, registered }) {
    const dshAgentsHome = absolutePath(process.env.DSH_AGENTS_HOME || '~/.agents');
    await registerSkills(dshAgentsHome, dryRun, registered);
    const overlayFile = join(dataDir, 'adapters', 'dsh-patch.yml');
    const template = await readFile(join(root, 'adapters', 'dsh', 'dsh-patch.yml'), 'utf8');
    const values = { SERVER: serverFile, DATA_DIR: dataDir };
    const overlay = template.replace(/"__CODEX_SUBAGENT_(SERVER|DATA_DIR)__"/g, (_, key) => JSON.stringify(values[key]));
    const configured = await writeNewFile(overlayFile, overlay, dryRun);
    if (!configured) console.log(`  Overlay to save as ${overlayFile} or another file:\n${overlay}`);
    console.log(`  dsh --profile web --patch ${shellPath(overlayFile)}`);
  },
};

try {
  const { values } = parseArgs({ options: {
    target: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    'data-dir': { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log(usage);
  } else {
    const selectedTargets = values.target === 'all' ? targets : [values.target];
    if (!selectedTargets.every((target) => targets.includes(target))) throw new Error(usage);
    if (values['data-dir'] === '') throw new Error('--data-dir requires a non-empty path.');
    const dataDir = absolutePath(values['data-dir'] || process.env.CODEX_SUBAGENT_DATA_DIR || '~/.config/codex-subagent');
    const dryRun = values['dry-run'];
    const registered = new Set();
    console.log(`AnySubagent${dryRun ? ' (dry run)' : ''}`);
    console.log(`Shared data directory: ${dataDir}`);
    console.log(`One-shot skills: ${skills.map((skill) => `/${skill}`).join(', ')}`);
    if (selectedTargets.some((target) => target === 'claude' || target === 'antigravity')) {
      const assignment = `CODEX_SUBAGENT_DATA_DIR=${shellPath(dataDir)}`;
      console.log(windows ? `$env:${assignment}` : `export ${assignment}`);
    }
    for (const target of selectedTargets) {
      console.log(`\n[${target}]`);
      await installers[target]({ dryRun, dataDir, registered });
    }
  }
} catch (error) {
  console.error(`AnySubagent: ${error.message}`);
  process.exitCode = 1;
}
