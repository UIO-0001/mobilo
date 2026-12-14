// Fait les images d'attente de la remorque 3D : img/remorque-3d.webp (ordinateur) et img/remorque-3d-tel.webp
// (téléphone, 559 px et moins). Elles montrent exactement ce que la 3D dessine au départ (½ remorque, la
// remorque à sa place, sur le fond de la vitrine) : la page les affiche pendant que assets/remorque3d.js se
// charge, puis la 3D vient en fondu par-dessus sans que rien ne bouge.
// À refaire après chaque changement du modèle 3D ou de la vitrine, depuis ce dossier :
//   node construire.mjs && node affiches.mjs
// Il faut Playwright et son Chromium (rendu WebGL logiciel, SwiftShader) ; rien ne sort de la machine.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

// Petit serveur de fichiers sur 127.0.0.1, seulement le dossier du site
const serveur = createServer(async (req, res) => {
  try {
    const chemin = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    const f = path.normalize(path.join(RACINE, chemin === '/' ? 'index.html' : chemin));
    if (!f.startsWith(RACINE)) throw new Error('hors du site');
    const corps = await readFile(f);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(corps);
  } catch (_) { res.writeHead(404); res.end(); }
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}/`;

// La vitrine fait 600 × 256 sur ordinateur et 552 × 256 sur téléphone (le cadrage 3D suit ces proportions).
// Rendu en 2×, comme un écran Retina ; WebP avec perte et fond transparent (voir plus bas).
const VARIANTES = [
  { fichier: 'img/remorque-3d.webp', ecran: { width: 1440, height: 900 } },
  { fichier: 'img/remorque-3d-tel.webp', ecran: { width: 390, height: 844 } }
];
const QUALITE = 0.8;

const navigateur = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const v of VARIANTES) {
    const ctx = await navigateur.newContext({ viewport: v.ecran, deviceScaleFactor: 2, reducedMotion: 'reduce', locale: 'fr-CA' });
    await ctx.route('**/*', r => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
    // le canevas garde sa dernière image : on la lit telle quelle, au pixel près (rien d'autre ne change)
    await ctx.addInitScript(() => {
      const avant = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, attrs) {
        if (type === 'webgl2' || type === 'webgl') attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true });
        return avant.call(this, type, attrs);
      };
    });
    const page = await ctx.newPage();
    const erreurs = [];
    page.on('pageerror', e => erreurs.push(e.message));
    await page.goto(base + 'desencombrement.html', { waitUntil: 'load' });
    // l'étiquette du niveau et l'ancienne image ne font pas partie du rendu
    await page.addStyleTag({ content: '.rig__tag,.rig__affiche{visibility:hidden!important}' });
    await page.evaluate(() => document.querySelector('[data-rig]').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForSelector('.rig.is-3d canvas.rig__3d', { timeout: 90000 });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(({ q, T }) => {
      const c = document.querySelector('canvas.rig__3d');
      const rig = document.querySelector('[data-rig]');
      const fond = getComputedStyle(rig.closest('.stage')).backgroundColor.match(/\d+/g).slice(0, 3).map(Number);
      const w = c.width, h = c.height;
      const t = document.createElement('canvas');
      t.width = w; t.height = h;
      const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(c, 0, 0);
      const im = g.getImageData(0, 0, w, h), d = im.data;
      // Fond rendu transparent : la vitrine se voit derrière, à sa couleur exacte (une image avec perte la
      // décalerait d'un ou deux tons, et son bord se verrait). Près de la couleur du fond, l'opacité monte
      // doucement avec l'écart, et la couleur est corrigée pour que l'image posée sur la vitrine donne
      // exactement le rendu de la 3D.
      let fondExact = 0;
      for (let i = 0; i < d.length; i += 4) {
        const e = [d[i] - fond[0], d[i + 1] - fond[1], d[i + 2] - fond[2]];
        const ecart = Math.max(Math.abs(e[0]), Math.abs(e[1]), Math.abs(e[2]));
        if (ecart >= T) { d[i + 3] = 255; continue; }
        if (!ecart) { fondExact++; d[i] = fond[0]; d[i + 1] = fond[1]; d[i + 2] = fond[2]; d[i + 3] = 0; continue; }
        const a = Math.max(1, Math.round(ecart / T * 255)), al = a / 255;
        for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, Math.round(fond[k] + e[k] / al)));
        d[i + 3] = a;
      }
      g.putImageData(im, 0, 0);
      const r = rig.getBoundingClientRect();
      return { webp: t.toDataURL('image/webp', q).split(',')[1], w, h, css: [r.width, r.height], fond, fondExact: fondExact / (w * h) };
    }, { q: QUALITE, T: 4 });
    if (erreurs.length) throw new Error(v.fichier + ' : ' + erreurs.join(' | '));
    const sortie = path.join(RACINE, v.fichier);
    await writeFile(sortie, Buffer.from(r.webp, 'base64'));
    console.log(v.fichier, `${r.w} × ${r.h} px (vitrine ${r.css.map(n => n.toFixed(1)).join(' × ')} px, fond ${r.fond.join(',')} exact sur ${Math.round(r.fondExact * 100)} %)`, Math.round(Buffer.from(r.webp, 'base64').length / 1024) + ' Ko');
    await ctx.close();
  }
} finally {
  await navigateur.close();
  serveur.close();
}
