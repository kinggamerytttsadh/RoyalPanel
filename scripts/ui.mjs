import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync } from 'node:fs';
const outdir = 'frontend/public/royal';
const fa = 'node_modules/@fortawesome/fontawesome-free/';
mkdirSync(outdir + '/fa/css', { recursive: true });
for (const f of ['css/all.min.css', 'css/v4-shims.min.css', 'webfonts', 'LICENSE.txt'])
    cpSync(fa + f, outdir + '/fa/' + f, { recursive: true });
for (const [from, to] of [
    ['@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2', 'outfit.woff2'],
    ['@fontsource-variable/outfit/LICENSE', 'outfit-license.txt'],
    ['lucide-react/LICENSE', 'lucide-license.txt'],
    ['react/LICENSE', 'react-license.txt'],
    ['react-dom/LICENSE', 'react-dom-license.txt'],
])
    copyFileSync('node_modules/' + from, outdir + '/' + to);
await build({
    entryPoints: ['frontend/royal/app.jsx'],
    bundle: true,
    minify: true,
    legalComments: 'eof',
    outdir,
    external: ['/royal/*'],
    jsx: 'automatic',
    target: 'es2020',
});
