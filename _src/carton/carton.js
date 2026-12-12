/* Le carton du clavardage, en 3D, pour fabriquer ses images d'avance (rendre.mjs).
   Le site ne charge jamais three.js pour lui : il montre une bande d'images (img/carton-clavardage.webp).
   Unités : le pied. Le carton est posé au sol (y = 0), centré en x et z ; +z = sa face avant (le ruban).
   Hasard à graine : les mêmes images à chaque fabrication. */
import {
  WebGLRenderer, Scene, OrthographicCamera, DirectionalLight, HemisphereLight, PMREMGenerator, SRGBColorSpace,
  ACESFilmicToneMapping, Vector3, Group, Mesh, BoxGeometry, SphereGeometry, MeshStandardMaterial, MeshBasicMaterial,
  CanvasTexture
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

// carton kraft : fibres, cannelures à peine visibles, bords un peu plus foncés (l'usure des arêtes)
function texKraft(w, h, { ruban = false, logo = null, bords = true } = {}) {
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
    // ruban vert Mobilo, vertical au centre, avec MOBILO écrit en blanc
    const rw = w * 0.21;
    const x0 = (w - rw) / 2;
    g.fillStyle = '#3F8B48';
    g.fillRect(x0, 0, rw, h);
    g.fillStyle = 'rgba(255,255,255,.13)';
    g.fillRect(x0 + rw * 0.06, 0, rw * 0.14, h);
    g.fillStyle = 'rgba(20,50,25,.18)';
    g.fillRect(x0, 0, rw * 0.03, h);
    g.fillRect(x0 + rw * 0.97, 0, rw * 0.03, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(-Math.PI / 2);
    g.fillStyle = 'rgba(255,255,255,.94)';
    g.font = `700 ${Math.round(rw * 0.4)}px Geist, "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('MOBILO', 0, 0);           // un seul mot, centré : jamais un bout de lettre coupé au bord d'une face
    g.restore();
  }
  if (logo) {
    const lh = h * 0.46, lw = lh * RATIO_LOGO;
    g.globalAlpha = 0.92;
    g.drawImage(logo, (w - lw) / 2, (h - lh) / 2 - h * 0.02, lw, lh);
    g.globalAlpha = 1;
  }
  return tex(c);
}

export async function construireCarton() {
  const racine = new Group();
  const L = 3.2, H = 2.5, P = 2.5;        // largeur (x), hauteur, profondeur (z)
  const e = 0.07;                          // épaisseur du carton
  const logo = await imageLogo('#2C6035');
  try { await document.fonts.load('700 60px Geist'); } catch (_) { }
  const kraft = new MeshStandardMaterial({ map: texKraft(512, 400), roughness: 0.9 });
  const kraftLogo = new MeshStandardMaterial({ map: texKraft(512, 400, { logo }), roughness: 0.9 });
  const kraftRuban = new MeshStandardMaterial({ map: texKraft(512, 400, { ruban: true }), roughness: 0.84 });
  const kraftRabat = new MeshStandardMaterial({ map: texKraft(512, 256, { ruban: true }), roughness: 0.84 });
  const kraftPetit = new MeshStandardMaterial({ map: texKraft(512, 256), roughness: 0.9 });
  const dedans = new MeshStandardMaterial({ color: 0x6A4A2A, roughness: 0.95 });
  const fond = new MeshStandardMaterial({ color: 0x3A2814, roughness: 1 });
  const tranche = new MeshStandardMaterial({ color: 0xA8794A, roughness: 0.95 });
  // un mur : face extérieure en kraft, intérieure sombre, tranches couleur carton ; faces : +x, -x, +y, -y, +z, -z
  const mur = (w, h, d, ext, x, y, z, interieur, exterieur) => {
    const mats = [tranche, tranche, tranche, tranche, tranche, tranche];
    mats[exterieur] = ext;
    mats[interieur] = dedans;
    const m = new Mesh(new BoxGeometry(w, h, d), mats);
    m.position.set(x, y, z);
    return m;
  };
  // les murs se touchent sans se chevaucher : l'avant et l'arrière couvrent les coins (aucune fente, aucun scintillement)
  racine.add(mur(L + e, H, e, kraftRuban, 0, H / 2, P / 2, 5, 4));        // avant (+z), ruban
  racine.add(mur(L + e, H, e, kraftRuban, 0, H / 2, -P / 2, 4, 5));       // arrière
  racine.add(mur(e, H, P - e, kraftLogo, -L / 2, H / 2, 0, 0, 1));        // côté -x, logo
  racine.add(mur(e, H, P - e, kraftLogo, L / 2, H / 2, 0, 1, 0));         // côté +x, logo
  const sol = new Mesh(new BoxGeometry(L - e, e, P - e), fond);
  sol.position.set(0, e / 2, 0);
  racine.add(sol);

  // les yeux, derrière le bord avant
  const yeux = new Group();
  const blancOeil = new MeshStandardMaterial({ color: 0xF8F8F3, roughness: 0.32 });
  const noirOeil = new MeshStandardMaterial({ color: 0x0E1510, roughness: 0.25, metalness: 0.05 });
  const reflet = new MeshBasicMaterial({ color: 0xFFFFFF });
  const pupilles = [], globes = [];
  for (const sg of [-1, 1]) {
    const oeil = new Group();
    oeil.position.set(sg * 0.5, 0, 0);
    const blanc = new Mesh(new SphereGeometry(0.34, 32, 20), blancOeil);
    blanc.scale.set(0.88, 1.12, 0.62);
    oeil.add(blanc);
    const pup = new Group();
    const p = new Mesh(new SphereGeometry(0.155, 24, 14), noirOeil);
    p.scale.set(1, 1.12, 0.5);
    pup.add(p);
    const r = new Mesh(new SphereGeometry(0.045, 12, 8), reflet);
    r.position.set(0.05, 0.065, 0.07);
    pup.add(r);
    pup.position.z = 0.15;
    oeil.add(pup);
    pupilles.push(pup);
    globes.push(oeil);
    yeux.add(oeil);
  }
  racine.add(yeux);

  // les rabats, chacun sur sa charnière ; les petits (côtés) dessous, les grands (avant, arrière) dessus
  const rabats = {};
  const rabat = (nom, w, d, mat, pivot, axe, sens, y = 0) => {
    const piv = new Group();
    piv.position.copy(pivot);
    const m = new Mesh(new BoxGeometry(w, e, d), [tranche, tranche, mat, dedans, tranche, tranche]);
    if (axe === 'x') m.position.z = sens * d / 2; else m.position.x = sens * w / 2;
    m.position.y = y;
    piv.add(m);
    racine.add(piv);
    rabats[nom] = { piv, axe, sens };
  };
  rabat('avant', L + e, P / 2, kraftRabat, new Vector3(0, H, P / 2), 'x', -1, e / 2);
  rabat('arriere', L + e, P / 2, kraftRabat, new Vector3(0, H, -P / 2), 'x', 1, e / 2);
  // petits rabats de côté sous le rabat arrière seulement : ils s'ouvrent sans jamais traverser le rabat avant resté fermé
  const pc = P / 2 - e - 0.02;
  rabat('gauche', L / 2 - 0.1, pc, kraftPetit, new Vector3(-L / 2 + e / 2, H, -P / 4), 'z', 1, -e / 2);
  rabat('droite', L / 2 - 0.1, pc, kraftPetit, new Vector3(L / 2 - e / 2, H, -P / 4), 'z', -1, -e / 2);

  // une pose : angles des rabats (radians, 0 = fermé ; plus de π/2 = rabattu vers l'extérieur), position des yeux
  // (yeuxY : au-dessus du bord, yeuxZ : de l'avant vers l'arrière), regard (-1..1), clignement (0 ouvert, 1 fermé)
  const poser = (o) => {
    const tourne = (r, a) => { if (r.axe === 'x') r.piv.rotation.x = r.sens * -a; else r.piv.rotation.z = r.sens * a; };
    tourne(rabats.avant, o.avant);
    tourne(rabats.arriere, o.arriere);
    tourne(rabats.gauche, o.cotes);
    tourne(rabats.droite, o.cotes);
    yeux.position.set(0, H + o.yeuxY, o.yeuxZ);
    pupilles.forEach(p => { p.position.x = o.regardX * 0.11; p.position.y = o.regardY * 0.12; });
    globes.forEach(g => { g.scale.y = 1 - 0.9 * o.cligne; });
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
