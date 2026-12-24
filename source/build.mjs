/**
 * Builds the site next to this folder: ../index.html and ../assets/. Run `npm install` once, then `npm run build`.
 * The result is plain files that also work when index.html is opened by a double click: one classic script and one
 * stylesheet with the typeface inside it.
 */
import { build, transform } from 'esbuild';
import { PurgeCSS } from 'purgecss';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const TARGET = ['chrome111', 'firefox121', 'safari16.4'];
await mkdir(here('../assets'), { recursive: true });
const page = await readFile(here('index.html'), 'utf8');

const script = await build({ entryPoints: [here('src/app/main.js')], bundle: true, format: 'iife', target: TARGET, minify: true, charset: 'utf8', supported: { 'template-literal': false }, legalComments: 'none', write: false, banner: { js: '/* Unrenew. Readable source: source/src. Third-party notices: licenses.txt */' } });
const code = script.outputFiles[0].text;

const FONTS = [
  ['latin-ext.woff2', 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C0'],
  ['latin.woff2', 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'],
];
const faces = await Promise.all(FONTS.map(async ([file, range]) => `@font-face{font-family:"Host Grotesk";font-style:normal;font-weight:300 800;font-display:swap;src:url(data:font/woff2;base64,${(await readFile(here(`src/fonts/${file}`))).toString('base64')}) format("woff2");unicode-range:${range}}`));
const SHEETS = ['kit/system.css', 'kit/motion.css', 'kit/layout.css', 'kit/word-highlight.css', 'styles/tokens.css', 'styles/page.css'];
const sheets = await Promise.all(SHEETS.map((file) => readFile(here(`src/${file}`), 'utf8')));
const scripts = await Promise.all(['src/app', 'src/kit'].map(async (folder) => Promise.all((await readdir(here(folder))).filter((f) => f.endsWith('.js')).map((f) => readFile(here(`${folder}/${f}`), 'utf8')))));
const [{ css }] = await new PurgeCSS().purge({
  content: [{ raw: page, extension: 'html' }, ...scripts.flat().map((raw) => ({ raw, extension: 'js' }))], css: [{ raw: sheets.join('\n') }], keyframes: true,
  safelist: { standard: [/^is-/, /^has-/, /^m-/, /^mo-/, 'html', 'body'], greedy: [/data-enter/, /data-motion/] },
});
const style = (await transform(`${faces.join('\n')}\n${css}`, { loader: 'css', minify: true, target: TARGET, charset: 'utf8' })).code;

await writeFile(here('../index.html'), page);
await writeFile(here('../assets/unrenew.js'), code);
await writeFile(here('../assets/unrenew.css'), `/* Host Grotesk (SIL Open Font License 1.1) and parts of taste-skill (MIT): see licenses.txt */\n${style}`);
// the notices travel with the built files, where the code and the typeface are
const NOTICES = [['Host Grotesk, the typeface', 'src/fonts/OFL.txt'], ['taste-skill by Leonxlnx, parts of the styles and motion (https://github.com/Leonxlnx/taste-skill)', 'src/kit/LICENSE']];
const notices = await Promise.all(NOTICES.map(async ([title, file]) => `${title}\n${'='.repeat(title.length)}\n\n${(await readFile(here(file), 'utf8')).trim()}\n`));
await writeFile(here('../assets/licenses.txt'), notices.join('\n\n'));
for (const file of await readdir(here('src/images'))) await copyFile(here(`src/images/${file}`), here(`../assets/${file}`));
const size = (text) => `${(Buffer.byteLength(text) / 1024).toFixed(0)} KB (${(gzipSync(text).length / 1024).toFixed(0)} KB compressed)`;
console.log(`index.html ${size(page)}\nunrenew.js ${size(code)}\nunrenew.css ${size(style)}`);
