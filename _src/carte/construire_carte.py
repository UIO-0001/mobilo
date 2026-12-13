#!/usr/bin/env python3
"""La carte « On va partout » de l'accueil : fabrique _src/gabarits/carte-zones.html.

- L'eau (rivière des Outaouais, Gatineau, Rideau, du Lièvre, grands lacs) : CanVec 1/50 000 de Ressources naturelles
  Canada (service WMS https://maps.geogratis.gc.ca/wms/canvec_en, couche waterbody_50k), Licence du gouvernement
  ouvert – Canada. Le masque d'eau (4 tuiles PNG assemblées, voir LISEZMOI.md) est tracé en contours lissés.
- Les villes : coordonnées de la Base de données toponymiques du Canada (geogratis), sauf Ottawa (centre-ville) et
  Nepean (Centrepointe), placés au cœur de ce que les gens appellent ainsi.
- Les trajets des camions : des courbes douces qui passent par les vrais ponts (Champlain, du Portage,
  Macdonald-Cartier) ; le script vérifie qu'aucun trajet ne traverse la rivière des Outaouais ailleurs.

- La petite carte « longue distance » (Québec et Ontario) : Natural Earth 1/50 000 000, domaine public
  (ne_50m_admin_1_states_provinces_lakes.geojson), dans _src/gabarits/carte-loin.html.

Utilisation : python3 _src/carte/construire_carte.py /chemin/masque-eau.npy [/chemin/ne_50m_admin_1_states_provinces_lakes.geojson]
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from skimage import measure, morphology
from skimage.filters import gaussian

ICI = Path(__file__).resolve().parent
SORTIE = ICI.parent / 'gabarits' / 'carte-zones.html'

# Le masque couvre ce rectangle (degrés), 5860 × 4260 pixels.
LON0, LON1, LAT0, LAT1 = -76.05, -75.15, 45.22, 45.68
COS = math.cos(math.radians(45.45))


def X(lon):
    return (lon - LON0) * 1000 * COS


def Y(lat):
    return (LAT1 - lat) * 1000


# Ce que montre la carte (ordi et tablette) ; le téléphone en garde le milieu, plus haut que large.
VUE = dict(o=-75.98, e=-75.22, s=45.29, n=45.63)
VUE_TEL = dict(o=-75.95, e=-75.38)
VB = (X(VUE['o']), Y(VUE['n']), X(VUE['e']) - X(VUE['o']), Y(VUE['s']) - Y(VUE['n']))

LIEUX = {
    # clé: (nom, lat, lon, côté de l'étiquette, principal)
    'aylmer': ('Aylmer', 45.3972, -75.8403, 'n', False),
    'hull': ('Hull', 45.4444, -75.7417, 'o', False),
    'gatineau': ('Gatineau', 45.4833, -75.6500, 'n', True),
    'chelsea': ('Chelsea', 45.5040, -75.7959, 'o', False),
    'cantley': ('Cantley', 45.5510, -75.7834, 'e', False),
    'buckingham': ('Buckingham', 45.5875, -75.4097, 'e', False),   # sur un téléphone : à gauche (TEL)
    'kanata': ('Kanata', 45.3291, -75.9015, 's', False),
    'nepean': ('Nepean', 45.3436, -75.7594, 's', False),
    'ottawa': ('Ottawa', 45.4175, -75.6925, 's', True),
    'orleans': ('Orléans', 45.4728, -75.5217, 's', False),
    'rockland': ('Rockland', 45.5458, -75.2923, 's', False),
}
# Les ponts sur la rivière des Outaouais (Base de données toponymiques ; deux points, un sur chaque rive).
PONTS = {
    'champlain': [(45.4113, -75.7620), (45.3978, -75.7572)],
    'portage': [(45.4268, -75.7160), (45.4198, -75.7125)],
    'macdonald': [(45.4415, -75.7068), (45.4335, -75.6990)],
    # et sur la rivière Gatineau
    'alonzo-wright': [(45.4871, -75.7487)],
    'lady-aberdeen': [(45.4569, -75.7008)],
    # et sur le ruisseau de la Brasserie, à Hull (boulevard des Allumettières)
    'allumettieres': [(45.4445, -75.7228)],
}

L = LIEUX


def p(k):
    return (L[k][1], L[k][2])


# Les camions : chacun fait sa boucle, d'un endroit à l'autre (points de passage en lat, lon).
CAMIONS = {
    'a': [
        [p('aylmer'), (45.4030, -75.7950), *PONTS['champlain'], (45.3745, -75.7700), (45.3400, -75.8300), p('kanata')],
        [p('kanata'), (45.3360, -75.8300), p('nepean')],
        [p('nepean'), (45.3700, -75.7620), *PONTS['champlain'][::-1], (45.4280, -75.7560), p('hull')],
        [p('hull'), (45.4300, -75.7900), (45.4110, -75.8200), p('aylmer')],
    ],
    'b': [
        [p('ottawa'), (45.4320, -75.6400), (45.4520, -75.5750), p('orleans')],
        [p('orleans'), (45.4950, -75.4400), (45.5100, -75.3600), (45.5320, -75.3000), p('rockland')],
        [p('rockland'), (45.4900, -75.3600), (45.4400, -75.4900), (45.4100, -75.6000), p('ottawa')],
        [p('ottawa'), *PONTS['portage'][::-1], (45.4350, -75.7300), p('hull')],
        [p('hull'), (45.4460, -75.7150), *PONTS['lady-aberdeen'], (45.4700, -75.6800), p('gatineau')],
        [p('gatineau'), (45.4700, -75.6800), *PONTS['lady-aberdeen'], (45.4480, -75.7080), *PONTS['macdonald'], p('ottawa')],
    ],
    'c': [
        [p('buckingham'), (45.5850, -75.5500), (45.5700, -75.7000), p('cantley')],
        [p('cantley'), (45.5250, -75.7550), (45.4950, -75.7350), p('chelsea')],
        [p('chelsea'), (45.4930, -75.7700), *PONTS['alonzo-wright'], (45.4850, -75.7100), p('gatineau')],
        [p('gatineau'), (45.5050, -75.5500), (45.5400, -75.4550), (45.5800, -75.4350), p('buckingham')],
    ],
}
DEPART = {'a': 0, 'b': 3, 'c': 0}
# Un camion Mobilo vu de haut, l'avant vers la droite (le script le tourne avec la route) : la caisse verte avec les
# quatre traits du logo sur le toit, la cabine plus claire, son pare-brise et ses rétroviseurs.
CAMION_DE_HAUT = ('<svg viewBox="0 0 40 18" focusable="false">'
                  '<rect x=".5" y=".5" width="27.6" height="17" rx="2.4" fill="#2C6035" stroke="#fff"/>'
                  '<path d="M4.2 4.6h19.4M6.4 7.6h17.2M8.6 10.5h15M10.8 13.4h12.8" stroke="#fff" stroke-opacity=".55" stroke-width="1.15" stroke-linecap="round"/>'
                  '<path d="M29 2.6h6.2a4.3 4.3 0 0 1 4.3 4.3v4.2a4.3 4.3 0 0 1-4.3 4.3H29z" fill="#4A8551" stroke="#fff"/>'
                  '<rect x="34.6" y="4.5" width="2.7" height="9" rx="1.2" fill="#D9EADC"/>'
                  '<rect x="32.4" y=".9" width="2.4" height="2.2" rx=".7" fill="#2C6035" stroke="#fff" stroke-width=".6"/>'
                  '<rect x="32.4" y="14.9" width="2.4" height="2.2" rx=".7" fill="#2C6035" stroke="#fff" stroke-width=".6"/>'
                  '</svg>')
TEL = {'buckingham': 'o', 'hull': 'n'}   # sur un téléphone, ces étiquettes changent de côté   # la boucle de chaque camion commence à ce trajet


def lire_masque(chemin):
    m = np.load(chemin).astype(np.float32)
    h, w = m.shape
    m = m[: h // 2 * 2, : w // 2 * 2].reshape(h // 2, 2, w // 2, 2).mean(axis=(1, 3))
    return m, (w, h)


def vers_xy(rc, taille):
    """(rangée, colonne) du masque réduit de moitié → coordonnées de la carte."""
    w, h = taille
    u = 2 * rc[:, 1] + 1
    v = 2 * rc[:, 0] + 1
    lon = LON0 + u / w * (LON1 - LON0)
    lat = LAT1 - v / h * (LAT1 - LAT0)
    return np.stack([X(lon), Y(lat)], axis=1)


def tracer_eau(chemin):
    m, taille = lire_masque(chemin)
    w, h = taille
    # on ne garde que la vue (plus une marge) : les contours se ferment hors de la vue
    def col(lon):
        return int((lon - LON0) / (LON1 - LON0) * w / 2)

    def lig(lat):
        return int((LAT1 - lat) / (LAT1 - LAT0) * h / 2)
    r0, r1 = lig(VUE['n'] + .012), lig(VUE['s'] - .012)
    c0, c1 = col(VUE['o'] - .015), col(VUE['e'] + .015)
    eau = m[r0:r1, c0:c1] >= .3
    eau = morphology.remove_small_objects(eau, max_size=1100, connectivity=2)
    eau = morphology.remove_small_holes(eau, max_size=700)
    lisse = gaussian(eau.astype(np.float32), sigma=1.3)
    lisse = np.pad(lisse, 2)
    chemins = []
    for c in measure.find_contours(lisse, .5):
        c = measure.approximate_polygon(c, tolerance=1.6)
        if len(c) < 4:
            continue
        c = c - 2 + np.array([r0, c0])
        xy = vers_xy(c, taille)
        chemins.append(xy)
    return chemins, (m >= .3), (r0, c0)


def d_relatif(xy, fermer=True):
    pts = np.round(xy * 10).astype(int)
    out = ['M%s,%s' % (fmt(pts[0][0]), fmt(pts[0][1]))]
    prec = pts[0]
    parts = []
    for q in pts[1:]:
        dx, dy = q - prec
        if dx == 0 and dy == 0:
            continue
        parts.append(sgn(fmt(dx)) + sgn(fmt(dy)))
        prec = q
    out.append('l' + ''.join(parts).lstrip())
    if fermer:
        out.append('z')
    return ''.join(out)


def fmt(n):
    s = ('%.1f' % (n / 10)).rstrip('0').rstrip('.')
    if s.startswith('0.'):
        s = s[1:]
    elif s.startswith('-0.'):
        s = '-' + s[2:]
    return s or '0'


def sgn(s):
    return s if s.startswith('-') else ' ' + s


def catmull(pts, pas=16):
    """Courbe douce qui passe par tous les points (Catmull-Rom centripète simplifiée) → liste de points."""
    pts = [np.array(q, dtype=float) for q in pts]
    ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for k in range(pas):
            t = k / pas
            t2, t3 = t * t, t * t * t
            out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(pts[-1])
    return np.array(out)


def bezier_d(pts):
    """Les mêmes points en courbes de Bézier (une par segment), pour un chemin SVG léger."""
    pts = [np.array(q, dtype=float) for q in pts]
    ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    d = 'M%.1f,%.1f' % tuple(pts[0])
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        c1 = p1 + (p2 - p0) / 6
        c2 = p2 - (p3 - p1) / 6
        d += 'C%.1f,%.1f %.1f,%.1f %.1f,%.1f' % (*c1, *c2, *p2)
    return d


def verifier_trajet(cle, i, pts_xy, eau, taille):
    """Aucun trajet ne traverse une étendue d'eau large de plus de 300 m, sauf sur un pont."""
    w, h = taille
    courbe = catmull(pts_xy, pas=60)
    ponts = [np.array([X(lo), Y(la)]) for v in PONTS.values() for (la, lo) in v]
    run, run_debut, erreurs = 0.0, None, []
    for k in range(1, len(courbe)):
        a, b = courbe[k - 1], courbe[k]
        lon = LON0 + b[0] / (1000 * COS)
        lat = LAT1 - b[1] / 1000
        c = int((lon - LON0) / (LON1 - LON0) * w / 2)
        r = int((LAT1 - lat) / (LAT1 - LAT0) * h / 2)
        mouille = bool(eau[r, c])
        if mouille:
            run += float(np.linalg.norm(b - a))
            if run_debut is None:
                run_debut = b
        else:
            if run > 2.7:   # 1 unité = 111 m
                pres = min(np.linalg.norm(run_debut - q) for q in ponts)
                if pres > 6:
                    erreurs.append('%s/%d : %.0f m d’eau traversés hors d’un pont près de (%.4f, %.4f)' % (cle, i, run * 111, lat, lon))
            run, run_debut = 0.0, None
    return erreurs


def ligne_riviere(eau, taille, lon_a, lon_b, lat_n, lat_s):
    """Le milieu de la rivière entre deux longitudes (pour écrire son nom sur l'eau)."""
    w, h = taille
    pts = []
    for lon in np.linspace(lon_a, lon_b, 24):
        c = int((lon - LON0) / (LON1 - LON0) * w / 2)
        r0 = int((LAT1 - lat_n) / (LAT1 - LAT0) * h / 2)
        r1 = int((LAT1 - lat_s) / (LAT1 - LAT0) * h / 2)
        col = eau[r0:r1, c].astype(np.int8)
        if not col.any():
            continue
        # la plus longue suite de pixels d'eau de la colonne : le lit de la rivière (pas un lac voisin)
        bords = np.diff(np.concatenate([[0], col, [0]]))
        debuts, fins = np.nonzero(bords == 1)[0], np.nonzero(bords == -1)[0]
        k = int(np.argmax(fins - debuts))
        mid = (debuts[k] + fins[k] - 1) / 2 + r0
        lat = LAT1 - (2 * mid + 1) / h * (LAT1 - LAT0)
        pts.append((X(lon), Y(lat)))
    pts = np.array(pts)
    # lissage fort : une moyenne glissante, puis 6 points
    k = 5
    lis = np.array([pts[max(0, i - k): i + k + 1].mean(axis=0) for i in range(len(pts))])
    idx = np.linspace(0, len(lis) - 1, 6).round().astype(int)
    return bezier_d([lis[i] for i in idx])


def pct(x, y):
    return (x - VB[0]) / VB[2] * 100, (y - VB[1]) / VB[3] * 100


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    chemins, eau, _ = tracer_eau(sys.argv[1])
    taille = (5860, 4260)
    d_eau = ''.join(d_relatif(c) for c in chemins)

    erreurs = []
    trajets_svg = []
    for cle, legs in CAMIONS.items():
        for i, leg in enumerate(legs):
            xy = [(X(lo), Y(la)) for (la, lo) in leg]
            erreurs += verifier_trajet(cle, i, xy, eau, taille)
            trajets_svg.append('<path class="zmap__leg" data-camion="%s" data-i="%d" data-de="%s" data-a="%s" d="%s"/>' % (
                cle, i, cle_lieu(leg[0]), cle_lieu(leg[-1]), bezier_d(xy)))
    if erreurs:
        raise SystemExit('Trajets à revoir :\n' + '\n'.join(erreurs))

    riv = ligne_riviere(eau, taille, -75.640, -75.445, 45.53, 45.44)
    km10 = 10 / 0.111 / VB[2]   # 10 km, en part de la largeur de la carte

    lieux = []
    for k, (nom, la, lo, cote, principal) in LIEUX.items():
        px, py = pct(X(lo), Y(la))
        lieux.append('<li class="zmap__lieu%s" data-lieu="%s" data-cote="%s"%s style="--x:%.2f%%;--y:%.2f%%"><i></i><span>%s</span></li>' % (
            ' is-main' if principal else '', k, cote, (' data-tel="%s"' % TEL[k]) if k in TEL else '', px, py, nom))

    def prov(cls, la, lo, fr, en):
        px, py = pct(X(lo), Y(la))
        return '<span class="zmap__prov zmap__prov--%s" style="--x:%.2f%%;--y:%.2f%%" data-en="%s">%s</span>' % (cls, px, py, en, fr)

    tel_l = (X(VUE_TEL['o']) - VB[0]) / VB[2]
    tel_w = (X(VUE_TEL['e']) - X(VUE_TEL['o'])) / VB[2]
    camions = ''.join('<span class="zmap__camion" data-camion="%s" data-depart="%d">%s</span>' % (c, DEPART[c], CAMION_DE_HAUT) for c in CAMIONS)

    html = f'''<!-- Fabriqué par _src/carte/construire_carte.py : ne pas modifier à la main. -->
<figure class="zmap" data-zmap style="--km10:{km10:.4f};--tel-l:{tel_l:.4f};--tel-w:{tel_w:.4f};--ratio:{VB[2]:.1f} / {VB[3]:.1f};--ratio-tel:{VB[2] * tel_w:.1f} / {VB[3]:.1f}">
  <div class="zmap__cadre">
    <div class="zmap__plan">
      <svg class="zmap__geo" viewBox="{VB[0]:.1f} {VB[1]:.1f} {VB[2]:.1f} {VB[3]:.1f}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path class="zmap__eau" fill-rule="evenodd" d="{d_eau}"/>
        <path id="zmap-riv" class="zmap__rivligne" d="{riv}"/>
        <text class="zmap__riv" dy=".34em"><textPath href="#zmap-riv" startOffset="50%" text-anchor="middle" data-en="Ottawa River">Rivière des Outaouais</textPath></text>
        <g class="zmap__legs">{''.join(trajets_svg)}</g>
      </svg>
      {prov('qc', 45.606, -75.595, 'Québec', 'Quebec')}
      {prov('on', 45.338, -75.470, 'Ontario', 'Ontario')}
      <ul class="zmap__lieux" aria-hidden="true">{''.join(lieux)}</ul>
      {camions}
    </div>
    <span class="zmap__echelle" aria-hidden="true"><i></i>10&nbsp;km</span>
  </div>
  <figcaption class="sr-only" data-en="Map of the area we serve, on both sides of the Ottawa River: Aylmer, Hull, Gatineau, Chelsea, Cantley, Masson-Angers, Buckingham, L’Ange-Gardien, Kanata, Nepean, Ottawa, Gloucester, Orléans, Rockland and Embrun.">Carte des zones desservies, des deux côtés de la rivière des Outaouais&nbsp;: Aylmer, Hull, Gatineau, Chelsea, Cantley, Masson-Angers, Buckingham, L’Ange-Gardien, Kanata, Nepean, Ottawa, Gloucester, Orléans, Rockland et Embrun.</figcaption>
</figure>
<p class="zmap__credit"><span data-en="Map: Natural Resources Canada (CanVec), Open Government Licence – Canada.">Carte&nbsp;: Ressources naturelles Canada (CanVec), Licence du gouvernement ouvert – Canada.</span></p>
'''
    SORTIE.write_text(html, encoding='utf-8')
    print('écrit', SORTIE, len(html), 'octets ; eau', len(d_eau), 'octets,', len(chemins), 'contours')
    if len(sys.argv) > 2:
        loin = carte_loin(sys.argv[2])
        (ICI.parent / 'gabarits' / 'carte-loin.html').write_text(
            '<!-- Fabriqué par _src/carte/construire_carte.py : ne pas modifier à la main. -->\n' + loin + '\n', encoding='utf-8')
        print('écrit carte-loin.html', len(loin), 'octets')


def carte_loin(chemin):
    """Le Québec et l'Ontario en petit (projection sinusoïdale centrée sur 80° O), avec Gatineau–Ottawa."""
    d = json.load(open(chemin, encoding='utf-8'))
    LON_C = -80.0

    def proj(lon, lat):
        return ((lon - LON_C) * math.cos(math.radians(lat)), -lat)
    formes = {}
    for f in d['features']:
        nom = f['properties'].get('name')
        if nom not in ('Québec', 'Ontario'):
            continue
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        anneaux = []
        for poly in polys:
            for r in poly[:1]:          # le contour extérieur seulement
                xy = np.array([proj(lo, la) for lo, la in r])
                aire = 0.5 * abs(np.dot(xy[:, 0], np.roll(xy[:, 1], 1)) - np.dot(xy[:, 1], np.roll(xy[:, 0], 1)))
                if aire < 1.2:          # les petites îles disparaissent à cette taille
                    continue
                anneaux.append(measure.approximate_polygon(xy, tolerance=.12))
        formes[nom] = anneaux
    tous = np.concatenate([a for v in formes.values() for a in v])
    x0, y0 = tous.min(axis=0)
    x1, y1 = tous.max(axis=0)
    marge = .6
    vb = (x0 - marge, y0 - marge, x1 - x0 + 2 * marge, y1 - y0 + 2 * marge)
    k = 10   # une décimale suffit : on multiplie par 10

    def d_poly(anneaux):
        out = ''
        for a in anneaux:
            pts = np.round((a - [vb[0], vb[1]]) * k).astype(int)
            out += 'M' + ' '.join('%d,%d' % (x, y) for x, y in pts) + 'z'
        return out
    gx, gy = proj(-75.70, 45.45)
    gx, gy = (gx - vb[0]) * k, (gy - vb[1]) * k
    w, h = vb[2] * k, vb[3] * k
    return (f'<svg class="loin__carte" viewBox="0 0 {w:.0f} {h:.0f}" aria-hidden="true" focusable="false">'
            f'<path class="loin__on" d="{d_poly(formes["Ontario"])}"/>'
            f'<path class="loin__qc" d="{d_poly(formes["Québec"])}"/>'
            f'<circle class="loin__halo" cx="{gx:.0f}" cy="{gy:.0f}" r="27"/>'
            f'<circle class="loin__point" cx="{gx:.0f}" cy="{gy:.0f}" r="12"/></svg>')


def cle_lieu(pt):
    for k, v in LIEUX.items():
        if abs(v[1] - pt[0]) < 1e-6 and abs(v[2] - pt[1]) < 1e-6:
            return k
    return ''


if __name__ == '__main__':
    main()
