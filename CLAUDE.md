# Blop — contexte pour Claude

IA personnalisée de Zeyn (PWA, servie par GitHub Pages). JavaScript natif en modules ES, **aucune dépendance, aucun build**. README.md = description complète (à tenir à jour à chaque fonctionnalité).

## Règles de travail du propriétaire
- Réponses en français, courtes, sans jargon. Résultats soignés, **tests avant de dire « fini »**. Ne jamais prétendre avoir testé sur un vrai téléphone (tests dans Chromium/Playwright).
- Une fois testé : fusionner dans `main` et pousser (mise en ligne immédiate). Pas de PR sans demande. Si le SQL change, l'appliquer aussi dans Supabase (projet « Critical », tables `blop_*`) avant de pousser.
- Chaque changement servi : incrémenter `VERSION` dans `sw.js` et ajouter les nouveaux fichiers à `CORE`.
- Style : épuré, inspiré de ChatGPT et d'iOS (typographie système, clair/sombre automatique, Studio façon Réglages iOS). Ne pas reprendre le style néon de Critical.

## Architecture
- `js/app.js` discussion (barre latérale, fils `blop.chats.v1` en local, écriture mot à mot, connexion admin) ; `js/studio.js` Studio (importé à l'ouverture) ; `js/core.js` cerveau (Node + navigateur) ; `js/math.js` maths sans `eval` ; `js/face.js` dessin de Blop (`drawBlop`, `BlopView`) ; `js/api.js` Supabase + modèle ; `js/config.js` clé publique.
- `tools/train.mjs` entraînement (workflow `train.yml`, chaque heure, publie `model/model.json`) ; `tools/test.mjs` tests. Les phrases d'examen ont une graine fixe (7919) : ne pas la changer sans raison (les précisions ne se compareraient plus).
- Admin : `localStorage['blop.admin.v1']` = clé ; serveur : `blop_admin` (empreinte sha256), `blop_claim` (création la première fois seulement), fonctions admin `blop_set_conf`, `blop_teach`, `blop_forget`, `blop_misses_list`, `blop_miss_done`.
- Hooks de test : `window.__blop` (`S`, `send`, `newChat`, `openStudio`), `window.__studio.show(section)`.

## Tests
`node tools/test.mjs` ; SQL : voir README ; navigateur : Playwright préinstallé, mocker `**/rest/v1/rpc/*` et `**/model/model.json*`.
