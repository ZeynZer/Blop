# Blop — contexte pour Claude

IA personnalisée de Zeyn (PWA, servie par GitHub Pages). JavaScript natif en modules ES, **aucune dépendance, aucun build**. README.md = description complète (à tenir à jour à chaque fonctionnalité).

## Règles de travail du propriétaire
- Réponses en français, courtes, sans jargon. Résultats soignés, **tests avant de dire « fini »**. Ne jamais prétendre avoir testé sur un vrai téléphone (tests dans Chromium/Playwright).
- Une fois testé : fusionner dans `main` et pousser (mise en ligne immédiate). Pas de PR sans demande. Si le SQL change, l'appliquer aussi dans Supabase (projet « Critical », tables `blop_*`) avant de pousser.
- Chaque changement servi : incrémenter `VERSION` dans `sw.js` et ajouter les nouveaux fichiers à `CORE`.
- Style : épuré, inspiré de ChatGPT et d'iOS (typographie système, clair/sombre automatique, Studio façon Réglages iOS). Ne pas reprendre le style néon de Critical.

## Architecture
- `js/app.js` discussion (barre latérale, fils `blop.chats.v1` en local, écriture mot à mot, connexion admin) ; `js/studio.js` Studio (importé à l'ouverture) ; `js/core.js` cerveau (Node + navigateur) ; `js/math.js` maths sans `eval` ; `js/face.js` dessin de Blop (`drawBlop`, `BlopView`) ; `js/api.js` Supabase + modèle ; `js/config.js` clé publique.
- IA complète : `js/llm.js` (pilote, choix du modèle, Wikipédia en direct, `clean`) + `js/llm-worker.js` (transformers.js 4.3.2 depuis jsdelivr, WebGPU puis WASM). Dans `app.js`, `keep(r)` décide ce qui reste au cerveau rapide ; `think()` construit le contexte (`knowledgeFor`, `systemPrompt`, `settle` dans core.js). Réglages `conf.ia`. Modèles du plus gros au plus petit (`ORDER` : standard, leger, mini) ; le worker télécharge en flux dans le cache `transformers-cache` (même clé que transformers.js) avant `pipeline`. Garde-fou anti-boucle : `blop.llm.try` posé au début du chargement, effacé à la fin ; s'il reste au démarrage, l'app a planté → pas de relance auto, cran inférieur (`blop.llm.cap`). Ne jamais relancer automatiquement un chargement sans ce garde-fou. `sw.js` ajoute COOP/COEP aux pages (WASM multicœur) : toute ressource d'une autre origine doit passer en CORS.
- IA en ligne : fonction Edge `blop-chat` (Supabase, `verify_jwt` désactivé car clé publiable, déployée avec l'outil Supabase ; source dans `supabase/functions/blop-chat/`), relais vers Groq, flux texte brut. Clé Groq dans la table fermée `blop_secret` (jamais dans le dépôt). Limite visiteurs `blop_chat_allow` (rôle service seulement), réglages `conf.ia.serveur` / `conf.ia.limite`. Côté client : `LLM.cloud`, `LLM.C`, ordre en ligne → appareil → cerveau rapide dans `think()`.
- Mise en forme : `js/md.js` (`md`, `renderMath` ; KaTeX 0.19.1 depuis jsdelivr, CORS ok pour COEP). Messages de l'utilisateur affichés tels quels, réponses de Blop via `md`.
- Mon Blop : `S.base` = réglages de l'admin, `S.conf` = `mergeMine(base, blop.mine.v1)` pour un visiteur, `S.base` pour l'admin (`applyConf` après connexion/déconnexion). Studio en mode `local` (`openMine`) : sections look, emo, perso (partiel), style ; `diffMine` ne garde que les différences ; `ia.miennes` = consignes du visiteur (jamais `ia.consignes`, `serveur`, `limite`…).
- `tools/learn.mjs` étude Wikipédia → `model/savoir.json` (avant l'entraînement dans `train.yml`) ; sujets dans `blop_topics` (`blop_seen` public, `blop_topics_list` public).
- `tools/train.mjs` entraînement (workflow `train.yml`, chaque heure, publie `model/model.json`) ; `tools/test.mjs` tests. Les phrases d'examen ont une graine fixe (7919) : ne pas la changer sans raison (les précisions ne se compareraient plus).
- Admin : `localStorage['blop.admin.v1']` = clé ; serveur : `blop_admin` (empreinte sha256), `blop_claim` (création la première fois seulement), fonctions admin `blop_set_conf`, `blop_teach`, `blop_forget`, `blop_misses_list`, `blop_miss_done`.
- Hooks de test : `window.__blop` (`S`, `send`, `newChat`, `openStudio`), `window.__studio.show(section)`.

## Tests
`node tools/test.mjs` ; SQL : voir README ; navigateur : Playwright préinstallé, mocker `**/rest/v1/rpc/*` et `**/model/*.json*`. Pour essayer l'IA complète sans attendre : `conf.ia = { modele: 'perso', perso: 'onnx-community/SmolLM2-135M-Instruct-ONNX' }` (réponses absurdes, mais toute la chaîne tourne) ; Chromium doit passer par `HTTPS_PROXY` avec `bypass: 'localhost'`.
