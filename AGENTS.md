# Règles du dépôt — WarLike ANIMATED

## Ce dépôt

Un studio d'animation dans le navigateur, en 2D et en 3D : animation de personnages riggés (GLB), dessin image par image, pantin 2D, timeline, caméras et export vers WarLike Engine et le WarLike Store. Les sources sont dans `public/` ; `npm run build` assemble `dist/` (site, three.js copié depuis `node_modules`, en-têtes Cloudflare Pages).

## Avant de proposer un changement

```sh
npm ci
npm test
npm run test:browser    # construit dist/ puis joue le site dans Chromium
```

## Interdit ici

- Envoyer une œuvre, un modèle ou un projet vers un serveur : tout reste dans le navigateur, les œuvres appartiennent à leurs auteurs (WL-LOCAL-001).
- Fournir ou imposer une histoire ou un personnage ; ajouter un exemple sans licence libre et sans ligne dans `public/samples/ATTRIBUTION.txt` (WL-REPO-004).
- Annoncer un format d'export ou un atelier qui n'est pas réellement produit et testé (WL-HONEST-001). Le GLB exporté reste un GLB standard, avec tous ses clips.
- Casser la relecture d'un `.animated.json`, d'un `.animated2d.json`, d'un travail enregistré automatiquement ou d'une fiche `store.json` sans migration (WL-DATA-001, WL-COMPAT-001).
- Écrire `dist/_headers` à la main, y mettre `'unsafe-inline'` ou affaiblir la politique générée par `scripts/build.mjs` ; un script écrit dans la page, un `onclick="…"`, un style en ligne (WL-WEB-004).
- Charger three.js ou une autre bibliothèque depuis un CDN, ou changer sa version sans mettre `package-lock.json` à jour et rejouer `npm run test:browser`.
- Committer `dist/` ou `node_modules/`.

## Autorisations

- Travail sur branche dédiée ; cinq pull requests ouvertes au plus (WL-PR-005).
- Ouvrir une PR, fusionner, modifier `main`, déployer ou toucher à Cloudflare : autorisation explicite du propriétaire (WL-PR-006).

## Règles communes

Ce dépôt suit la bible de production WarLike (dépôt `WarLike-Bible-`). Quand les capacités changent, le README et la version changent dans la même PR (WL-WORK-004).
