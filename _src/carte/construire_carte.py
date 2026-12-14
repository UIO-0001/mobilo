#!/usr/bin/env python3
"""La carte « On va partout » de l'accueil : fabrique _src/gabarits/carte-zones.html.

- L'eau (rivière des Outaouais, Gatineau, Rideau, du Lièvre, grands lacs) : CanVec 1/50 000 de Ressources naturelles
  Canada (service WMS https://maps.geogratis.gc.ca/wms/canvec_en, couche waterbody_50k), Licence du gouvernement
  ouvert – Canada. Le masque d'eau (4 tuiles PNG assemblées, voir LISEZMOI.md) est tracé en contours lissés.
- Les villes : coordonnées de la Base de données toponymiques du Canada (geogratis), sauf Ottawa (centre-ville) et
  Nepean (Centrepointe), placés au cœur de ce que les gens appellent ainsi.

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


TEL = {'buckingham': 'o', 'hull': 'n'}   # sur un téléphone, ces étiquettes changent de côté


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

    html = f'''<!-- Fabriqué par _src/carte/construire_carte.py : ne pas modifier à la main. -->
<figure class="zmap" data-zmap style="--km10:{km10:.4f};--tel-l:{tel_l:.4f};--tel-w:{tel_w:.4f};--ratio:{VB[2]:.1f} / {VB[3]:.1f};--ratio-tel:{VB[2] * tel_w:.1f} / {VB[3]:.1f}">
  <div class="zmap__cadre">
    <div class="zmap__plan">
      <svg class="zmap__geo" viewBox="{VB[0]:.1f} {VB[1]:.1f} {VB[2]:.1f} {VB[3]:.1f}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path class="zmap__eau" fill-rule="evenodd" d="{d_eau}"/>
        <path id="zmap-riv" class="zmap__rivligne" d="{riv}"/>
        <text class="zmap__riv" dy=".34em"><textPath href="#zmap-riv" startOffset="50%" text-anchor="middle" data-en="Ottawa River">Rivière des Outaouais</textPath></text>
      </svg>
      {prov('qc', 45.606, -75.595, 'Québec', 'Quebec')}
      {prov('on', 45.338, -75.470, 'Ontario', 'Ontario')}
      <ul class="zmap__lieux" aria-hidden="true">{''.join(lieux)}</ul>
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


if __name__ == '__main__':
    main()
