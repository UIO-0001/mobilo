// Construit assets/remorque3d.js (three.js réduit à ce qui sert, minifié).
// Une fois : npm ci (dans ce dossier). Puis : node construire.mjs   (ou : npm run construire)
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const ici = p => fileURLToPath(new URL(p, import.meta.url));
const sortie = process.argv[2] || ici('../../assets/remorque3d.js');
const r = await build({
  entryPoints: [ici('remorque3d.js')], bundle: true, minify: true, format: 'iife', target: ['es2019'],
  outfile: sortie, legalComments: 'eof', metafile: true, logLevel: 'warning'
});
const o = Object.values(r.metafile.outputs)[0];
console.log(sortie, Math.round(o.bytes / 1024) + ' Ko');
