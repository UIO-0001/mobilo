// Fabrique les images du carton du clavardage : img/carton-clavardage.webp, une bande de 15 poses de 240 px côte à côte.
// Une fois : (cd ../remorque3d && npm ci) ; Playwright avec Chromium ; Python 3 avec Pillow (pip install pillow).
// Puis : node rendre.mjs            → img/carton-clavardage.webp
//        node rendre.mjs --essai    → /tmp/carton-essai.png (planche des poses, pour régler)
import { build } from '../remorque3d/node_modules/esbuild/lib/main.js';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const ici = p => fileURLToPath(new URL(p, import.meta.url));
const essai = process.argv.includes('--essai');

// ---------- les poses ----------
// repos : un carton fermé, bien net. coucou : l'arrière et les côtés s'ouvrent, deux yeux regardent par-dessus le rabat
// avant (resté fermé, avec le ruban). ouvert (le clavardage est ouvert) : le rabat avant se rabat aussi, les yeux montent.
const REPOS = { avant: 0, arriere: 0, cotes: 0, yeuxY: -0.62, yeuxZ: -0.28, regardX: 0, regardY: 0, cligne: 0 };
const COUCOU = { avant: 0.05, arriere: 1.28, cotes: 1.95, yeuxY: 0.16, yeuxZ: -0.28, regardX: 0.05, regardY: 0.02, cligne: 0 };
const OUVERT = { avant: 3.62, arriere: 2.2, cotes: 2.05, yeuxY: 0.4, yeuxZ: 0.05, regardX: -0.5, regardY: 0.6, cligne: 0 };
const doux = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
// chaque partie a son moment : (début, fin) dans la transition, de 0 à 1
const melange = (a, b, k, moments = {}) => Object.fromEntries(Object.keys(a).map(c => {
  const [d, f] = moments[c] || [0, 1];
  return [c, a[c] + (b[c] - a[c]) * doux((k - d) / (f - d))];
}));
// coucou : le rabat arrière se lève d'abord, puis les petits rabats, puis les yeux montent
const M_COUCOU = { arriere: [0, 0.6], cotes: [0.3, 1], yeuxY: [0.35, 1], regardX: [0.6, 1], regardY: [0.6, 1] };
// ouvert : le rabat avant passe par-dessus d'abord, puis les yeux montent vers l'avant
const M_OUVRE = { avant: [0, 0.75], yeuxY: [0.3, 1], yeuxZ: [0.3, 1], regardX: [0.5, 1], regardY: [0.5, 1] };
// l'ordre de la bande : mobilo.js (module « Le carton du clavardage », AXE) compte sur ce même ordre
export const IMAGES = [
  ['repos', REPOS],
  ...[1, 2, 3, 4].map(i => ['coucou-' + i, melange(REPOS, COUCOU, i / 5, M_COUCOU)]),
  ['coucou', COUCOU],
  ['coucou-bulle', { ...COUCOU, regardX: -0.55, regardY: 0.55 }],
  ['coucou-cligne', { ...COUCOU, cligne: 1 }],
  ...[1, 2, 3, 4, 5].map(i => ['ouvre-' + i, melange(COUCOU, OUVERT, i / 6, M_OUVRE)]),
  ['ouvert', OUVERT],
  ['ouvert-cligne', { ...OUVERT, cligne: 1 }]
];

const TAILLE = 960;            // rendu à 4 fois la taille finale (240), réduit ensuite : arêtes nettes, sans escaliers
const PPP = 172;               // pixels par pied dans le rendu
const LACET = -0.36;           // le carton tourné un peu : on voit la face au ruban et le côté au logo
const CX = 0.5, CY = 0.86;     // le centre du carton au sol, dans l'image

const code = (await build({ entryPoints: [ici('carton.js')], bundle: true, format: 'iife', globalName: 'Carton', write: false, logLevel: 'warning', target: ['es2019'], nodePaths: [ici('../remorque3d/node_modules')] })).outputFiles[0].text;
const page = readFileSync(ici('../../index.html'), 'utf8');
const logo = page.match(/<svg class="logo"[\s\S]*?<\/svg>/)[0];
const police = readFileSync(ici('../../assets/fonts/geist-latin.woff2')).toString('base64');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>@font-face{font-family:Geist;src:url(data:font/woff2;base64,${police}) format('woff2');font-weight:100 900}body{margin:0;background:transparent}svg.logo{position:absolute;width:10px;height:6px;left:-99px}</style></head><body><canvas id="c" width="${TAILLE}" height="${TAILLE}"></canvas>${logo}</body></html>`;

const { chromium } = require(require.resolve('playwright', { paths: [process.cwd(), '/usr/lib/node_modules', '/usr/local/lib/node_modules'] }));
const navigateur = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const p = await navigateur.newPage({ viewport: { width: TAILLE, height: TAILLE }, deviceScaleFactor: 1 });
const erreurs = [];
p.on('pageerror', e => erreurs.push(e.message));
p.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
await p.setContent(html);
await p.addScriptTag({ content: code });
const images = await p.evaluate(async ({ IMAGES, TAILLE, PPP, LACET, CX, CY }) => {
  await document.fonts.ready;
  const S = Carton.creerScene(document.getElementById('c'));
  const c = await Carton.construireCarton();
  c.racine.rotation.y = LACET;
  S.scene.add(c.racine);
  S.cadrer(TAILLE, TAILLE, PPP, CX, CY);
  const sortie = [];
  for (const [nom, pose] of IMAGES) {
    c.poser(pose);
    S.rendre();
    sortie.push([nom, S.renderer.domElement.toDataURL('image/png')]);
  }
  return sortie;
}, { IMAGES, TAILLE, PPP, LACET, CX, CY });
await navigateur.close();
if (erreurs.length) { console.error('erreurs', erreurs); process.exit(1); }

const dossier = join(tmpdir(), 'carton-images');
mkdirSync(dossier, { recursive: true });
const fichiers = images.map(([nom, url], i) => {
  const f = join(dossier, String(i).padStart(2, '0') + '-' + nom + '.png');
  writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
  return f;
});
const sortie = essai ? '/tmp/carton-essai.png' : ici('../../img/carton-clavardage.webp');
console.log(execFileSync('python3', [ici('planche.py'), essai ? 'essai' : 'bande', sortie, ...fichiers], { encoding: 'utf8' }).trim());
