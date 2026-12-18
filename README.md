# WarLike ANIMATED

Studio d'animation dans le navigateur, en 2D et en 3D. Il vise :
- les **dessins animés** (cartoon, anime) ;
- les **films avec effets visuels (VFX)** ;
- les **animations de jeux** pour **WarLike Engine**, publiables dans le **WarLike Store**.

C'est un outil de création : il fournit le dessin, la pose, la timeline, les caméras, les effets et l'export. Il ne fournit pas d'histoires ni de personnages imposés. Les œuvres appartiennent à leurs auteurs.

La version actuelle (WA.01) en pose la première brique, l'animation 3D de personnages riggés : on pose les os sur une timeline, puis on exporte un GLB standard avec tous ses clips et la fiche qui permet au WarLike Store de l'afficher et de l'installer.

## Ce que fait la version actuelle (WA.01 – WA.11)

Trois ateliers, choisis en haut de la page : **Animation 3D**, **Dessin 2D** et **Pantin 2D**.

### Animation 3D

| Étape | Dans l'interface |
|---|---|
| Ouvrir | **Ouvrir un GLB** riggé (ou glisser le fichier dans la vue), ou **Exemple** (Alien de Quaternius, CC0) |
| Squelette | Liste des os (filtrable), squelette affiché, os sélectionné avec un gizmo de rotation |
| Clips | Les clips du GLB sont listés et modifiables. Actions : **Nouveau**, **Dupliquer**, **Supprimer**, nom, durée, images par seconde |
| Poser | Tourner l'os avec le gizmo ou en degrés (X, Y, Z), puis **Clé sur l'os** (K) ou **Clé sur tous les os** (Maj + K). La racine garde aussi sa position. |
| Courbes | **Courbe après la clé** : linéaire, maintien (pas à pas, l'animation « en deux » de l'anime), accélère, ralentit, douce, ou Bézier personnalisée (x1, y1, x2, y2), avec aperçu. Vue **Courbes** : rotation de l'os en degrés (X rouge, Y vert, Z bleu). À l'export, les courbes non linéaires sont échantillonnées à chaque image. |
| Timeline | Clés en losanges (en jaune : celles de l'os sélectionné), clic pour se déplacer, Alt + glisser pour déplacer une clé, clé précédente / suivante, **Lire** (Espace), boucle |
| Garder | Enregistrement automatique dans le navigateur. **Reprendre le travail enregistré** après rechargement. Fichier projet `.animated.json` à enregistrer et rouvrir. |
| Exporter | **Exporter le GLB** (le modèle au repos et tous ses clips), ou **Pack WarLike Store** : le GLB et `nom.store.json` |

Entre deux clés, les rotations sont interpolées (slerp) et les positions de façon linéaire.

**Retarget (autre humanoïde)** : charger un personnage source (GLB avec animations, ou l'exemple Alien), choisir ses clips, **Transférer** : chaque os prend le même mouvement dans l'espace que l'os de même rôle de la source (bassin, colonne, tête, bras, jambes, doigts…), quelle que soit l'orientation de repos des os ; le déplacement du bassin est mis à l'échelle des jambes. Rôles et noms reconnus : ceux de WarLike Engine (avatar `warlike.avatar.v1`), plus les noms Quaternius ; noms Mixamo compris. Le clip transféré est un clip normal (clés à chaque image), modifiable et exportable.

**Caméra du film (3D)** : focale en mm (24 grand angle, 50 normal, 85 et plus téléobjectif), **Clé caméra** depuis la vue cadrée à la souris, **Regarder par la caméra du film** pendant la lecture, et mouvements tout faits sur la durée du clip : travelling avant, travelling latéral, orbite 90°, grue (plongée), zoom avant. Les clés caméra suivent les mêmes courbes que les os et apparaissent en bleu sur la timeline. La caméra est gardée dans le projet ; le GLB et le pack Store ne gardent que les clips du personnage.

### Dessin 2D image par image (cartoon, anime)

| Étape | Dans l'interface |
|---|---|
| Animation | Formats : HD, Full HD, carré, vertical, 4:3. Images par seconde. **Nouvelle**, **Enregistrer** (`.animated2d.json`), **Ouvrir**, **Image PNG du dessin**. |
| Dessiner | **Pinceau** (B) sensible à la pression du stylet, **Gomme** (E) qui n'efface que le calque courant, couleur, nuancier, taille, opacité. Traits lissés. |
| Calques | Ajouter, supprimer, monter, descendre, afficher, verrouiller, opacité. Double-clic pour renommer. |
| Dessins | **Nouveau dessin**, **Dupliquer**, **Supprimer**, déplacer. **Exposition** : nombre d'images tenues par le dessin (2 = « en deux », comme l'anime). |
| Pelure d'oignon | Dessins précédents en rouge et suivants en vert, nombre (0 à 5) et opacité réglables (O). |
| Lire | Lecture à la cadence choisie (Espace), dessin précédent / suivant (← →), bande des dessins avec vignettes. |
| Garder | Annuler / Rétablir (Ctrl + Z / Ctrl + Y), enregistrement automatique dans le navigateur, retrouvé au rechargement. |


### Pantin 2D : animation par découpe et lipsync (séries, cartoon)

| Étape | Dans l'interface |
|---|---|
| Pantin | **Pantin exemple** (torse, tête, yeux, bouche, bras et jambes en deux morceaux), ou ses propres pièces : **Rectangle**, **Ellipse**, **Image** (PNG, JPEG, WebP, SVG), **Bouche**. **Dupliquer**, **Supprimer**. |
| Os 2D | Chaque pièce est **attachée** à une autre et tourne autour de son **pivot** : le bras entraîne l'avant-bras. Rattacher une pièce ou déplacer son pivot ne la fait pas bouger à l'écran. |
| Animer | Sur la scène : clic pour choisir, glisser pour **Déplacer** (V), **Tourner** (R, Maj = pas de 15°) ou placer le **Pivot** (P). Inspecteur : position, rotation, échelle, taille, pivot, couleur, profondeur. **Clé automatique** ou **Clé sur l'image** (K), mouvement après la clé (linéaire, maintien, accélère, ralentit). |
| Bouche | 8 formes (repos, M B P, A, E I, O, OU U, F V, L T D), une image par forme possible. **Depuis le texte** : la phrase devient des formes de bouche au rythme choisi. **Depuis un son** : la bouche s'ouvre selon le volume de la voix. Ou forme choisie à la main sur l'image courante. |
| Décors | **Décor (image)** placé derrière, ou **Décor exemple** (ciel, collines, sol, buisson). Chaque pièce racine a un **multiplan** : 0 = fixe à l'écran (ciel), 0,5 = lointain, 1 = scène, plus de 1 = premier plan. |
| Caméra | **🎥 Caméra** dans la liste (C) : X, Y, **Zoom**, rotation, avec clés. Glisser sur la scène la déplace (l'image suit la main, les plans bougent à des vitesses différentes) ; **Tourner** la fait pivoter. **Vue caméra** : voir par la caméra, ou voir toute la feuille avec le cadre de la caméra. |
| Plans | **Nouveau plan ici** : la caméra coupe net, ses clés ne débordent jamais d'un plan à l'autre. Plans nommés et affichés sur la timeline. |
| Son | **Ajouter un son** (voix, musique, bruitages : tout format lu par le navigateur) : la piste se place à l'image courante, sa **forme d'onde** s'affiche sous la timeline avec des **repères ▼** là où le son attaque (début d'une réplique, temps fort de la musique) pour y caler les clés. Glisser la forme d'onde déplace la piste. Volume, muet, **Lipsync depuis la piste**. « Depuis un son » ajoute la voix en piste et fait parler la bouche. Les sons jouent avec la lecture ; ils restent dans le navigateur et voyagent dans le fichier enregistré. |
| Effets (VFX) | **Ajouter l'effet** : feu, fumée, étincelles, magie, pluie, neige, explosion, éclair. Un effet est une pièce comme les autres : on le place, le tourne (la direction d'émission suit), l'attache à une main, la caméra le filme. Intensité, taille, vitesse, deux couleurs, image de début et de fin, graine. Chaque particule se calcule depuis le numéro d'image : la lecture, le défilement et le rendu donnent toujours la même image. |
| Compositing | Pour toute pièce : **Opacité** (avec clés, fondus ; les enfants la suivent), **Mélange** (lumière, écran, ombre), **Flou** (lueurs, profondeur de champ). Pour une image : **Incrustation** qui retire une couleur (fond vert ou bleu), avec tolérance. |
| Garder | Timeline (clés de la pièce, formes de la bouche), lecture, durée et cadence, **Enregistrer** (`.animated-cutout.json`), **Ouvrir**, **PNG** de l'image, annuler / rétablir, enregistrement automatique. |

### Rendu (les trois ateliers)

Panneau **Rendu** : taille 100 %, 50 % ou 25 %, puis **Vidéo WebM** (VP9 ou VP8, avec le son des pistes en Opus pour le Pantin 2D), **GIF** animé en boucle (640 px de large au plus, palette des couleurs les plus utilisées) ou **Images PNG** (une par image de l'animation, dans un zip). Le Pantin 2D est rendu par sa caméra ; le Dessin 2D respecte les expositions (« en deux ») ; la 3D rend le clip en 1280 × 720 par la caméra du film quand « Regarder par la caméra du film » est coché, sans grille, gizmo ni squelette. La vidéo s'enregistre à la cadence de l'animation (une animation de 10 s prend 10 s). Encodeurs GIF et zip écrits ici, sans bibliothèque.

### Sprites pour les jeux (les trois ateliers)

**Feuille de sprites (WarLike Engine)** : un zip avec la planche PNG (fond transparent au choix, hauteur de case 64 à 512 px) et `*.sprites.json` qui contient le composant `spriteAnimation2d` de WarLike Engine (grille, une animation par clip avec ses cases et leurs durées). Dessin 2D : une case par dessin, tenue selon son exposition. Pantin 2D : une animation par **plan** (nomme les plans idle, marche, saut…), rendue par la caméra, les images identiques qui se suivent fusionnées. 3D : le clip courant ou tous les clips, à la cadence choisie (12 images/s par défaut), vus de la vue actuelle ou de la caméra du film. Limites de l'Engine respectées : 4096 cases, 256 images par animation.

### Bibliothèque, styles et modèles de plans

Bouton **Bibliothèque** (en haut) : **Enregistrer dans la bibliothèque** le travail de l'atelier ouvert (dessin, pantin, ou 3D avec son modèle), avec une vignette ; **Ouvrir**, **Dupliquer**, **Supprimer**. Tout reste dans ce navigateur. **Nouveau dans un style** : Anime (24 images/s « en deux », poses tenues), Cartoon (« en un », mouvements souples), Série TV, Film, Jeu (case carrée 512, 12 images/s), Vertical. Un style ne règle que la taille, la cadence et le minutage : tout reste modifiable. **Modèles de plans** pour le Pantin 2D : présentation du personnage, dialogue champ / contrechamp, poursuite, choc (tremblement) — ils écrivent des plans et des clés de caméra ordinaires.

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

## Règles du dépôt

Les règles à suivre pour modifier ce dépôt sont dans `AGENTS.md`.

## Feuille de route

Un chantier à la fois, poussé sur `main` quand ses tests (unitaires et navigateur) sont verts.

| Lot | Contenu | Usage |
|---|---|---|
| **WA.01** ✓ | Éditeur 3D de clips (os, clés, timeline, lecture), export GLB et fiche Store, tests navigateur et CI | Jeux, 3D |
| **WA.02** ✓ | Courbes d'animation : interpolation par clé (constante, linéaire, Bézier), éditeur de courbes, ease in / out | Tous |
| **WA.03** ✓ | **Dessin 2D image par image** : pinceaux vectoriels, calques, pelure d'oignon, images clés et intervalles | Cartoon, anime |
| **WA.04** ✓ | **Animation 2D par découpe** (cut-out) : pièces, pivots, os 2D, interpolation, synchro labiale par jeu de bouches | Cartoon, séries |
| **WA.05** ✓ | **Scène et caméra** : plans, caméra 2D (pan, zoom, rotation), parallaxe multiplan, décors ; caméra 3D du film (focale, clés, mouvements classiques) | Films |
| **WA.06** ✓ | **Son** : pistes audio, forme d'onde, calage des clés sur les dialogues et la musique | Films, anime |
| **WA.07** ✓ | **Rendu** : export PNG / séquence d'images, WebM (vidéo), GIF, avec réglages de cadence et de résolution | Films |
| **WA.08** ✓ | **VFX** : particules, éclairs, feu, fumée, lueurs, flou de mouvement, compositing de calques et fonds incrustés | Films, VFX |
| **WA.09** ✓ | **Retarget 3D** : appliquer un clip à un autre humanoïde (mêmes rôles d'os que l'Engine) | Jeux, 3D |
| **WA.10** ✓ | Animations 2D pour les jeux : feuilles de sprites et clips pour SpriteFrames / Animator 2D de l'Engine | Jeux 2D |
| **WA.11** ✓ | Bibliothèque de projets, modèles de plans, styles (anime, cartoon) comme simples préréglages | Tous |
| WA.12 | Publication directe dans le WarLike Store et WarLike Gaming | Diffusion |
