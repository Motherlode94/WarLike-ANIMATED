# WarLike ANIMATED

Studio d'animation dans le navigateur, pour **WarLike Engine** et le **WarLike Store**.

Il crée et modifie les animations de personnages 3D (squelettes). Il exporte un GLB standard qui contient tous ses clips, accompagné de la fiche qui permet au WarLike Store de l'afficher et de l'installer. Les animations 2D (sprites) viendront ensuite.

## Ce que fait la version actuelle (WA.01)

| Étape | Dans l'interface |
|---|---|
| Ouvrir | **Ouvrir un GLB** riggé (ou glisser le fichier dans la vue), ou **Exemple** (Alien de Quaternius, CC0) |
| Squelette | Liste des os (filtrable), squelette affiché, os sélectionné avec un gizmo de rotation |
| Clips | Les clips du GLB sont listés et modifiables. Actions : **Nouveau**, **Dupliquer**, **Supprimer**, nom, durée, images par seconde |
| Poser | Tourner l'os avec le gizmo ou en degrés (X, Y, Z), puis **Clé sur l'os** (K) ou **Clé sur tous les os** (Maj + K). La racine garde aussi sa position. |
| Timeline | Clés en losanges (en jaune : celles de l'os sélectionné), clic pour se déplacer, Alt + glisser pour déplacer une clé, clé précédente / suivante, **Lire** (Espace), boucle |
| Garder | Enregistrement automatique dans le navigateur. **Reprendre le travail enregistré** après rechargement. Fichier projet `.animated.json` à enregistrer et rouvrir. |
| Exporter | **Exporter le GLB** (le modèle au repos et tous ses clips), ou **Pack WarLike Store** : le GLB et `nom.store.json` |

Entre deux clés, les rotations sont interpolées (slerp) et les positions de façon linéaire.

## Compatibilité WarLike Engine et WarLike Store

- **Le GLB** est un glTF 2.0 binaire, avec le squelette et le skin d'origine. Chaque clip y est une animation glTF.
  - Le lecteur de modèles de WarLike Engine (`parseGlb`) relit le GLB exporté du test, avec ses 15 clips, dont celui créé dans le test (vérifié en local).
  - Les noms des clips sont ceux que l'Animator de l'Engine propose.
- **La fiche Store** (`*.store.json`) est une liste au même format que les manifestes du Store (`assets/free/*/models.json` de WarLike Engine). Elle contient :
  - `id`, `name`, `category`, `shape: "glb"`, `url` (relative à la fiche) ;
  - `author`, `license`, `pack`, `sha256`, `animationClips`, `bytes`, `normalizedSize`, `triangles`.
- Pour publier : déposer le GLB et la fiche côte à côte dans le dossier d'un pack, puis ajouter l'entrée au manifeste du Store.

## Développement

Node.js 22 ou supérieur.

```
npm ci
npm test               # modèle des clips, fiche Store, page
npm run build          # dist/ : site, three.js et en-têtes Cloudflare Pages
npm run test:browser   # Chromium : charger, poser, lire, exporter, relire, recharger, téléphone
```

Prévisualiser : `python -m http.server 8080 --directory dist`.

**Cloudflare Pages** :
- commande de build : `npm run build` ;
- dossier de sortie : `dist` ;
- branche de production : `main`.

`dist/_headers` contient une Content-Security-Policy stricte (`script-src 'self'` avec l'empreinte de l'import map, sans script inline libre). Le déploiement lui-même n'est pas fait par le dépôt.

## Dépendances et licences

- [three.js](https://threejs.org) (MIT) : rendu, chargement et export glTF. Il est copié dans `dist/vendor/three/` avec sa licence.
- Exemple : *Alien* du pack *Ultimate Monsters* de Quaternius, CC0, voir `public/samples/ATTRIBUTION.txt`.

## Feuille de route

| Lot | Contenu |
|---|---|
| WA.01 | Fondation : éditeur 3D de clips, export GLB et fiche Store, tests navigateur et CI |
| WA.02 | Courbes : interpolation par clé (linéaire, constante, Bézier), éditeur de courbes |
| WA.03 | Retarget : appliquer un clip à un autre humanoïde (mêmes rôles d'os que l'Engine) |
| WA.04 | Animations 2D : feuilles de sprites, clips, export pour SpriteFrames et Animator 2D |
| WA.05 | Publication directe dans le WarLike Store |
