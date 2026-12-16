/* La remorque de Mobilo en 3D (estimateur de désencombrement).
   Source : _src/remorque3d/remorque3d.js → assets/remorque3d.js (node construire.mjs, voir _src/LISEZMOI.md).
   Chargée par assets/mobilo.js quand l'estimateur de désencombrement approche de l'écran ; en attendant, une
   image de ce même rendu (img/remorque-3d*.webp, faite par affiches.mjs) tient sa place, et la 3D vient en fondu
   par-dessus. Sans WebGL, le dessin de la remorque reste. Unités : le pied (la remorque fait 16 × 7 × 4 pi).
   Repère : x le long de la remorque (avant = timon à -x, arrière = rampe à +x), y vers le haut (sol = 0),
   z en travers (+z = le côté qu'on voit, avec la bannière). Rendu seulement quand quelque chose change. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, BoxGeometry, CylinderGeometry, TorusGeometry,
  PlaneGeometry, SphereGeometry, ExtrudeGeometry, Shape, MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial,
  CanvasTexture, DirectionalLight, HemisphereLight, PMREMGenerator, SRGBColorSpace, RepeatWrapping,
  ACESFilmicToneMapping, PCFShadowMap, DoubleSide, AdditiveBlending, Vector3, Color
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const LONG = 16, LARGE = 7, HAUT = 4;          // la caisse
const PONT = 1.85;                              // dessus du plancher
const DX = LONG / 2, DZ = LARGE / 2;
const ESSIEUX = [0.1, 2.95];                    // deux essieux un peu en arrière du centre
const R_PNEU = 1.1;

// ---------- petits outils ----------
const hasard = graine => {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = (c, couleur = true) => {
  const t = new CanvasTexture(c);
  if (couleur) t.colorSpace = SRGBColorSpace;
  return t;
};
const ombres = (o, porte = true, recoit = true) => { o.traverse(m => { if (m.isMesh) { m.castShadow = porte; m.receiveShadow = recoit; } }); return o; };
const boite = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new Mesh(new BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const arrondi = (w, h, d, r, mat) => new Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);

// ---------- textures dessinées ----------
// Plancher : planches dans le sens de la longueur, bois gris-brun usé
function texPlancher() {
  const [c, g] = toile(1024, 512);
  const r = hasard(7);
  const n = 12, lp = 512 / n;
  for (let i = 0; i < n; i++) {
    const base = [118 + r() * 26, 96 + r() * 20, 72 + r() * 16];
    g.fillStyle = `rgb(${base.map(v => v | 0).join(',')})`;
    g.fillRect(0, i * lp, 1024, lp);
    // fil du bois
    for (let k = 0; k < 26; k++) {
      const y = i * lp + 2 + r() * (lp - 4);
      g.strokeStyle = `rgba(${r() < 0.5 ? '40,28,18' : '215,190,160'},${0.05 + r() * 0.08})`;
      g.lineWidth = 0.6 + r() * 1.4;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 90 + k) * 1.3);
      g.stroke();
    }
    // joints entre les planches et bouts de planche
    g.fillStyle = 'rgba(20,14,9,.75)';
    g.fillRect(0, i * lp, 1024, 2.2);
    const bout = 200 + r() * 600;
    g.fillRect(bout, i * lp, 2, lp);
    // quelques nœuds
    if (r() < 0.6) {
      const x = r() * 1024, y = i * lp + lp / 2;
      g.fillStyle = 'rgba(60,40,24,.5)';
      g.beginPath(); g.ellipse(x, y, 6 + r() * 6, 3 + r() * 2, 0, 0, 7); g.fill();
    }
  }
  const t = texture(c);
  t.anisotropy = 8;
  return t;
}

// Métal déployé (grillage des côtés et de la rampe) : blanc = métal, noir = trou
function texGrillage() {
  const [c, g] = toile(128, 64);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(0, 32); g.lineTo(64, 0); g.lineTo(128, 32); g.lineTo(64, 64); g.closePath();
  g.moveTo(-64, 0); g.lineTo(0, 32); g.moveTo(128, 32); g.lineTo(192, 0);
  g.moveTo(-64, 64); g.lineTo(0, 32); g.moveTo(128, 32); g.lineTo(192, 64);
  g.stroke();
  const t = texture(c, false);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Tôle à larmes des ailes (relief)
function texLarmes() {
  const [c, g] = toile(64, 64);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  const larme = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, 11, 3.2, 0, 0, 7); g.fill(); g.restore(); };
  larme(16, 16, Math.PI / 4); larme(48, 48, Math.PI / 4); larme(48, 16, -Math.PI / 4); larme(16, 48, -Math.PI / 4);
  const t = texture(c, false);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

// Carton (kraft) avec une bande de ruban
function texCarton() {
  const [c, g] = toile(256, 256);
  const r = hasard(3);
  g.fillStyle = '#B48C5C';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,60,30' : '230,200,150'},${r() * 0.08})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3); }
  g.fillStyle = 'rgba(214,186,140,.85)';
  g.fillRect(104, 0, 48, 256);
  const t = texture(c);
  return t;
}

// Petite lueur ronde sous la remorque (le sol de la scène)
function texLueur() {
  const [c, g] = toile(256, 256);
  const d = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  d.addColorStop(0, 'rgba(255,255,255,1)');
  d.addColorStop(0.45, 'rgba(255,255,255,.4)');
  d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 256, 256);
  return texture(c);
}

// La bannière du côté : fond noir, logo Mobilo (le vrai, pris dans la page), services et téléphone
async function texBanniere(logo) {
  const W = 2048, H = 560;
  const [c, g] = toile(W, H);
  g.fillStyle = '#0B0D0B';
  g.fillRect(0, 0, W, H);
  // un léger reflet de vinyle
  const reflet = g.createLinearGradient(0, 0, 0, H);
  reflet.addColorStop(0, 'rgba(255,255,255,.06)');
  reflet.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.fillStyle = reflet;
  g.fillRect(0, 0, W, H);
  const vert = '#58B25C';
  let xTexte = 120;
  if (logo) {
    try {
      const clone = logo.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.removeAttribute('class');
      clone.setAttribute('width', '824');
      clone.setAttribute('height', '484');
      clone.setAttribute('fill', vert);
      clone.querySelectorAll('[class]').forEach(e => e.removeAttribute('class'));
      clone.querySelectorAll('[style]').forEach(e => e.removeAttribute('style'));
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
      await img.decode();
      const h = 430, w = h * 412.57 / 242.04;
      g.drawImage(img, 70, (H - h) / 2, w, h);
      xTexte = 70 + w + 80;
    } catch (_) { /* pas de logo : le texte seul */ }
  }
  try { await document.fonts.load('800 100px Geist'); } catch (_) { }
  const police = (poids, px) => `${poids} ${px}px Geist, "Helvetica Neue", Arial, sans-serif`;
  const largeur = W - xTexte - 90;
  const ligne = (texte, poids, px, couleur, y) => {
    g.font = police(poids, px);
    const m = g.measureText(texte).width;
    if (m > largeur) { px = Math.floor(px * largeur / m); g.font = police(poids, px); }
    g.fillStyle = couleur;
    g.fillText(texte, xTexte, y);
  };
  g.textBaseline = 'alphabetic';
  ligne('DÉMÉNAGEMENT &', 750, 96, '#F4F7F4', 196);
  ligne('DÉSENCOMBREMENT', 750, 96, '#F4F7F4', 306);
  ligne('438-873-8605', 800, 124, vert, 452);
  // œillets aux coins
  [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34], [W / 2, 34], [W / 2, H - 34]].forEach(([x, y]) => {
    g.fillStyle = '#9AA39C'; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill();
    g.fillStyle = '#0B0D0B'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill();
  });
  const t = texture(c);
  t.anisotropy = 8;
  return t;
}

// ---------- matériaux ----------
function materiaux() {
  const grillage = texGrillage();
  const larmes = texLarmes();
  return {
    acier: new MeshStandardMaterial({ color: 0x151715, roughness: 0.42, metalness: 0.45 }),
    acierMat: new MeshStandardMaterial({ color: 0x1B1E1B, roughness: 0.62, metalness: 0.3 }),
    grillage: (rx, ry) => {
      const t = grillage.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return new MeshStandardMaterial({ color: 0x1A1D1A, roughness: 0.45, metalness: 0.5, alphaMap: t, transparent: true, side: DoubleSide, depthWrite: false });
    },
    plancher: new MeshStandardMaterial({ map: texPlancher(), roughness: 0.88, metalness: 0 }),
    larmes: (rx, ry) => {
      const t = larmes.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return new MeshStandardMaterial({ color: 0x1A1C1A, roughness: 0.32, metalness: 0.65, bumpMap: t, bumpScale: 1.6 });
    },
    pneu: new MeshStandardMaterial({ color: 0x161716, roughness: 0.9, metalness: 0 }),
    jante: new MeshStandardMaterial({ color: 0xC8CCC8, roughness: 0.28, metalness: 0.95 }),
    moyeu: new MeshStandardMaterial({ color: 0x8A8F8A, roughness: 0.35, metalness: 0.9 }),
    feu: new MeshStandardMaterial({ color: 0xFF3B26, emissive: 0xD0180C, emissiveIntensity: 1.6, roughness: 0.2 }),
    chrome: new MeshStandardMaterial({ color: 0xDDE1DD, roughness: 0.18, metalness: 1 }),
    // la charge
    carton: new MeshStandardMaterial({ map: texCarton(), roughness: 0.85 }),
    cartonUni: new MeshStandardMaterial({ color: 0xA98457, roughness: 0.85 }),
    sac: new MeshStandardMaterial({ color: 0x101210, roughness: 0.3, metalness: 0 }),
    tissu: new MeshStandardMaterial({ color: 0x6E7B72, roughness: 0.95 }),
    tissu2: new MeshStandardMaterial({ color: 0x9C8A74, roughness: 0.95 }),
    matelas: new MeshStandardMaterial({ color: 0xECE7DC, roughness: 0.9 }),
    bordure: new MeshStandardMaterial({ color: 0x9FA7A0, roughness: 0.9 }),
    bois: new MeshStandardMaterial({ color: 0x4E3726, roughness: 0.62 }),
    boisMi: new MeshStandardMaterial({ color: 0x6A4C34, roughness: 0.6 }),
    boisClair: new MeshStandardMaterial({ color: 0xB89366, roughness: 0.8 }),
    blanc: new MeshStandardMaterial({ color: 0xE9ECEA, roughness: 0.32, metalness: 0.05 }),
    noirPlastique: new MeshStandardMaterial({ color: 0x171917, roughness: 0.55 }),
    vitre: new MeshStandardMaterial({ color: 0x20262A, roughness: 0.15, metalness: 0.3 })
  };
}

// ---------- la remorque ----------
function roue(M) {
  const g = new Group();
  const pneu = new Mesh(new TorusGeometry(R_PNEU - 0.31, 0.31, 18, 40), M.pneu);
  pneu.scale.z = 1.05;
  const jante = new Mesh(new CylinderGeometry(0.6, 0.6, 0.5, 32), M.jante);
  jante.rotation.x = Math.PI / 2;
  const moyeu = new Mesh(new CylinderGeometry(0.2, 0.24, 0.62, 20), M.moyeu);
  moyeu.rotation.x = Math.PI / 2;
  g.add(pneu, jante, moyeu);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const e = new Mesh(new CylinderGeometry(0.045, 0.045, 0.66, 8), M.chrome);
    e.rotation.x = Math.PI / 2;
    e.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0);
    g.add(e);
  }
  return g;
}

function aile(M, cote) {
  // profil de l'aile vu de côté : dessus plat, avant et arrière en pente
  const s = new Shape();
  const x0 = ESSIEUX[0] - 1.55, x1 = ESSIEUX[1] + 1.55, bas = 1.25, haut = 2.55;
  s.moveTo(x0, bas); s.lineTo(x0 + 0.55, haut); s.lineTo(x1 - 0.55, haut); s.lineTo(x1, bas); s.lineTo(x1 - 0.1, bas); s.lineTo(x1 - 0.6, haut - 0.1); s.lineTo(x0 + 0.6, haut - 0.1); s.lineTo(x0 + 0.1, bas); s.closePath();
  const geo = new ExtrudeGeometry(s, { depth: 0.85, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  const m = new Mesh(geo, M.larmes(3, 3));
  m.position.z = cote > 0 ? DZ + 0.02 : -DZ - 0.87;
  // le dessus plat (une plaque) pour bien voir la tôle à larmes
  const dessus = boite(x1 - x0 - 1.1, 0.06, 0.86, M.larmes(5, 1.2), (x0 + x1) / 2, haut - 0.02, cote > 0 ? DZ + 0.45 : -DZ - 0.45);
  const g = new Group();
  g.add(m, dessus);
  // petit feu rond rouge sur le côté de l'aile
  const feuDe = new Mesh(new CylinderGeometry(0.11, 0.11, 0.05, 20), M.feu);
  feuDe.rotation.x = Math.PI / 2;
  feuDe.position.set(x1 - 0.9, 1.75, cote > 0 ? DZ + 0.89 : -DZ - 0.89);
  g.add(feuDe);
  return g;
}

function construireRemorque(M, banniere) {
  const caisse = new Group();        // tout ce qui est sur les ressorts
  const roues = new Group();

  // châssis : deux longerons en C, traverses, cadre arrière
  const yL = PONT - 0.12 - 0.17;
  caisse.add(boite(LONG + 0.1, 0.34, 0.2, M.acier, 0, yL, DZ - 0.1));
  caisse.add(boite(LONG + 0.1, 0.34, 0.2, M.acier, 0, yL, -DZ + 0.1));
  for (let x = -DX + 0.5; x <= DX - 0.4; x += 2) caisse.add(boite(0.14, 0.22, LARGE - 0.4, M.acierMat, x, yL + 0.04, 0));
  caisse.add(boite(0.24, 0.36, LARGE, M.acier, DX - 0.02, yL, 0));
  caisse.add(boite(0.24, 0.36, LARGE, M.acier, -DX + 0.02, yL, 0));

  // plancher de bois
  const pl = new Mesh(new BoxGeometry(LONG - 0.12, 0.12, LARGE - 0.12), [M.acierMat, M.acierMat, M.plancher, M.acierMat, M.acierMat, M.acierMat]);
  pl.position.set(0, PONT - 0.06, 0);
  caisse.add(pl);

  // côtés : poteaux, lisses du haut et du bas, grillage
  const yH = PONT + HAUT;
  const poteau = (x, z) => caisse.add(boite(0.17, HAUT, 0.17, M.acier, x, PONT + HAUT / 2, z));
  for (const z of [DZ, -DZ]) {
    for (let x = -DX; x <= DX + 0.01; x += 2) poteau(x, z);
    caisse.add(boite(LONG + 0.17, 0.17, 0.2, M.acier, 0, yH - 0.08, z));     // lisse du haut
    caisse.add(boite(LONG + 0.17, 0.2, 0.2, M.acier, 0, PONT + 0.1, z));       // lisse du bas
    const gr = new Mesh(new PlaneGeometry(LONG, HAUT - 0.37), M.grillage(LONG * 2.6, (HAUT - 0.37) * 5.2));
    gr.position.set(0, PONT + 0.2 + (HAUT - 0.37) / 2, z);
    caisse.add(gr);
  }
  // avant : grillage plein
  caisse.add(boite(0.2, 0.17, LARGE + 0.17, M.acier, -DX, yH - 0.08, 0));
  const av = new Mesh(new PlaneGeometry(LARGE, HAUT - 0.37), M.grillage(LARGE * 2.6, (HAUT - 0.37) * 5.2));
  av.rotation.y = Math.PI / 2;
  av.position.set(-DX, PONT + 0.2 + (HAUT - 0.37) / 2, 0);
  caisse.add(av);
  for (const z of [-1.2, 1.2]) caisse.add(boite(0.15, HAUT, 0.15, M.acier, -DX, PONT + HAUT / 2, z));

  // rampe arrière (fermée, debout) : cadre de tubes + grillage, charnière en bas
  const rampe = new Group();
  rampe.add(boite(0.18, 0.18, LARGE + 0.1, M.acier, 0, HAUT - 0.09, 0));
  rampe.add(boite(0.18, 0.18, LARGE + 0.1, M.acier, 0, 0.09, 0));
  for (const z of [-DZ + 0.05, -1.15, 1.15, DZ - 0.05]) rampe.add(boite(0.16, HAUT, 0.16, M.acier, 0, HAUT / 2, z));
  const gR = new Mesh(new PlaneGeometry(LARGE, HAUT - 0.36), M.grillage(LARGE * 2.6, (HAUT - 0.36) * 5.2));
  gR.rotation.y = Math.PI / 2;
  gR.position.set(0, HAUT / 2, 0);
  rampe.add(gR);
  rampe.position.set(DX + 0.12, PONT, 0);
  caisse.add(rampe);
  // charnière et loquets de la rampe
  for (const z of [-DZ + 0.4, DZ - 0.4]) caisse.add(boite(0.3, 0.14, 0.5, M.chrome, DX + 0.12, PONT + 0.05, z));

  // feux arrière ovales dans leur boîtier noir
  for (const z of [DZ - 0.45, -DZ + 0.45]) {
    caisse.add(boite(0.2, 0.42, 0.62, M.acierMat, DX + 0.12, yL - 0.08, z));
    const f = new Mesh(new CylinderGeometry(0.15, 0.15, 0.05, 28), M.feu);
    f.rotation.z = Math.PI / 2;
    f.scale.set(1, 1, 1.9);
    f.position.set(DX + 0.24, yL - 0.08, z);
    caisse.add(f);
  }

  // ailes en tôle à larmes au-dessus des roues
  caisse.add(aile(M, 1), aile(M, -1));

  // timon en A, coupleur, chaînes, béquille
  const yT = yL - 0.05;
  const xc = -DX - 4.3;
  for (const z of [2.4, -2.4]) {
    const a = new Vector3(-DX + 0.1, yT, z), b = new Vector3(xc + 0.5, yT, 0);
    const l = a.distanceTo(b);
    const t = boite(l, 0.3, 0.22, M.acier);
    t.position.copy(a).add(b).multiplyScalar(0.5);
    t.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
    caisse.add(t);
  }
  caisse.add(boite(1.2, 0.3, 0.3, M.acier, xc + 0.6, yT, 0));
  const tete = new Mesh(new SphereGeometry(0.26, 20, 12), M.chrome);
  tete.scale.set(1.25, 0.75, 1);
  tete.position.set(xc - 0.05, yT + 0.02, 0);
  caisse.add(tete);
  const bequille = new Group();
  bequille.add(new Mesh(new CylinderGeometry(0.12, 0.12, 2.2, 16), M.acier));
  const pied = new Mesh(new CylinderGeometry(0.06, 0.06, 0.9, 10), M.chrome);
  pied.position.y = -1.2;
  const sabot = boite(0.5, 0.06, 0.5, M.acierMat, 0, -1.66, 0);
  const manivelle = boite(0.06, 0.06, 0.55, M.chrome, 0, 1.12, 0.25);
  bequille.add(pied, sabot, manivelle);
  bequille.position.set(-DX - 2.0, yT + 0.18, 1.55);
  caisse.add(bequille);

  // la bannière, attachée au grillage du côté qu'on voit
  if (banniere) {
    const L = 9.2, Hb = L * 560 / 2048;
    const b = new Mesh(new PlaneGeometry(L, Hb), new MeshStandardMaterial({ map: banniere, roughness: 0.55, metalness: 0 }));
    b.position.set(-0.9, PONT + 0.35 + (HAUT - 0.35) / 2 + 0.12, DZ + 0.11);
    b.name = 'banniere';
    caisse.add(b);
  }

  // roues jumelées (deux essieux)
  for (const x of ESSIEUX) {
    for (const z of [DZ + 0.42, -DZ - 0.42]) {
      const w = roue(M);
      w.position.set(x, R_PNEU, z);
      if (z < 0) w.rotation.y = Math.PI;
      roues.add(w);
    }
    roues.add(boite(0.16, 0.16, LARGE + 0.8, M.acierMat, x, R_PNEU, 0));
  }
  ombres(caisse);
  ombres(roues);
  // le grillage et la bannière ne font pas d'ombre trop dure
  caisse.traverse(m => { if (m.isMesh && m.material && m.material.transparent) m.castShadow = false; });
  return { caisse, roues };
}

// ---------- la charge (des objets de désencombrement) ----------
function sac(M, r, graine) {
  const g = new SphereGeometry(1, 28, 20);
  const p = g.attributes.position;
  const h = hasard(graine);
  const ph = [h() * 6, h() * 6, h() * 6, h() * 6];
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // bosses douces (ce qu'il y a dedans), fond posé à plat, col froncé tout en haut
    let k = 1 + 0.06 * Math.sin(v.x * 4 + ph[0]) * Math.sin(v.z * 3.5 + ph[1]) + 0.04 * Math.sin(v.y * 6 + ph[2] + v.x * 2);
    let x = v.x * k, y = v.y, z = v.z * k;
    if (y < -0.55) y = -0.55 - (y + 0.55) * 0.25;                  // le fond s'écrase
    if (v.y > 0.82) { const t = (v.y - 0.82) / 0.18; x *= 1 - 0.7 * t; z *= 1 - 0.7 * t; y += t * 0.1; }
    p.setXYZ(i, x, y * 0.86, z);
  }
  g.computeVertexNormals();
  const m = new Mesh(g, M.sac);
  const o = new Group();
  m.position.y = 0.62 * 0.86 + 0.02;
  o.add(m);
  // le nœud
  const noeud = new Mesh(new SphereGeometry(0.13, 12, 8), M.sac);
  noeud.scale.set(1, 0.8, 1);
  noeud.position.y = m.position.y + 0.95 * 0.86;
  o.add(noeud);
  o.scale.setScalar(r);
  o.rotation.y = h() * 6;
  return { o, h: r * (m.position.y + 0.95) };
}

function carton(M, w, h, d) {
  const o = new Group();
  const b = arrondi(w, h, d, 0.04, M.carton);
  b.position.y = h / 2;
  o.add(b);
  return { o, h };
}

function fauteuil(M, mat) {
  const o = new Group();
  const base = arrondi(2.6, 1.15, 2.6, 0.22, mat); base.position.set(0, 0.95, 0);
  const dos = arrondi(2.6, 1.7, 0.6, 0.22, mat); dos.position.set(0, 1.85, -1.0);
  const b1 = arrondi(0.55, 1.35, 2.6, 0.2, mat); b1.position.set(-1.05, 1.35, 0);
  const b2 = b1.clone(); b2.position.x = 1.05;
  const coussin = arrondi(1.55, 0.45, 1.9, 0.18, mat); coussin.position.set(0, 1.62, 0.25);
  o.add(base, dos, b1, b2, coussin);
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) o.add(boite(0.18, 0.4, 0.18, M.bois, x, 0.2, z));
  return { o, h: 2.7 };
}

function canape(M) {
  const o = new Group();
  const L = 6.2;
  const base = arrondi(L, 1.1, 2.7, 0.22, M.tissu2); base.position.set(0, 0.85, 0);
  const dos = arrondi(L, 1.5, 0.65, 0.24, M.tissu2); dos.position.set(0, 1.85, -1.02);
  const b1 = arrondi(0.6, 1.25, 2.7, 0.22, M.tissu2); b1.position.set(-L / 2 + 0.3, 1.3, 0);
  const b2 = b1.clone(); b2.position.x = L / 2 - 0.3;
  o.add(base, dos, b1, b2);
  for (const x of [-1.25, 1.25]) { const c = arrondi(2.4, 0.42, 1.95, 0.18, M.tissu2); c.position.set(x, 1.55, 0.25); o.add(c); }
  return { o, h: 2.6 };
}

function matelas(M) {
  const o = new Group();
  const m = arrondi(6.3, 0.8, 4.6, 0.25, M.matelas); m.position.y = 0.4;
  const bord = arrondi(6.36, 0.12, 4.66, 0.06, M.bordure); bord.position.y = 0.4;
  o.add(m, bord);
  return { o, h: 0.8 };
}

function armoire(M) {
  const o = new Group();
  const c = arrondi(3.2, 5.7, 1.8, 0.05, M.bois); c.position.y = 2.85;
  const corniche = arrondi(3.45, 0.22, 2.0, 0.04, M.bois); corniche.position.y = 5.75;
  const socle = boite(3.3, 0.3, 1.9, M.bois, 0, 0.15, 0);
  o.add(c, corniche, socle);
  for (const x of [-0.79, 0.79]) {
    const porte = boite(1.5, 4.6, 0.06, M.boisMi, x, 3.15, 0.92);
    const bouton = new Mesh(new SphereGeometry(0.07, 10, 8), M.chrome);
    bouton.position.set(x > 0 ? 0.16 : -0.16, 3.2, 0.98);
    o.add(porte, bouton);
  }
  const tiroir = boite(3.0, 0.62, 0.06, M.boisMi, 0, 0.62, 0.92);
  o.add(tiroir);
  return { o, h: 5.86 };
}

function commode(M) {
  const o = new Group();
  const c = arrondi(3.2, 2.9, 1.6, 0.06, M.bois); c.position.y = 1.45;
  o.add(c);
  for (let i = 0; i < 3; i++) {
    const t = boite(2.9, 0.78, 0.06, M.boisMi, 0, 0.55 + i * 0.9, 0.81);
    const p1 = boite(0.3, 0.07, 0.1, M.chrome, -0.7, 0.55 + i * 0.9, 0.86);
    const p2 = p1.clone(); p2.position.x = 0.7;
    o.add(t, p1, p2);
  }
  return { o, h: 2.9 };
}

function laveuse(M) {
  const o = new Group();
  const c = arrondi(2.3, 3.0, 2.2, 0.1, M.blanc); c.position.y = 1.5;
  const hublot = new Mesh(new CylinderGeometry(0.62, 0.62, 0.08, 32), M.vitre);
  hublot.rotation.x = Math.PI / 2; hublot.position.set(0, 1.35, 1.1);
  const anneau = new Mesh(new TorusGeometry(0.66, 0.07, 10, 32), M.chrome);
  anneau.position.set(0, 1.35, 1.12);
  const panneau = boite(2.1, 0.32, 0.05, M.noirPlastique, 0, 2.72, 1.1);
  o.add(c, hublot, anneau, panneau);
  return { o, h: 3.0 };
}

function poubelle(M) {
  const o = new Group();
  const c = new Mesh(new CylinderGeometry(0.95, 0.8, 2.8, 28), M.noirPlastique); c.position.y = 1.4;
  const couvercle = new Mesh(new CylinderGeometry(1.02, 1.02, 0.18, 28), M.noirPlastique); couvercle.position.y = 2.88;
  const poignee = boite(0.7, 0.1, 0.16, M.noirPlastique, 0, 3.02, 0);
  o.add(c, couvercle, poignee);
  return { o, h: 3.05 };
}

function pneus(M, n) {
  const o = new Group();
  for (let i = 0; i < n; i++) {
    const t = new Mesh(new TorusGeometry(0.85, 0.32, 14, 32), M.pneu);
    t.rotation.x = Math.PI / 2;
    t.position.set((i % 2) * 0.08, 0.3 + i * 0.6, 0);
    o.add(t);
  }
  return { o, h: 0.6 * n };
}

function planches(M, n, L) {
  const o = new Group();
  const h = hasard(n * 13);
  for (let i = 0; i < n; i++) {
    const p = boite(L, 0.16, 0.48, i % 2 ? M.boisClair : M.bois, (h() - 0.5) * 0.4, 0.08 + i * 0.16, (i - n / 2) * 0.5);
    p.rotation.y = (h() - 0.5) * 0.08;
    o.add(p);
  }
  return { o, h: n * 0.16 };
}

function tapis(M) {
  const o = new Group();
  const c = new Mesh(new CylinderGeometry(0.42, 0.42, 6.2, 20), M.tissu);
  c.rotation.z = Math.PI / 2; c.position.y = 0.42;
  o.add(c);
  return { o, h: 0.84 };
}

/* Les objets, rangés de l'avant vers l'arrière ; « l » = le niveau où l'objet arrive :
   0 = 1 meuble, 1 = ¼, 2 = ½, 3 = ¾, 4 = pleine. Positions dans la caisse (x : -8 à 8, z : -3.5 à 3.5). */
function construireCharge(M) {
  const L = [];
  const mettre = (obj, l, x, z, y = 0, ry = 0, rx = 0, rz = 0) => {
    const g = new Group();
    g.add(obj.o);
    g.position.set(x, PONT + y, z);
    g.rotation.set(rx, ry, rz);
    ombres(g);
    L.push({ g, l, y: PONT + y, haut: obj.h });
  };
  // 1 meuble : une grande armoire, dans le coin avant, portes vers nous (elle dépasse des côtés)
  mettre(armoire(M), 0, -6.3, 2.15, 0, 0);
  // ¼ : l'avant se remplit (dans chaque niveau, ce qui est en dessous ou à côté tombe d'abord : rien ne passe à travers)
  mettre(sac(M, 0.85, 11), 1, -4.15, -0.2, 0);
  mettre(fauteuil(M, M.tissu), 1, -6.3, -1.85, 0, 0.15);
  mettre(carton(M, 1.8, 1.6, 1.8), 1, -3.75, 1.55, 0, 0.1);
  mettre(carton(M, 1.5, 1.3, 1.5), 1, -3.75, 1.55, 1.6, -0.2);
  mettre(sac(M, 0.75, 12), 1, -6.25, -1.75, 1.8);
  // (Mobilo, 15 déc. : la remorque doit avoir l'air plus remplie à chaque niveau) un sac de plus, d'autres par-dessus
  mettre(sac(M, 0.7, 13), 1, -5.75, 0.2, 0);
  mettre(sac(M, 0.8, 14), 1, -4.1, -0.25, 1.25);
  mettre(carton(M, 1.3, 1.1, 1.3), 1, -3.75, 1.55, 2.9, 0.25);
  mettre(carton(M, 1.0, 0.9, 1.0), 1, -3.8, 1.5, 4.0, -0.2);
  mettre(carton(M, 1.3, 1.1, 1.2), 1, -4.1, -0.25, 2.45, 0.15);
  // ½ : le canapé, la poubelle, d'autres sacs et cartons
  mettre(canape(M), 2, -0.15, -1.85, 0, 0);
  mettre(sac(M, 0.95, 21), 2, 0.0, 0.2, 0);
  mettre(poubelle(M), 2, -1.7, 1.75, 0);
  mettre(carton(M, 1.2, 1.2, 1.2), 2, -1.7, 1.75, 3.05, 0.3);
  mettre(sac(M, 0.85, 22), 2, -2.0, -1.6, 1.7);
  mettre(carton(M, 1.6, 1.3, 1.5), 2, 0.0, -1.7, 1.76, -0.12);
  mettre(carton(M, 1.2, 1.0, 1.2), 2, 0.05, -1.75, 3.06, 0.3);
  mettre(sac(M, 0.8, 23), 2, 0.0, 0.2, 1.4);
  // ¾ : tout le plancher est couvert : la commode, la laveuse, un carton sur le canapé, puis l'arrière (pneus, cartons, sacs)
  mettre(commode(M), 3, 2.1, 1.75, 0, -0.08);
  mettre(laveuse(M), 3, 4.3, -1.95, 0, 0.12);
  mettre(carton(M, 1.2, 1.2, 1.2), 3, 1.4, -1.6, 1.76, 0.2);
  mettre(sac(M, 0.9, 32), 3, 4.7, 0.3, 0);
  mettre(sac(M, 1.0, 31), 3, 6.75, -0.3, 0);
  mettre(pneus(M, 3), 3, 6.6, 2.0, 0);
  mettre(carton(M, 1.7, 1.6, 1.7), 3, 6.8, -2.3, 0, -0.15);
  mettre(carton(M, 1.5, 1.3, 1.5), 3, 6.8, -2.3, 1.6, 0.2);
  mettre(sac(M, 0.72, 33), 3, 6.6, 2.0, 1.8);
  mettre(sac(M, 0.85, 35), 3, 6.75, -0.3, 1.5);
  mettre(carton(M, 1.3, 1.1, 1.3), 3, 6.8, -2.3, 2.9, -0.3);
  // pleine : on empile jusqu'en haut : le matelas couché par-dessus, les planches, le tapis roulé, un dernier sac sur les planches
  mettre(matelas(M), 4, 3.0, 0.0, 3.0, 0.05, 0, -0.03);
  mettre(planches(M, 5, 7.2), 4, 3.6, 1.2, 3.8, 0.06);
  mettre(tapis(M), 4, 3.6, -1.6, 3.8, 0.1);
  mettre(sac(M, 0.95, 34), 4, 1.6, 1.25, 4.6);
  // … et ça dépasse des côtés partout : des cartons et des sacs sur le matelas, sur les planches et sur les piles de l'avant
  mettre(carton(M, 1.3, 1.0, 1.0), 4, 2.0, -0.6, 3.8, 0.08);
  mettre(carton(M, 1.2, 1.0, 1.0), 4, 4.6, -0.6, 3.8, -0.1);
  mettre(sac(M, 1.0, 36), 4, 4.5, 1.3, 4.6);
  mettre(sac(M, 0.6, 37), 4, -3.8, 1.5, 4.9);
  mettre(sac(M, 0.85, 38), 4, -6.3, -1.8, 2.9);
  mettre(sac(M, 0.9, 39), 4, -1.7, 1.75, 4.25);
  mettre(sac(M, 0.8, 41), 4, -2.0, -1.6, 2.95);
  mettre(sac(M, 0.8, 42), 4, 6.8, -2.3, 4.0);
  return L;
}

// ---------- la scène ----------
const facile = {
  sortie: t => 1 - Math.pow(1 - t, 3),
  chute: t => t * t,
  entree: t => t * t * t
};

// La couleur unie derrière la remorque (celle de la vitrine), pour le fond du canevas
function couleurDuFond(el) {
  for (let e = el && el.parentElement; e && e !== document.body; e = e.parentElement) {
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)/.exec(getComputedStyle(e).backgroundColor || '');
    if (!m) return null;
    const a = m[4] == null ? 1 : parseFloat(m[4]) / (m[5] ? 100 : 1);
    if (a === 0) continue;
    return a >= 0.999 ? new Color().setRGB(m[1] / 255, m[2] / 255, m[3] / 255, SRGBColorSpace) : null;
  }
  return null;
}

export async function monter(rig, opts = {}) {
  const reduit = !!opts.reduit;
  const canvas = document.createElement('canvas');
  canvas.className = 'rig__3d';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (_) { return null; }
  rig.appendChild(canvas);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Fond opaque, de la couleur de la vitrine : l'image d'attente (le même rendu) reste dessous pendant le fondu
  // sans que les ombres et la lueur comptent deux fois. Fond introuvable ou transparent : canevas transparent.
  const fond = couleurDuFond(rig);
  renderer.setClearColor(fond || 0x000000, fond ? 1 : 0);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const M = materiaux();
  const banniere = await texBanniere(document.querySelector('svg.logo')).catch(() => null);
  const { caisse, roues } = construireRemorque(M, banniere);
  const tout = new Group();
  tout.position.x = 2.1;                         // le timon dépasse à l'avant : on recentre la remorque entière
  tout.add(caisse, roues);
  const charge = construireCharge(M);
  charge.forEach(c => { c.g.visible = false; caisse.add(c.g); });
  scene.add(tout);

  // sol : ombre portée + lueur douce
  const sol = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ opacity: 0.5 }));
  sol.rotation.x = -Math.PI / 2;
  sol.receiveShadow = true;
  scene.add(sol);
  const lueur = new Mesh(new PlaneGeometry(34, 18), new MeshBasicMaterial({ map: texLueur(), color: 0x9BD88A, transparent: true, opacity: 0.11, blending: AdditiveBlending, depthWrite: false }));
  lueur.rotation.x = -Math.PI / 2;
  lueur.position.set(0, 0.01, 0);
  scene.add(lueur);

  // lumières : une principale (avec ombre), un contre-jour vert pâle qui dessine les arêtes, un peu de ciel
  const cle = new DirectionalLight(0xFFF3E4, 2.4);
  cle.position.set(-9, 20, 15);
  cle.castShadow = true;
  cle.shadow.mapSize.set(2048, 2048);
  Object.assign(cle.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 60 });
  cle.shadow.bias = -0.0004;
  cle.shadow.normalBias = 0.02;
  cle.shadow.radius = 3;
  const contre = new DirectionalLight(0xB9F5A2, 1.5);
  contre.position.set(10, 9, -16);
  const ciel = new HemisphereLight(0xE6F0E8, 0x0E1B13, 0.55);
  scene.add(cle, contre, ciel);

  const camera = new PerspectiveCamera(17, 2, 1, 300);
  // Shaders compilés avant la première image, sans bloquer la page quand le navigateur le permet
  // (KHR_parallel_shader_compile) ; rien n'est encore observé ni dessiné pendant ce temps.
  try { await renderer.compileAsync(scene, camera); } catch (_) { }
  const vue = { az: 0.36, el: 0.37, cible: new Vector3(0, 2.6, 0), d: 40, ...(opts.vue || {}) };
  const cadre = { x0: 0.03, x1: 0.97, y0: 0.05, y1: 0.975, ...(opts.cadre || {}) };   // où mettre la remorque dans le canevas (0 = en haut)
  const coins = [];
  for (const x of [-DX - 0.15, DX + 0.3]) {
    for (const z of [-DZ - 0.1, DZ + 0.1]) coins.push(new Vector3(x + 2.1, PONT + HAUT + 0.05, z));
    for (const z of [-DZ - 0.9, DZ + 0.9]) coins.push(new Vector3(x + 2.1, 0, z));
  }
  for (const z of [-0.35, 0.35]) for (const y of [0, 1.8]) coins.push(new Vector3(-DX - 4.65 + 2.1, y, z));
  for (const [x, z] of [[-7.95, 3.2], [-4.6, 3.2], [-4.6, 1.15], [-7.95, 1.15]]) coins.push(new Vector3(x + 2.1, PONT + 5.95, z));
  const placerCamera = () => {
    const c = Math.cos(vue.el);
    camera.position.set(vue.cible.x + Math.sin(vue.az) * c * vue.d, vue.cible.y + Math.sin(vue.el) * vue.d, vue.cible.z + Math.cos(vue.az) * c * vue.d);
    camera.lookAt(vue.cible);
    camera.updateMatrixWorld();
  };
  // cadrage : on règle la distance et le point visé pour que la remorque remplisse le cadre voulu
  const cadrer = () => {
    const p = new Vector3();
    const droite = new Vector3(), haut = new Vector3();
    for (let k = 0; k < 8; k++) {
      placerCamera();
      let a = 1, b = -1, c = 1, d = -1;
      for (const q of coins) { p.copy(q).project(camera); a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }
      const vx0 = cadre.x0 * 2 - 1, vx1 = cadre.x1 * 2 - 1, vy0 = 1 - cadre.y1 * 2, vy1 = 1 - cadre.y0 * 2;
      const f = Math.max((b - a) / (vx1 - vx0), (d - c) / (vy1 - vy0));
      vue.d *= f;
      const dx = ((a + b) / 2 - (vx0 + vx1) / 2) / 2, dy = ((c + d) / 2 - (vy0 + vy1) / 2) / 2;
      camera.matrixWorld.extractBasis(droite, haut, p);
      const h = 2 * Math.tan(camera.fov * Math.PI / 360) * vue.d;
      vue.cible.addScaledVector(droite, dx * h * camera.aspect).addScaledVector(haut, dy * h);
    }
    placerCamera();
  };

  // ---------- rendu sur demande ----------
  let largeur = 0, hauteur = 0, raf = 0, vivant = true, montree = false;
  const anims = new Set();
  const rendre = () => { if (!raf && vivant) raf = requestAnimationFrame(image); };
  const image = t => {
    raf = 0;
    if (!vivant) return;
    anims.forEach(a => {
      if (a.debut == null) a.debut = t + (a.delai || 0);
      const p = Math.min(1, Math.max(0, (t - a.debut) / a.duree));
      if (t >= a.debut) a.pas(a.facile ? a.facile(p) : p);
      if (p >= 1) { anims.delete(a); if (a.fin) a.fin(); }
    });
    if (largeur && hauteur) {
      renderer.render(scene, camera);
      // la première vraie image est dessinée : la page peut faire venir le canevas en fondu
      if (!montree) { montree = true; if (opts.pret) opts.pret(); }
    }
    if (anims.size) rendre();
  };
  const animer = a => { anims.add(a); rendre(); };
  const taille = () => {
    const w = Math.round(rig.clientWidth), h = Math.round(rig.clientHeight);
    if (!w || !h || (w === largeur && h === hauteur)) return;
    largeur = w; hauteur = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    vue.cible.set(0, 2.6, 0); vue.d = 55;
    cadrer();
    rendre();
  };
  const ro = new ResizeObserver(taille);
  ro.observe(rig);

  // ---------- tourner la remorque du doigt ou de la souris ----------
  const LIMITE = 0.35;
  let tire = null;
  canvas.addEventListener('pointerdown', e => { tire = { x: e.clientX, r: tout.rotation.y }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-tire'); });
  canvas.addEventListener('pointermove', e => {
    if (!tire) return;
    tout.rotation.y = Math.max(-LIMITE, Math.min(LIMITE, tire.r + (e.clientX - tire.x) * 0.006));
    rendre();
  });
  const lacher = () => { tire = null; canvas.classList.remove('is-tire'); };
  canvas.addEventListener('pointerup', lacher);
  canvas.addEventListener('pointercancel', lacher);

  // ---------- remplir ----------
  let niveauActuel = -2;
  const sautiller = () => {
    if (reduit) return;
    animer({ duree: 520, pas: p => { caisse.position.y = -Math.sin(p * Math.PI) * 0.07 * (1 - p * 0.4); } , fin: () => { caisse.position.y = 0; } });
  };
  /* Chaque objet a un état : absent, attend (son tour de tomber n'est pas venu : il reste caché),
     tombe, la, part. Tous tombent de la même hauteur, dans l'ordre de la liste (ceux du dessous
     d'abord) : un objet posé sur un autre reste donc toujours au-dessus de lui pendant la chute.
     Le départ ne dépasse jamais le haut du cadre (le dessus de l'armoire). */
  const CHUTE = 2.1, PAS = 55, DUREE = 430;
  const PLAFOND = PONT + 6.1;
  charge.forEach(c => { c.etat = 'absent'; });
  const niveau = (L, anime) => {
    if (L === niveauActuel) return;
    const avant = niveauActuel;
    niveauActuel = L;
    const bouge = anime && !reduit && avant > -2;
    let k = 0, j = 0, dernier = 0;
    charge.forEach(c => {
      const veut = c.l <= L;
      if (veut) {
        if (c.etat === 'la' || c.etat === 'tombe' || c.etat === 'attend') return;
        if (c.anim) anims.delete(c.anim);
        c.anim = null;
        c.g.scale.set(1, 1, 1);
        if (!bouge) { c.g.visible = true; c.g.position.y = c.y; c.etat = 'la'; return; }
        c.g.visible = false;
        c.g.position.y = c.y;
        c.etat = 'attend';
        const delai = k++ * PAS;
        const haut = Math.max(0.5, Math.min(CHUTE, PLAFOND - c.haut - c.y));
        dernier = Math.max(dernier, delai + DUREE);
        c.anim = { delai, duree: DUREE, pas: q => {
          if (c.etat === 'attend') { c.etat = 'tombe'; c.g.visible = true; }
          const s = q < 0.3 ? 0.6 + 0.4 * facile.sortie(q / 0.3) : 1;   // il apparaît petit, puis prend sa taille
          c.g.scale.set(s, s, s);
          c.g.position.y = c.y + haut * (1 - facile.chute(q));
        }, fin: () => {
          c.g.position.y = c.y;
          c.g.scale.set(1, 1, 1);
          c.etat = 'la';
          c.anim = { duree: 220, pas: p => { const s = Math.sin(p * Math.PI); c.g.scale.set(1 + s * 0.035, 1 - s * 0.07, 1 + s * 0.035); }, fin: () => { c.g.scale.set(1, 1, 1); c.anim = null; } };
          animer(c.anim);
        } };
        animer(c.anim);
      } else {
        if (c.etat === 'absent' || c.etat === 'part') return;
        if (c.anim) anims.delete(c.anim);
        c.anim = null;
        if (!bouge || c.etat === 'attend') { c.g.visible = false; c.g.position.y = c.y; c.g.scale.set(1, 1, 1); c.etat = 'absent'; return; }
        c.etat = 'part';
        const y0 = c.g.position.y, s0 = c.g.scale.x;
        const delai = (j++ % 8) * 30;
        c.anim = { delai, duree: 300, facile: facile.entree, pas: p => { c.g.position.y = y0 + p * 1.2; const s = Math.max(0.001, s0 * (1 - p)); c.g.scale.set(s, s, s); }, fin: () => { c.g.visible = false; c.etat = 'absent'; c.anim = null; c.g.position.y = c.y; c.g.scale.set(1, 1, 1); } };
        animer(c.anim);
      }
    });
    if (bouge && L > avant && k) setTimeout(sautiller, dernier);
    rendre();
  };

  // arrivée : la remorque pivote doucement jusqu'à sa place (sauf si son image était déjà là : rien ne doit bouger)
  taille();
  niveau(opts.niveau == null ? 2 : opts.niveau, false);
  if (!reduit && opts.arrivee !== false) {
    tout.rotation.y = -0.24;
    animer({ duree: 1300, facile: facile.sortie, pas: p => { if (!tire) tout.rotation.y = -0.24 * (1 - p); } });
  }
  rendre();

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); detruire(); if (opts.perdu) opts.perdu(); });
  const detruire = () => {
    vivant = false;
    ro.disconnect();
    cancelAnimationFrame(raf);
    renderer.dispose();
    canvas.remove();
  };
  return { niveau, detruire, rendre, get canvas() { return canvas; } };
}

window.MobiloRemorque3D = { monter };
