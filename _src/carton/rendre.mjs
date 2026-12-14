// Fabrique les images du carton du clavardage : img/carton-clavardage.webp, une bande de 26 poses de 240 px côte à côte.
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
// fermé : un carton bien fermé. toc : les deux grands rabats se soulèvent un peu, comme poussés de l'intérieur (on
// devine la bulle verte). ouvert (le clavardage est ouvert) : les rabats sont rabattus, la grande bulle est sortie.
const FERME = { avant: 0, arriere: 0, cotes: 0, bulleY: -0.62, bulleZ: -0.28, penche: 0, ecrit: 0 };
const TOC = { ...FERME, avant: 0.24, arriere: 0.26, bulleY: -0.2 };
const OUVERT = { avant: 3.28, arriere: 2.2, cotes: 2.05, bulleY: 0.4, bulleZ: 0.05, penche: -0.5, ecrit: 0 };
const doux = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
// un petit dépassement puis le retour (le rebond) ; s : sa force
const retour = (s = 1.2) => k => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
// chaque partie a son moment : (début, fin, courbe) dans la transition, de 0 à 1 (courbe douce par défaut)
const melange = (a, b, k, moments = {}) => Object.fromEntries(Object.keys(a).map(c => {
  const [d, f, courbe = doux] = moments[c] || [0, 1];
  const t = Math.min(1, Math.max(0, (k - d) / (f - d)));
  return [c, a[c] + (b[c] - a[c]) * courbe(t)];
}));
// l'ouverture d'un coup : les rabats d'abord (celui du fond en premier, avec un petit rebond), puis la bulle sort et rebondit
const M_POP = {
  arriere: [0, 0.42, retour(1.3)], avant: [0.03, 0.5, retour(1.1)], cotes: [0.12, 0.55, retour(1.3)],
  bulleY: [0.38, 1, retour(1.8)], bulleZ: [0.38, 0.85], penche: [0.62, 1]
};
// l'ordre de la bande : mobilo.js (module « Le carton du clavardage ») compte sur ce même ordre
//  0 fermé · 1–4 « toc » · 5–22 il s'ouvre d'un coup · 22 ouvert · 23–25 les trois points écrivent (ouvert)
export const IMAGES = [
  ['ferme', FERME],
  ...[1, 2, 3, 4].map(i => ['toc-' + i, melange(FERME, TOC, i / 4)]),
  ...Array.from({ length: 18 }, (_, k) => ['ouvre-' + (k + 1), melange(FERME, OUVERT, (k + 1) / 18, M_POP)]),
  ...[1, 2, 3].map(i => ['ecrit-' + i, { ...OUVERT, ecrit: i }])
];
if (IMAGES.length !== 26) throw new Error('il faut 26 poses : ' + IMAGES.length);

const TAILLE = 960;            // rendu à 4 fois la taille finale (240), réduit ensuite : arêtes nettes, sans escaliers
const PPP = 168;               // pixels par pied dans le rendu
const LACET = -0.36;           // le carton tourné un peu : on voit la face au ruban et le côté au logo
const CX = 0.5, CY = 0.84;     // le centre du carton au sol, dans l'image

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
