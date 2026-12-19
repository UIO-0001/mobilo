#!/usr/bin/env python3
"""Assemble les pages du site de Mobilo à partir des morceaux de _src/.

    python3 _src/construire.py              écrit index.html, demenagements.html… à la racine du dépôt, leurs
                                            versions anglaises dans en/ (en/index.html, en/moving.html…) et sitemap.xml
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
import html as html_lib
import io
import os
import re
import shutil
import sys
from html.parser import HTMLParser

SRC = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(SRC)
PAGES = ['index', 'demenagements', 'desencombrement', 'petites-livraisons']
# pages sans formulaire, reliées par le pied de page (pas d'onglet dans le cadre de l'aperçu)
ANNEXES = ['confidentialite']
FORMSPREE = 'https://formspree.io/f/mvzdglgk'
MESURE = "gtag('config', 'G-BMEDW6XCYP')"   # Google Analytics, chargé par chaque page du site en ligne (pas par l'aperçu)
SITE = 'https://themobilo.com/'
# Les pages anglaises : de vraies pages, dans en/, avec des noms anglais (Google et les IA les trouvent ainsi par
# elles-mêmes ; l'ancienne adresse « ?lang=en » y mène). Le texte anglais vient des attributs data-en des sources.
ANGLAIS = {'index': 'index', 'demenagements': 'moving', 'desencombrement': 'junk-removal',
           'petites-livraisons': 'small-deliveries', 'confidentialite': 'privacy'}
DATE_PLAN = '2026-12-15'   # « lastmod » du plan du site (sitemap.xml) : la date de la dernière vraie mise à jour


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


def fichier_de(nom, langue):
    """Le chemin du fichier d'une page depuis la racine du site : « demenagements.html », « en/moving.html »."""
    return ('en/' + ANGLAIS[nom] if langue == 'en' else nom) + '.html'


def adresse(nom, langue):
    """L'adresse publique d'une page : la racine du dossier pour un accueil (https://themobilo.com/en/)."""
    chemin = fichier_de(nom, langue)
    return SITE + (chemin[:-len('index.html')] if chemin.endswith('index.html') else chemin)


def liens_langues(nom):
    fr, en = adresse(nom, 'fr'), adresse(nom, 'en')
    return ('<link rel="alternate" hreflang="fr-CA" href="%s">\n'
            '<link rel="alternate" hreflang="en-CA" href="%s">\n'
            '<link rel="alternate" hreflang="x-default" href="%s">') % (fr, en, fr)


def page(nom, base, langue='fr'):
    brut = lire(SRC, 'pages', nom + '.html')
    entete, corps = brut.split('\n---\n', 1)
    ctx = dict(base)
    for ligne in entete.splitlines():
        if ligne.strip() and not ligne.startswith('#'):
            cle, valeur = ligne.split(':', 1)
            ctx[cle.strip()] = valeur.strip()
    en = langue == 'en'
    ctx.update({
        'page': nom,
        'fichier': nom + '.html',
        'en': 'oui' if en else '',
        'langue': langue,
        'html_lang': 'en-CA' if en else 'fr-CA',
        'url': adresse(nom, langue),
        'hreflang': liens_langues(nom),
        'base': '../' if en else '',
        # la même page dans l'autre langue, en chemin relatif (il marche aussi dans l'aperçu)
        'autre': '../' + nom + '.html' if en else 'en/' + ANGLAIS[nom] + '.html',
        'autre_hreflang': 'fr-CA' if en else 'en-CA',
    })
    ctx['tete_seo'] = rendre(lire(SRC, 'tetes', nom + '.html').strip(), ctx, ('tetes/' + nom,))
    html = rendre(corps, ctx)
    if '{{' in html:
        raise SystemExit('Reste de gabarit dans %s : %s' % (nom, html[html.index('{{'):][:60]))
    html = traduire(html, langue, nom)
    return liens_anglais(html) if en else html


# ---------- Les deux langues ----------
# Les sources ont le français dans la page et l'anglais dans data-en (contenu) et data-en-<attribut>. Ici, la version
# française garde le français, la version anglaise prend l'anglais, et les attributs data-en… disparaissent des deux :
# chaque page est entière dans sa langue, dès le HTML (les robots qui ne lancent pas le JavaScript lisent la bonne langue).
VIDES = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}
ATTRS_EN = ('aria-label', 'placeholder', 'alt', 'content', 'style', 'title', 'lang')
ATTR_DATA_EN = re.compile(r'\s+data-en(?:-[a-z-]+)?="[^"]*"')


class _Traduction(HTMLParser):
    def __init__(self, texte, en):
        super().__init__(convert_charrefs=True)
        self.texte, self.en = texte, en
        self.debuts = [0]
        for ligne in texte.split('\n'):     # comme HTMLParser : une ligne finit seulement à « \n »
            self.debuts.append(self.debuts[-1] + len(ligne) + 1)
        self.edits = []
        self.dans = None    # [balise, profondeur, début du contenu, contenu anglais]

    def pos(self):
        ligne, col = self.getpos()
        return self.debuts[ligne - 1] + col

    def _balise(self, attrs, brut):
        attrs = dict(attrs)
        nouveau = ATTR_DATA_EN.sub('', brut)
        if self.en:
            for a in ATTRS_EN:
                if 'data-en-' + a not in attrs:
                    continue
                valeur = html_lib.escape(attrs['data-en-' + a] or '', quote=True)
                motif = re.compile(r'(?<=\s)%s="[^"]*"' % re.escape(a))
                if motif.search(nouveau):
                    nouveau = motif.sub(lambda m: '%s="%s"' % (a, valeur), nouveau, 1)
                else:
                    fin = len(nouveau) - (2 if nouveau.endswith('/>') else 1)
                    nouveau = nouveau[:fin].rstrip() + ' %s="%s"' % (a, valeur) + nouveau[fin:]
        return attrs, nouveau

    def handle_starttag(self, tag, attrs):
        if self.dans:
            if tag == self.dans[0] and tag not in VIDES:
                self.dans[1] += 1
            return
        debut, brut = self.pos(), self.get_starttag_text()
        attrs, nouveau = self._balise(attrs, brut)
        if nouveau != brut:
            self.edits.append((debut, debut + len(brut), nouveau))
        if self.en and 'data-en' in attrs and tag not in VIDES:
            valeur = attrs['data-en'] or ''
            if tag == 'title':
                valeur = html_lib.escape(valeur, quote=False)
            self.dans = [tag, 1, debut + len(brut), valeur]

    def handle_startendtag(self, tag, attrs):
        if self.dans:
            return
        debut, brut = self.pos(), self.get_starttag_text()
        attrs, nouveau = self._balise(attrs, brut)
        if nouveau != brut:
            self.edits.append((debut, debut + len(brut), nouveau))

    def handle_endtag(self, tag):
        if self.dans and tag == self.dans[0]:
            self.dans[1] -= 1
            if self.dans[1] == 0:
                self.edits.append((self.dans[2], self.pos(), self.dans[3]))
                self.dans = None


def traduire(texte, langue, nom):
    t = _Traduction(texte, langue == 'en')
    t.feed(texte)
    t.close()
    if t.dans:
        raise SystemExit('%s : la balise <%s> avec data-en n’est jamais fermée' % (nom, t.dans[0]))
    for debut, fin, nouveau in sorted(t.edits, reverse=True):
        texte = texte[:debut] + nouveau + texte[fin:]
    return texte


LIEN = re.compile(r'(?<=\s)(href|src|srcset)=(["\'])([^"\']*)\2')


def liens_anglais(texte):
    """Page anglaise (dans en/) : les liens vers les autres pages vont à leur version anglaise, et les fichiers du site
    (assets/, img/, favicon) sont un dossier plus haut."""
    def chemin(c):
        c = c.strip()
        if not c or c.startswith(('#', 'http:', 'https:', 'mailto:', 'tel:', 'sms:', 'data:', '//', '../', '/')):
            return c
        m = re.match(r'^([a-z-]+)\.html(\?[^#]*)?(#.*)?$', c)
        if m and m.group(1) in ANGLAIS:
            return ANGLAIS[m.group(1)] + '.html' + (m.group(2) or '') + (m.group(3) or '')
        if c.startswith(('assets/', 'img/', 'favicon')):
            return '../' + c
        raise SystemExit('Page anglaise : lien inattendu « %s » (à ajouter dans liens_anglais)' % c)

    def lien(m):
        att, q, val = m.groups()
        if att == 'srcset':
            val = ', '.join(' '.join([chemin(x.split()[0])] + x.split()[1:]) for x in val.split(',') if x.strip())
        else:
            val = chemin(val)
        return '%s=%s%s%s' % (att, q, val, q)
    return LIEN.sub(lien, texte)


def verifier(nom, html, apercu, langue='fr'):
    """Garde-fous : une page de production envoie au bon endroit et compte ses visites, un aperçu n'envoie rien.
    Chaque page est entière dans sa langue et annonce les deux versions à Google."""
    formulaire = nom in PAGES
    en = langue == 'en'
    nom = fichier_de(nom, langue)
    assert 'data-en' not in html.replace('data-envoi', ''), nom + ' : il reste un attribut data-en'
    assert ('<html lang="%s"' % ('en-CA' if en else 'fr-CA')) in html, nom + ' : langue de la page'
    assert html.count('rel="canonical"') == 1, nom + ' : une seule adresse canonique'
    # dans la tête : une ligne par langue ; dans la barre : le bouton EN / FR, un vrai lien vers l'autre langue
    assert html.count('hreflang="fr-CA"') == (2 if en else 1) and html.count('hreflang="en-CA"') == (1 if en else 2), \
        nom + ' : liens entre les langues'
    assert html.count('hreflang="x-default"') == 1, nom + ' : version par défaut'
    if en:
        assert not re.search(r'href=["\'][^"\']*\?lang=', html), nom + ' : ancienne adresse ?lang= dans une page anglaise'
        assert 'href="confidentialite.html"' not in html, nom + ' : lien vers une page française'
        assert 'location.replace' not in html, nom + ' : une page anglaise ne renvoie nulle part'

    if apercu:
        for interdit in ('formspree', 'onrender.com', 'googletagmanager', 'G-BMEDW6XCYP'):
            assert interdit not in html, '%s : un aperçu ne doit pas contenir « %s »' % (nom, interdit)
        assert 'assets/clavardage-apercu.js' in html, nom + ' : copie muette du clavardage absente de l’aperçu'
    else:
        assert 'clavardage-apercu' not in html, nom + ' : la copie muette du clavardage est pour l’aperçu seulement'
        if formulaire:
            assert html.count('data-envoi="%s"' % FORMSPREE) == 1, nom + ' : adresse du formulaire absente'
            assert 'data-copie="https://uio-backend.onrender.com/demandes/formulaire"' in html, nom + ' : copie espace client absente'
        else:
            assert 'data-envoi' not in html and 'formspree' not in html, nom + ' : cette page n’a pas de formulaire'
        assert html.count(MESURE) == 1, nom + ' : Google Analytics absent'
        assert html.count('googletagmanager.com/gtag/js?id=G-BMEDW6XCYP') == 1, nom + ' : Google Analytics absent'
        assert '<script async src="https://www.googletagmanager.com' not in html, nom + ' : Google Analytics chargé avant le choix des témoins (Loi 25)'
        assert 'id="temoins-choix"' in html, nom + ' : bandeau des témoins absent'
        assert 'chatbot.js?client=mobilo' in html, nom + ' : clavardage absent'
    assert ('href="privacy.html"' if en else 'href="confidentialite.html"') in html, nom + ' : lien vers la politique de confidentialité absent'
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


def plan_du_site():
    """sitemap.xml : chaque page dans ses deux langues, avec le lien vers l'autre (hreflang)."""
    lignes = ['<?xml version="1.0" encoding="UTF-8"?>',
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
              '        xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for nom in PAGES:
        for langue in ('fr', 'en'):
            lignes += ['', '  <url>',
                       '    <loc>%s</loc>' % adresse(nom, langue),
                       '    <lastmod>%s</lastmod>' % DATE_PLAN,
                       '    <changefreq>monthly</changefreq>',
                       '    <priority>%s</priority>' % ('1.0' if nom == 'index' else '0.8'),
                       '    <xhtml:link rel="alternate" hreflang="fr-CA" href="%s"/>' % adresse(nom, 'fr'),
                       '    <xhtml:link rel="alternate" hreflang="en-CA" href="%s"/>' % adresse(nom, 'en'),
                       '    <xhtml:link rel="alternate" hreflang="x-default" href="%s"/>' % adresse(nom, 'fr'),
                       '  </url>']
    lignes += ['', '</urlset>', '']
    with io.open(os.path.join(RACINE, 'sitemap.xml'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lignes))
    print('sitemap.xml                  %d adresses' % (2 * len(PAGES)))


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
    os.makedirs(os.path.join(sortie, 'en'), exist_ok=True)
    seulement = os.environ.get('MOBILO_PAGES')  # pour un essai : MOBILO_PAGES=index
    for nom in (seulement.split(',') if seulement else PAGES + ANNEXES):
        for langue in ('fr', 'en'):
            html = page(nom, base, langue)
            verifier(nom, html, bool(apercu), langue)
            chemin = fichier_de(nom, langue)
            with io.open(os.path.join(sortie, *chemin.split('/')), 'w', encoding='utf-8', newline='\n') as f:
                f.write(html)
            print('%-28s %7d octets' % (chemin, len(html.encode('utf-8'))))
    if not apercu and not seulement:
        plan_du_site()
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
