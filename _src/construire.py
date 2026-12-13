#!/usr/bin/env python3
"""Assemble les pages du site de Mobilo à partir des morceaux de _src/.

    python3 _src/construire.py              écrit index.html, demenagements.html… à la racine du dépôt
    python3 _src/construire.py --apercu D   écrit une copie de démonstration dans le dossier D :
                                            elle n'envoie aucune demande (ni Formspree, ni copie à
                                            l'espace client), ne compte aucune visite et n'a pas
                                            le clavardage.
    python3 _src/construire.py --apercu D --onglets
                                            la même copie, rangée dans D/site/, avec à sa racine un
                                            cadre à onglets (D/index.html) qui montre les 4 pages
                                            dans un seul lien, en vue ordinateur ou téléphone.

Aucune dépendance : Python 3 seulement. Voir _src/LISEZMOI.md.
"""
import base64
import hashlib
import io
import os
import re
import shutil
import sys

SRC = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(SRC)
PAGES = ['index', 'demenagements', 'desencombrement', 'petites-livraisons']
# pages sans formulaire, reliées par le pied de page (pas d'onglet dans le cadre de l'aperçu)
ANNEXES = ['confidentialite']
FORMSPREE = 'https://formspree.io/f/mvzdglgk'
MESURE = "window.mobiloMesure = 'G-BMEDW6XCYP'"   # Google Analytics, chargé par assets/mobilo.js après l'accord du visiteur


def lire(*chemin):
    with io.open(os.path.join(*chemin), encoding='utf-8') as f:
        return f.read()


def empreinte(*chemin):
    with open(os.path.join(*chemin), 'rb') as f:
        return hashlib.sha1(f.read()).hexdigest()[:8]


def vrai(valeur):
    return str(valeur).strip().lower() not in ('', 'non', '0', 'faux')


def condition(expr, ctx):
    expr = expr.strip()
    if '=' in expr:
        cle, valeur = expr.split('=', 1)
        return str(ctx.get(cle.strip(), '')) == valeur.strip()
    return vrai(ctx.get(expr, ''))


BLOC = re.compile(r'\{\{#(si|sauf) ([^}]+)\}\}(.*?)\{\{/\1 \2\}\}', re.S)
PARTIEL = re.compile(r'\{\{> *([\w-]+)((?: +[\w-]+="[^"]*")*) *\}\}')
PARAM = re.compile(r'([\w-]+)="([^"]*)"')
VARIABLE = re.compile(r'\{\{([\w-]+)\}\}')


def rendre(texte, ctx, pile=()):
    # 1. les blocs conditionnels, de l'intérieur vers l'extérieur
    while True:
        def bloc(m):
            ok = condition(m.group(2), ctx)
            if m.group(1) == 'sauf':
                ok = not ok
            return m.group(3) if ok else ''
        nouveau = BLOC.sub(bloc, texte)
        if nouveau == texte:
            break
        texte = nouveau
    if '{{#' in texte or '{{/' in texte:
        reste = re.search(r'\{\{[#/][^}]*\}\}', texte).group(0)
        raise SystemExit('Bloc mal fermé : %s (dans %s)' % (reste, ' > '.join(pile) or 'la page'))

    # 2. les morceaux inclus
    def partiel(m):
        nom = m.group(1)
        if nom in pile:
            raise SystemExit('Inclusion en boucle : ' + nom)
        local = dict(ctx)
        local.update({k: v for k, v in PARAM.findall(m.group(2))})
        return rendre(lire(SRC, 'gabarits', nom + '.html'), local, pile + (nom,)).rstrip('\n')
    texte = PARTIEL.sub(partiel, texte)

    # 3. les variables
    def variable(m):
        if m.group(1) not in ctx:
            raise SystemExit('Variable inconnue : {{%s}} (dans %s)' % (m.group(1), ' > '.join(pile) or 'la page'))
        return str(ctx[m.group(1)])
    return VARIABLE.sub(variable, texte)


def page(nom, base):
    brut = lire(SRC, 'pages', nom + '.html')
    entete, corps = brut.split('\n---\n', 1)
    ctx = dict(base)
    for ligne in entete.splitlines():
        if ligne.strip() and not ligne.startswith('#'):
            cle, valeur = ligne.split(':', 1)
            ctx[cle.strip()] = valeur.strip()
    ctx['page'] = nom
    ctx['fichier'] = nom + '.html'
    ctx['tete_seo'] = lire(SRC, 'tetes', nom + '.html').strip()
    html = rendre(corps, ctx)
    if '{{' in html:
        raise SystemExit('Reste de gabarit dans %s : %s' % (nom, html[html.index('{{'):][:60]))
    return html


def verifier(nom, html, apercu):
    """Garde-fous : une page de production envoie au bon endroit, un aperçu n'envoie rien ; Google Analytics attend
    toujours l'accord du visiteur (jamais chargé directement par la page)."""
    formulaire = nom in PAGES
    if apercu:
        for interdit in ('formspree', 'onrender.com', 'googletagmanager', 'G-BMEDW6XCYP', 'mobiloMesure'):
            assert interdit not in html, '%s : un aperçu ne doit pas contenir « %s »' % (nom, interdit)
        assert 'assets/clavardage-apercu.js' in html, nom + ' : copie muette du clavardage absente de l’aperçu'
    else:
        assert 'clavardage-apercu' not in html, nom + ' : la copie muette du clavardage est pour l’aperçu seulement'
        if formulaire:
            assert html.count('data-envoi="%s"' % FORMSPREE) == 1, nom + ' : adresse du formulaire absente'
            assert 'data-copie="https://uio-backend.onrender.com/demandes/formulaire"' in html, nom + ' : copie espace client absente'
        else:
            assert 'data-envoi' not in html and 'formspree' not in html, nom + ' : cette page n’a pas de formulaire'
        assert html.count(MESURE) == 1, nom + ' : identifiant Google Analytics absent'
        assert 'googletagmanager' not in html and "gtag('config'" not in html, \
            nom + ' : Google Analytics ne se charge qu’après « Accepter » (assets/mobilo.js), jamais directement'
        assert 'chatbot.js?client=mobilo' in html, nom + ' : clavardage absent'
    assert html.count('data-bandeau-temoins') == 1, nom + ' : bandeau des témoins absent'
    assert 'href="confidentialite.html"' in html, nom + ' : lien vers la politique de confidentialité absent'
    assert html.count('<h1') == 1, nom + ' : il faut un seul <h1>'
    ids = re.findall(r'\sid="([^"]+)"', html)
    doubles = sorted({i for i in ids if ids.count(i) > 1})
    assert not doubles, '%s : id en double %s' % (nom, doubles)
    for cible in re.findall(r'href="#([^"]+)"', html):
        assert cible in ids, '%s : lien vers #%s, qui n\'existe pas' % (nom, cible)


def police_dans_la_feuille(dossier_assets):
    """Aperçu : la police entre dans la feuille de style (data:), pour s'afficher même là où un
    fichier de police servi à part est refusé. Le site en ligne, lui, garde son fichier .woff2."""
    chemin = os.path.join(dossier_assets, 'mobilo.css')
    css = lire(chemin)
    ancien = 'url("fonts/geist-latin.woff2")'
    assert css.count(ancien) == 1, 'mobilo.css : la police Geist doit être déclarée une seule fois'
    with open(os.path.join(dossier_assets, 'fonts', 'geist-latin.woff2'), 'rb') as f:
        donnees = base64.b64encode(f.read()).decode('ascii')
    with io.open(chemin, 'w', encoding='utf-8', newline='\n') as f:
        f.write(css.replace(ancien, 'url("data:font/woff2;base64,%s")' % donnees))


def verifier_cadre(html):
    """Le cadre à onglets ne charge que les pages de l'aperçu : rien de l'extérieur."""
    for interdit in ('formspree', 'onrender.com', 'googletagmanager', 'G-BMEDW6XCYP', 'http://', 'https://'):
        assert interdit not in html, 'cadre.html ne doit pas contenir « %s »' % interdit
    for nom in PAGES:
        assert 'data-page="%s"' % nom in html, 'cadre.html : onglet absent pour ' + nom
        assert '<option value="%s">' % nom in html, 'cadre.html : choix absent pour ' + nom


def main():
    apercu = None
    if '--apercu' in sys.argv:
        apercu = os.path.abspath(sys.argv[sys.argv.index('--apercu') + 1])
    onglets = '--onglets' in sys.argv
    if onglets and not apercu:
        raise SystemExit('--onglets va avec --apercu DOSSIER')
    sortie = (os.path.join(apercu, 'site') if onglets else apercu) if apercu else RACINE
    base = {
        'apercu': 'oui' if apercu else '',
        'formspree': FORMSPREE,
        'v_css': empreinte(RACINE, 'assets', 'mobilo.css'),
        'v_js': empreinte(RACINE, 'assets', 'mobilo.js'),
        'annee': '2026',
        'ancre': '',        # page sans formulaire ni estimateur : « index.html », pour que Prix et Devis mènent à l'accueil
    }
    os.makedirs(sortie, exist_ok=True)
    seulement = os.environ.get('MOBILO_PAGES')  # pour un essai : MOBILO_PAGES=index
    for nom in (seulement.split(',') if seulement else PAGES + ANNEXES):
        html = page(nom, base)
        verifier(nom, html, bool(apercu))
        with io.open(os.path.join(sortie, nom + '.html'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(html)
        print('%-28s %7d octets' % (nom + '.html', len(html.encode('utf-8'))))
    if apercu:
        for dossier in ('assets', 'img'):
            cible = os.path.join(sortie, dossier)
            if os.path.isdir(cible):
                shutil.rmtree(cible)
            shutil.copytree(os.path.join(RACINE, dossier), cible)
        for fichier in ('favicon.ico', 'favicon-192.png'):
            shutil.copy(os.path.join(RACINE, fichier), os.path.join(sortie, fichier))
        # la copie muette du clavardage (le vrai, chatbot.js, n'est pas dans l'aperçu)
        shutil.copy(os.path.join(SRC, 'apercu', 'clavardage-apercu.js'), os.path.join(sortie, 'assets', 'clavardage-apercu.js'))
        police_dans_la_feuille(os.path.join(sortie, 'assets'))
        if onglets:
            cadre = lire(SRC, 'apercu', 'cadre.html')
            verifier_cadre(cadre)
            with io.open(os.path.join(apercu, 'index.html'), 'w', encoding='utf-8', newline='\n') as f:
                f.write(cadre)
            print('Cadre à onglets écrit dans', os.path.join(apercu, 'index.html'))
        print('Aperçu écrit dans', sortie)


if __name__ == '__main__':
    main()
