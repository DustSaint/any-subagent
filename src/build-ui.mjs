import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const templatePath = new URL('./ui/template.html', import.meta.url);
const outputDir = new URL('../dist/', import.meta.url);
const scriptMarker = '<!-- APP_SCRIPT -->';

const [template, bundle] = await Promise.all([
  readFile(templatePath, 'utf8'),
  build({
    entryPoints: [fileURLToPath(new URL('./ui/app.ts', import.meta.url))],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    minify: true,
    write: false,
    legalComments: 'inline',
    supported: { 'inline-script': true },
  }),
]);

const parts = template.split(scriptMarker);
if (parts.length !== 2) {
  throw new Error(`Expected exactly one ${scriptMarker} in the UI template.`);
}

const script = bundle.outputFiles[0].text;
if (/<\/script(?:[\t\n\f\r />])/i.test(script)) {
  throw new Error('Cannot inline a JavaScript bundle containing a script closing tag.');
}
await mkdir(outputDir, { recursive: true });
await writeFile(new URL('panel.html', outputDir), `${parts[0]}<script>\n${script}</script>${parts[1]}`, 'utf8');
