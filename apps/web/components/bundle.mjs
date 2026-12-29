import {build} from 'esbuild';
import {readFile, writeFile, appendFile, copyFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const vendor = path.join(root, '../vendor');
const result = await build({
  absWorkingDir: root, entryPoints: ['chat.js'], bundle: true,
  format: 'iife', target: 'es2020', minify: true, legalComments: 'eof',
  metafile: true, outfile: path.join(vendor, 'chat-ui.js'),
  define: {'process.env.NODE_ENV': '"production"'},
  alias: {
    '@vaadin/vaadin-usage-statistics/vaadin-usage-statistics.js':
      '@vaadin/vaadin-usage-statistics/vaadin-usage-statistics-optout.js'
  }
});
await copyFile(path.join(root, 'node_modules/@picocss/pico/css/pico.conditional.jade.min.css'), path.join(vendor, 'pico.css'));
const sessionPath = path.join(root, '../../odoo/addons/waveacross_workspace/static/lib/pi-session.js');
const session = await build({
  absWorkingDir: root, entryPoints: ['pi-session.js'], bundle: true,
  format:'esm', target:'es2022', minify:true, legalComments:'eof', metafile:true,
  // Escape multiline strings without changing whitespace inside provider prompts.
  supported:{'template-literal':false}, outfile: sessionPath,
});
const timestamps = path.join(vendor, 'caption-time.js');
const captions = await build({
  absWorkingDir: root, bundle: true, format: 'iife', target: 'es2020', minify: true,
  stdin: {contents: "import {parseVTTTimestamp} from 'media-captions';window.parseVTTTimestamp=parseVTTTimestamp;", resolveDir: root},
  metafile: true, outfile: timestamps,
});
for (const [output, bundle] of [[path.join(vendor,'chat-ui.js'),result],[sessionPath,session],[timestamps,captions]]) {
  const packages = new Set(bundle === result ? ['@picocss/pico'] : []);
  for (const input of Object.keys(bundle.metafile.inputs)) {
    const match = input.match(/^node_modules\/(?:.*\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
    if (match) packages.add(match[1]);
  }
  const notices = new Map();
  function notice(name, text) {
    const key = text.replaceAll('\r\n', '\n').trim();
    if (!notices.has(key)) notices.set(key, []);
    notices.get(key).push(name);
  }
  if (bundle === result) notice('Pi Web UI 0.75.3', await readFile(path.join(root, 'pi/LICENSE'), 'utf8'));
  if (bundle === result) notice('Pi Web 0.26.0 composer-textarea and markdown-list-continuation', await readFile(path.join(root, 'pi-web/LICENSE'), 'utf8'));
  for (const name of [...packages].sort()) {
    const dir = path.join(root, 'node_modules', name);
    const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'));
    const licenseFiles = (await readdir(dir)).filter(file => /^(?:licen[sc]e|copying|notice)(?:[.-].*)?$/i.test(file)).sort();
    if (name.startsWith('@earendil-works/pi-') && manifest.version === '1.12.0') {
      notice(name + ' ' + manifest.version, await readFile(path.join(root,'pi/LICENSE-1.12.0'),'utf8'));
      continue;
    }
    if (!licenseFiles.length) throw Error('Missing license for ' + name);
    const licenses = await Promise.all(licenseFiles.map(file => readFile(path.join(dir, file), 'utf8')));
    notice(name + ' ' + manifest.version, licenses.join('\n'));
  }
  const attribution = [...notices].map(([license, names]) => names.join('\n') + '\n\n' + license).join('\n\n');
  if (bundle === result) await writeFile(path.join(vendor, 'component-notices.txt'), attribution + '\n');
  // Each exported HTML file can be distributed by itself.
  await appendFile(output, '\n/* Third-party notices\n' + attribution.replaceAll('*/', '* /') + '\n*/\n');
}
