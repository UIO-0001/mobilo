/* Le carton du clavardage, en 3D, pour fabriquer ses images d'avance (rendre.mjs).
   Le site ne charge jamais three.js pour lui : il montre une bande d'images (img/carton-clavardage.webp).
   Modèle « Grande bulle », choisi le 12 déc. 2026 : un carton bas, bien fermé, sans yeux ; quand on appuie, il
   s'ouvre d'un coup et une grande bulle verte (trois points blancs) sort de dedans.
   Unités : le pied. Le carton est posé au sol (y = 0), centré en x et z ; +z = sa face avant (le ruban).
   Hasard à graine : les mêmes images à chaque fabrication. */
import {
  WebGLRenderer, Scene, OrthographicCamera, DirectionalLight, HemisphereLight, PMREMGenerator, SRGBColorSpace,
  ACESFilmicToneMapping, Vector3, Group, Mesh, BoxGeometry, SphereGeometry, ExtrudeGeometry, Shape,
  MeshStandardMaterial, CanvasTexture
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const ELEV = 0.36;                 // même vue que la remorque 3D du site (environ 21° vers le bas)

let graine = 20261212;
const hasard = () => {                    // mulberry32
  graine |= 0; graine = (graine + 0x6D2B79F5) | 0;
  let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
const VERT = '#3F8B48';

// le logo du site (le SVG en ligne de la page), d'une seule couleur
async function imageLogo(couleur) {
  const logo = document.querySelector('svg.logo');
  if (!logo) return null;
  const clone = logo.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '824');
  clone.setAttribute('height', '484');
  clone.setAttribute('fill', couleur);
  clone.querySelectorAll('[class]').forEach(e => e.removeAttribute('class'));
  clone.removeAttribute('class');
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  try { await img.decode(); return img; } catch (_) { return null; }
}
const RATIO_LOGO = 412.57 / 242.04;
let LOGO = null;

// carton kraft : fibres, cannelures à peine visibles, bords un peu plus foncés (l'usure des arêtes) ;
// ruban : bande verte Mobilo verticale avec MOBILO en blanc (un seul mot, centré : jamais une lettre coupée au bord)
function texKraft(w, h, { ruban = false, logo = false, bords = true } = {}) {
  const [c, g] = toile(w, h);
  g.fillStyle = '#BC8C57';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(${hasard() < 0.5 ? '255,240,214' : '96,62,28'},${hasard() * 0.045})`;
    g.fillRect(hasard() * w, hasard() * h, 1 + hasard() * 4, 1);
  }
  for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(84,52,20,.03)'; g.fillRect(0, y, w, 3); }
  const v = g.createLinearGradient(0, 0, 0, h);
  v.addColorStop(0, 'rgba(255,248,235,.07)');
  v.addColorStop(1, 'rgba(64,38,12,.10)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
  if (bords) {
    const b = Math.round(Math.min(w, h) * 0.035);
    for (const [x, y, ww, hh, x0, y0, x1, y1] of [[0, 0, w, b, 0, 0, 0, b], [0, h - b, w, b, 0, h, 0, h - b], [0, 0, b, h, 0, 0, b, 0], [w - b, 0, b, h, w, 0, w - b, 0]]) {
      const d = g.createLinearGradient(x0, y0, x1, y1);
      d.addColorStop(0, 'rgba(70,42,14,.16)');
      d.addColorStop(1, 'rgba(70,42,14,0)');
      g.fillStyle = d;
      g.fillRect(x, y, ww, hh);
    }
  }
  if (ruban) {
    const rw = w * 0.21, long = h * 1.02;
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(-Math.PI / 2);
    g.fillStyle = VERT;
    g.fillRect(-long / 2, -rw / 2, long, rw);
    g.fillStyle = 'rgba(255,255,255,.13)';
    g.fillRect(-long / 2, -rw / 2 + rw * 0.06, long, rw * 0.14);
    g.fillStyle = 'rgba(20,50,25,.18)';
    g.fillRect(-long / 2, -rw / 2, long, rw * 0.03);
    g.fillRect(-long / 2, rw / 2 - rw * 0.03, long, rw * 0.03);
    g.fillStyle = 'rgba(255,255,255,.94)';
    g.font = `700 ${Math.round(rw * 0.4)}px Geist, "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('MOBILO', 0, 0);
    g.restore();
  }
  if (logo && LOGO) {
    const lh = h * 0.46, lw = lh * RATIO_LOGO;
    g.globalAlpha = 0.92;
    g.drawImage(LOGO, (w - lw) / 2, (h - lh) / 2 - h * 0.02, lw, lh);
    g.globalAlpha = 1;
  }
  return tex(c);
}
const kraft = (w, h, o = {}) => new MeshStandardMaterial({ map: texKraft(w, h, o), roughness: o.ruban ? 0.86 : 0.9 });

const boite = (w, h, d, mat, x = 0, y = 0, z = 0) => { const b = new Mesh(new BoxGeometry(w, h, d), mat); b.position.set(x, y, z); return b; };
// une forme extrudée (épaisseur en +z, de 0 à e) : face arrière, face avant, tranche ; coordonnées de texture de la face
// avant prises dans le rectangle (x0, y0, w, h) de la forme
function extrusion(forme, e, [x0, y0, w, h], mats, segments = 24) {
  const geo = new ExtrudeGeometry(forme, { depth: e, bevelEnabled: false, curveSegments: segments });
  const [lids, cotes] = geo.groups;
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = lids.start; i < lids.start + lids.count; i++) uv.setXY(i, (pos.getX(i) - x0) / w, (pos.getY(i) - y0) / h);
  uv.needsUpdate = true;
  const n = lids.count / 2;
  geo.clearGroups();
  geo.addGroup(lids.start, n, 0);
  geo.addGroup(lids.start + n, n, 1);
  geo.addGroup(cotes.start, cotes.count, 2);
  return new Mesh(geo, mats);
}

// la bulle verte du clavardage : une bulle arrondie avec sa petite queue en bas à gauche, trois points blancs ;
// « écrit » (1, 2 ou 3) : ce point est en haut, ses voisins à moitié (une petite vague, comme quelqu'un qui écrit)
function bulleVerte(blanc) {
  const g = new Group();
  const W = 1.45, Hb = 0.92, r = 0.3, e = 0.16, x0 = -W / 2, y0 = -Hb / 2;
  const f = new Shape();
  f.moveTo(x0 + 0.5, y0);
  f.lineTo(W / 2 - r, y0);
  f.absarc(W / 2 - r, y0 + r, r, -Math.PI / 2, 0, false);
  f.lineTo(W / 2, Hb / 2 - r);
  f.absarc(W / 2 - r, Hb / 2 - r, r, 0, Math.PI / 2, false);
  f.lineTo(-W / 2 + r, Hb / 2);
  f.absarc(-W / 2 + r, Hb / 2 - r, r, Math.PI / 2, Math.PI, false);
  f.lineTo(-W / 2, y0 + r);
  f.absarc(-W / 2 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  f.lineTo(x0 + 0.34, y0);
  f.quadraticCurveTo(x0 + 0.26, y0 - 0.12, x0 + 0.1, y0 - 0.24);
  f.quadraticCurveTo(x0 + 0.38, y0 - 0.1, x0 + 0.5, y0);
  const vert = new MeshStandardMaterial({ color: 0x3F8B48, roughness: 0.46 });
  const cote = new MeshStandardMaterial({ color: 0x2C6035, roughness: 0.6 });
  const plaque = extrusion(f, e, [x0, y0 - 0.24, W, Hb + 0.24], [cote, vert, cote], 20);
  plaque.position.z = -e / 2;
  g.add(plaque);
  const points = [-1, 0, 1].map(i => {
    const p = new Mesh(new SphereGeometry(0.115, 18, 12), blanc);
    p.scale.z = 0.45;
    p.position.set(i * 0.36, 0, e / 2 + 0.02);
    g.add(p);
    return p;
  });
  const corps = new Group();
  corps.add(g);
  const poser = ({ ecrit = 0 }) => points.forEach((p, i) => {
    const d = Math.abs(ecrit - (i + 1));
    p.position.y = ecrit ? (d < 0.5 ? 0.13 : d < 1.5 ? 0.045 : 0) : 0;
  });
  return { groupe: corps, poser };
}

// la taille du carton (largeur x, hauteur, profondeur z, épaisseur) et de la bulle
const L = 3.05, H = 1.7, P = 2.35, E = 0.07;
const BULLE = 1.75;            // la bulle à sa taille pleine (elle part de la moitié, cachée dans le carton)
const LEVE = 0.17;             // elle monte encore un peu une fois sortie : ses trois points ne touchent pas le bord

export async function construireCarton() {
  LOGO = await imageLogo('#2C6035');
  try { await document.fonts.load('700 60px Geist'); } catch (_) { }
  const racine = new Group();
  const dedans = new MeshStandardMaterial({ color: 0x6A4A2A, roughness: 0.95 });
  const fond = new MeshStandardMaterial({ color: 0x3A2814, roughness: 1 });
  const tranche = new MeshStandardMaterial({ color: 0xA8794A, roughness: 0.95 });
  const blanc = new MeshStandardMaterial({ color: 0xF8F8F3, roughness: 0.32 });
  const kRuban = kraft(512, 400, { ruban: true });
  const kLogo = kraft(512, 400, { logo: true });
  // un mur : face extérieure en kraft, intérieure sombre, tranches couleur carton ; faces : +x, -x, +y, -y, +z, -z
  const mur = (w, h, d, ext, x, y, z, interieur, exterieur) => {
    const mats = [tranche, tranche, tranche, tranche, tranche, tranche];
    mats[exterieur] = ext;
    mats[interieur] = dedans;
    return boite(w, h, d, mats, x, y, z);
  };
  // les murs se touchent sans se chevaucher : l'avant et l'arrière couvrent les coins (aucune fente, aucun scintillement)
  racine.add(mur(L + E, H, E, kRuban, 0, H / 2, P / 2, 5, 4));        // avant (+z), ruban
  racine.add(mur(L + E, H, E, kRuban, 0, H / 2, -P / 2, 4, 5));       // arrière
  racine.add(mur(E, H, P - E, kLogo, -L / 2, H / 2, 0, 0, 1));        // côté -x, logo
  racine.add(mur(E, H, P - E, kLogo, L / 2, H / 2, 0, 1, 0));         // côté +x, logo
  racine.add(boite(L - E, E, P - E, fond, 0, E / 2, 0));
  const bulle = bulleVerte(blanc);
  racine.add(bulle.groupe);

  // les rabats, chacun sur sa charnière ; les petits (côtés) dessous, les grands (avant, arrière) dessus
  const grand = kraft(512, 256, { ruban: true }), petit = kraft(512, 256);
  const rabats = {};
  const rabat = (nom, w, d, mat, pivot, axe, sens, y = 0) => {
    const piv = new Group();
    piv.position.copy(pivot);
    const m = new Mesh(new BoxGeometry(w, E, d), [tranche, tranche, mat, dedans, tranche, tranche]);
    if (axe === 'x') m.position.z = sens * d / 2; else m.position.x = sens * w / 2;
    m.position.y = y;
    piv.add(m);
    racine.add(piv);
    rabats[nom] = { piv, axe, sens };
  };
  rabat('avant', L + E, P / 2, grand, new Vector3(0, H, P / 2), 'x', -1, E / 2);
  rabat('arriere', L + E, P / 2, grand, new Vector3(0, H, -P / 2), 'x', 1, E / 2);
  // petits rabats de côté sous le rabat arrière seulement : ils s'ouvrent sans jamais traverser le rabat avant
  const pc = P / 2 - E - 0.02;
  rabat('gauche', L / 2 - 0.1, pc, petit, new Vector3(-L / 2 + E / 2, H, -P / 4), 'z', 1, -E / 2);
  rabat('droite', L / 2 - 0.1, pc, petit, new Vector3(L / 2 - E / 2, H, -P / 4), 'z', -1, -E / 2);

  // une pose : angles des rabats (radians, 0 = fermé ; plus de π/2 = rabattu vers l'extérieur) ; bulleY : la bulle
  // sous le bord (-0.62, cachée) ou sortie (0.4) ; bulleZ : de l'avant vers l'arrière ; penche : la bulle penche vers
  // la fenêtre du clavardage ; ecrit : 0 ou le point levé (1 à 3)
  const poser = (o) => {
    const tourne = (r, a) => { if (r.axe === 'x') r.piv.rotation.x = r.sens * -a; else r.piv.rotation.z = r.sens * a; };
    tourne(rabats.avant, o.avant);
    tourne(rabats.arriere, o.arriere);
    tourne(rabats.gauche, o.cotes);
    tourne(rabats.droite, o.cotes);
    // cachée au repos, elle grandit en sortant (de la moitié à sa taille pleine) ; au-delà de 0.4 : le rebond
    const k = Math.min(1, Math.max(0, (o.bulleY + 0.62) / 0.78));
    bulle.groupe.scale.setScalar(BULLE * (0.5 + 0.5 * k));
    bulle.groupe.position.set(0, H + o.bulleY * 1.3 - 0.05 + LEVE * k, o.bulleZ);
    bulle.groupe.rotation.z = -o.penche * 0.3;
    bulle.poser(o);
  };
  return { racine, poser, dims: { L, H, P } };
}

// la scène : fond transparent, caméra orthographique (ppp = pixels par pied), lumière douce de studio
export function creerScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(1);
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.62;
  pmrem.dispose();
  const cle = new DirectionalLight(0xFFF3E4, 2.3);
  cle.position.set(-12, 26, 18);
  const contre = new DirectionalLight(0xC6F5B2, 1.25);
  contre.position.set(14, 10, -20);
  const ciel = new HemisphereLight(0xEAF2EC, 0x16231A, 0.75);
  scene.add(cle, contre, ciel);
  const camera = new OrthographicCamera(-10, 10, 10, -10, 1, 400);
  // (cx, cy) = où le point (0, 0, 0) tombe dans l'image, en fraction de sa taille
  const cadrer = (w, h, ppp, cx, cy) => {
    renderer.setSize(w, h, false);
    camera.left = -w * cx / ppp; camera.right = w * (1 - cx) / ppp;
    camera.top = h * cy / ppp; camera.bottom = -h * (1 - cy) / ppp;
    camera.position.set(0, Math.sin(ELEV) * 120, Math.cos(ELEV) * 120);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  return { renderer, scene, camera, cadrer, rendre: () => renderer.render(scene, camera) };
}
