# Sources du site de Mobilo (themobilo.com)

Les quatre pages à la racine du dépôt (`index.html`, `demenagements.html`, `desencombrement.html`, `petites-livraisons.html`), leurs versions anglaises dans `en/` (`en/index.html`, `en/moving.html`, `en/junk-removal.html`, `en/small-deliveries.html`, `en/privacy.html`) et `sitemap.xml` sont **générés**. On ne les modifie pas à la main : on change les sources de ce dossier, puis on relance le script.

## Construire les pages

    python3 _src/construire.py

Python 3 suffit, rien à installer. Le script vérifie chaque page (un seul titre `h1`, aucun lien vers une section qui n'existe pas, aucun `id` en double, le formulaire envoie au bon endroit) et s'arrête avec un message clair s'il trouve un problème.

Pour une copie de démonstration qui n'envoie rien (aucune demande, aucune statistique ; le clavardage y est une copie muette, `_src/apercu/clavardage-apercu.js`, pour voir le carton du clavardage sans rien envoyer) :

    python3 _src/construire.py --apercu /tmp/apercu-mobilo

Pour montrer cette copie à quelqu'un dans un seul lien, avec un onglet par page et une vue téléphone :

    python3 _src/construire.py --apercu /tmp/apercu-mobilo --onglets

Les pages vont alors dans `site/` et le cadre à onglets (`_src/apercu/cadre.html`) devient `index.html`. Dans une copie de démonstration, la police est écrite dans la feuille de style et les liens entre les pages n'ajoutent rien à l'adresse : elle s'affiche donc partout, même chez un hébergeur qui ne sert que de simples fichiers.

## Où changer quoi

| Pour changer… | Fichier |
|---|---|
| le texte d'une page | `_src/pages/<page>.html` |
| la barre du haut, le pied de page, le formulaire, l'estimateur, les avis | `_src/gabarits/` |
| le nom anglais d'une page, la date du plan du site | `_src/construire.py` (`ANGLAIS`, `DATE_PLAN`) |
| le titre, la description et les données pour Google d'une page | `_src/tetes/<page>.html` |
| les couleurs, les coins, les espacements | `assets/mobilo.css` (les réglages généraux sont au tout début) |
| les prix de l'estimateur | `assets/mobilo.js`, section « Estimateur », et les prix écrits dans les pages |
| les photos | `img/` |
| la remorque en 3D | `_src/remorque3d/` (voir plus bas) |
| le cadre à onglets de l'aperçu | `_src/apercu/cadre.html` |
| le carton du clavardage (poses, secousse, bulles, arrivée) | `assets/mobilo.js`, section « Le carton du clavardage », et `assets/mobilo.css`, section « Le clavardage de l’agence » ; ses images : `_src/carton/` (voir plus bas) |

Dans un gabarit : `{{> nom cle="valeur"}}` inclut `_src/gabarits/nom.html`, `{{cle}}` écrit une valeur, `{{#si cle}}…{{/si cle}}` et `{{#sauf cle}}…{{/sauf cle}}` gardent ou retirent un bloc.

## Les deux langues

Dans les sources, le français est écrit dans la page et l'anglais est dans l'attribut `data-en` du même élément, et dans `data-en-alt`, `data-en-aria-label`, `data-en-placeholder`, `data-en-content`, `data-en-style`, `data-en-lang`… pour les attributs. Tout nouveau texte a besoin des deux. Dans un gabarit, `{{#si en}}…{{/si en}}` et `{{#sauf en}}…{{/sauf en}}` choisissent un bloc selon la langue (ex. les données pour Google de l'accueil).

Le script fait de chaque page deux vraies pages, chacune entière dans sa langue dès le HTML : le français à la racine, l'anglais dans `en/`, avec des noms anglais (`ANGLAIS` dans `construire.py`). Les attributs `data-en…` n'y restent pas. Chaque page donne son adresse (`canonical`) et celle de l'autre langue (`hreflang`), et `sitemap.xml` les liste toutes : Google et les IA trouvent ainsi la version anglaise (les recherches d'Ottawa) et la version française, chacune dans sa langue.

Le bouton EN / FR de la barre est un vrai lien vers la même page dans l'autre langue ; il retient le choix du visiteur. Sur une page française, un visiteur qui a choisi l'anglais, dont l'adresse dit `?lang=en` (l'ancienne adresse anglaise) ou dont le navigateur est en anglais et qui n'a rien choisi va tout de suite à la page anglaise (`_src/gabarits/tete.html`). Un robot (Google, Bing, les IA) ou un navigateur automatisé n'est jamais renvoyé : il lit la page demandée. Une page anglaise reste en anglais.

## Le formulaire de devis

- La demande part par courriel chez Mobilo avec Formspree (adresse dans `_src/construire.py`).
- Une copie va dans « Vos demandes » de l'espace client (Agence UIO). Elle ne bloque jamais l'envoi.
- Les noms des champs et leur ordre sont ceux que Mobilo reçoit : ne pas les changer sans lui (`demande()` dans `assets/mobilo.js`). Déménagement (revu à sa demande le 15 déc.) : pour chaque adresse, le type de logement et le nombre de pièces, puis l’étage et l’ascenseur seulement pour un appartement.
- Pour essayer le formulaire sans rien envoyer, utiliser la copie de démonstration (`--apercu`).

## La remorque en 3D (désencombrement)

L'estimateur de désencombrement montre la vraie remorque de Mobilo en 3D (noire, grillage, plancher de bois, bannière MOBILO). Elle est faite avec three.js dans `_src/remorque3d/remorque3d.js` et devient un seul fichier, `assets/remorque3d.js`. Pour la changer, il faut Node.js :

    cd _src/remorque3d
    npm ci
    node construire.mjs
    node affiches.mjs

`assets/mobilo.js` charge ce fichier à l'approche de l'estimateur de désencombrement (jamais sur un appareil sans WebGL ni en mode économie de données). En attendant, l'ancien dessin de la remorque ne se montre pas : une image du même rendu 3D tient sa place (`img/remorque-3d.webp` sur ordinateur, `img/remorque-3d-tel.webp` sur téléphone), puis la 3D vient en fondu par-dessus sans que rien ne bouge. `affiches.mjs` refait ces deux images avec le vrai site (il faut Playwright avec Chromium) : à relancer après chaque changement du modèle ou de la vitrine. Sans WebGL, ou si la 3D ne peut pas se charger, le dessin revient. Les objets de chaque niveau (« 1 meuble » à « Pleine ») sont dans `construireCharge()`.

## Le carton du clavardage

Le bouton du clavardage (celui de l'Agence UIO, partagé par ses clients) prend l'habit d'un carton Mobilo bien fermé, rangé dans le coin de l'écran (modèle « Grande bulle », sans yeux). Quand on appuie dessus, il s'ouvre d'un coup (les rabats, puis une grande bulle verte à trois points qui sort et rebondit) ; quand la fenêtre se ferme, il se referme. De temps en temps, et juste avant de parler, il se secoue un peu (ses rabats se soulèvent) ; jamais pendant le défilement, et jamais avec « moins de mouvement ». Sur téléphone, le bandeau des cookies lui laisse sa place à droite, sa bulle ne parle qu'une fois le choix fait, et le bandeau s'efface tant que la fenêtre du clavardage est ouverte. Ses 26 poses sont des images faites d'avance, côte à côte dans `img/carton-clavardage.webp` : la page n'a aucune 3D à calculer. Le modèle est dans `_src/carton/carton.js` (three.js, le même que la remorque) ; pour refaire les images, il faut Node.js, Playwright (avec Chromium) et Python avec Pillow :

    cd _src/remorque3d && npm ci && cd ../carton
    node rendre.mjs            # écrit img/carton-clavardage.webp
    node rendre.mjs --essai    # planche de contrôle dans /tmp/carton-essai.png

Les poses et leur ordre sont dans `IMAGES` (`_src/carton/rendre.mjs`) : 0 fermé, 1 à 4 « toc » (les rabats se soulèvent un peu), 5 à 22 l'ouverture d'un coup, 22 ouvert, 23 à 25 les trois points qui écrivent. `assets/mobilo.js` s'attend à ce même ordre (`FERME`, `TOC`, `OUVERT`, `ECRIT`) et `assets/mobilo.css` au même nombre de cases (`.ct`, `2600%`). Le rendu s'arrête si une pose touche le bord de sa case.

## Mise en ligne

GitHub Pages publie la branche `main` : une fusion dans `main` met le site en ligne. Le dossier `_src/` n'est pas publié (son nom commence par un tiret bas). Les anciennes images à la racine ne servent plus aux pages, mais elles restent là pour les liens déjà partagés.

## Police

Geist, sous licence SIL Open Font License 1.1 (texte dans `assets/fonts/OFL.txt`).
