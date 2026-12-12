"""Assemble les images du carton (rendre.mjs) : réduction 4:1 (Lanczos), vérification des bords, bande WebP.
   python3 planche.py bande SORTIE.webp IMAGES…   ou   python3 planche.py essai SORTIE.png IMAGES…"""
import sys
from PIL import Image

mode, sortie, fichiers = sys.argv[1], sys.argv[2], sys.argv[3:]
FINAL = 240
images = [Image.open(f).convert('RGBA') for f in fichiers]
# rien ne doit toucher le bord du rendu (sinon un rabat ou un œil serait coupé)
for f, im in zip(fichiers, images):
    x0, y0, x1, y1 = im.getchannel('A').point(lambda a: 255 if a > 2 else 0).getbbox()
    marge = min(x0, y0, im.width - x1, im.height - y1)
    if marge < 12:
        sys.exit(f'coupé : {f} marge {marge}px ({x0},{y0},{x1},{y1})')
petites = [im.resize((FINAL, FINAL), Image.LANCZOS) for im in images]
if mode == 'essai':
    col = 6
    lignes = (len(petites) + col - 1) // col
    fond = Image.new('RGBA', (col * FINAL * 2, lignes * FINAL * 2 * 2), (255, 255, 255, 255))
    for i, im in enumerate(images):
        g = im.resize((FINAL * 2, FINAL * 2), Image.LANCZOS)
        x, y = (i % col) * FINAL * 2, (i // col) * FINAL * 4
        fond.alpha_composite(g, (x, y))
        nuit = Image.new('RGBA', g.size, (22, 48, 31, 255))
        nuit.alpha_composite(g)
        fond.alpha_composite(nuit, (x, y + FINAL * 2))
    fond.convert('RGB').save(sortie)
    print(sortie, fond.size)
else:
    bande = Image.new('RGBA', (FINAL * len(petites), FINAL), (0, 0, 0, 0))
    for i, im in enumerate(petites):
        bande.alpha_composite(im, (i * FINAL, 0))
    bande.save(sortie, 'WEBP', quality=90, alpha_quality=100, method=6)
    import os
    print(sortie, bande.size, round(os.path.getsize(sortie) / 1024), 'Ko')
