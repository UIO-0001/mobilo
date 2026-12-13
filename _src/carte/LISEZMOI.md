# La carte « On va partout » (accueil)

`construire_carte.py` fabrique deux morceaux de page :

- `_src/gabarits/carte-zones.html` : la carte de la région (eau, villes, trajets des 3 camions) ;
- `_src/gabarits/carte-loin.html` : la petite carte Québec-Ontario à côté de « Longue distance ».

Ne pas modifier ces deux fichiers à la main : changer le script, puis le relancer, puis `python3 _src/construire.py`.

## Les données

1. **L'eau** : CanVec 1/50 000, Ressources naturelles Canada, Licence du gouvernement ouvert – Canada (le crédit est
   écrit sous la carte). Service WMS, couche `waterbody_50k`, qui ne s'affiche qu'à 1/75 000 ou plus près : on la
   demande en 4 tuiles PNG de 2930 × 2130 pixels.

   ```sh
   W="https://maps.geogratis.gc.ca/wms/canvec_en?service=WMS&version=1.1.1&request=GetMap&layers=waterbody_50k&styles=&srs=EPSG:4326&width=2930&height=2130&format=image/png&transparent=true"
   curl -o tuile0.png "$W&bbox=-76.05,45.45,-75.60,45.68"
   curl -o tuile1.png "$W&bbox=-75.60,45.45,-75.15,45.68"
   curl -o tuile2.png "$W&bbox=-76.05,45.22,-75.60,45.45"
   curl -o tuile3.png "$W&bbox=-75.60,45.22,-75.15,45.45"
   ```

   Puis on les assemble en un masque (eau = pixel non transparent) :

   ```python
   import numpy as np
   from PIL import Image
   T = [np.array(Image.open('tuile%d.png' % i).convert('RGBA'))[..., 3] > 0 for i in range(4)]
   np.save('masque-eau.npy', np.vstack([np.hstack(T[:2]), np.hstack(T[2:])]).astype(np.uint8))
   ```

2. **Les villes** : Base de données toponymiques du Canada (`https://geogratis.gc.ca/services/geoname/fr/geonames.json?q=…&province=24`
   pour le Québec, `35` pour l'Ontario). Ottawa est placé au centre-ville et Nepean à Centrepointe.
3. **Les ponts** : même base (Champlain, du Portage, Macdonald-Cartier, Alonzo-Wright, Lady-Aberdeen). Le script refuse
   tout trajet qui traverse plus de 300 m d'eau ailleurs qu'à un pont.
4. **Québec et Ontario en petit** : Natural Earth, `ne_50m_admin_1_states_provinces_lakes.geojson` (domaine public).

## Relancer

```sh
pip install scikit-image   # une seule fois
python3 _src/carte/construire_carte.py masque-eau.npy ne_50m_admin_1_states_provinces_lakes.geojson
python3 _src/construire.py
```

Dans la page, `assets/mobilo.js` (« La carte des zones ») fait rouler les camions : seulement quand la carte est à
l'écran et que l'onglet est visible ; avec « moins de mouvement », ils restent garés.
