# Blop

Une petite IA personnalisée, façon ChatGPT mais faite sur mesure : son créateur lui apprend ce qu'elle doit savoir, choisit son apparence, ses émotions, ses automatismes et ses capacités de calcul. Elle **s'entraîne en continu sur GitHub** et peut activer un **vrai modèle de langage ouvert** qui tourne directement sur l'appareil.

Application web installable (PWA), JavaScript natif en modules ES, **aucun build** (seul le cerveau complet charge transformers.js depuis un CDN, à la demande). Servie par GitHub Pages.

## Ce que fait Blop
- **IA complète** (`js/llm.js`, `js/llm-worker.js`) : un vrai modèle de langage ouvert (standard : LFM3 1,7 milliard de paramètres, ~1,1 Go ; léger : LFM2 700 millions, ~0,5 Go, celui des téléphones ; mini : LFM2 350 millions, ~0,26 Go ; ou tout modèle ONNX de Hugging Face), téléchargé **une seule fois** puis gardé sur l'appareil, qui tourne chez le visiteur sur sa carte graphique (WebGPU ; sans elle : Qwen3 0,6 milliard sur le processeur, plus lent et moins fort ; gratuit, sans clé, conversations privées). Activation d'un geste (carte de l'accueil ou nom de Blop en haut) ; « automatique » choisit le standard sur ordinateur avec WebGPU et le léger sur téléphone. Le modèle est téléchargé en flux directement dans le cache du navigateur (jamais entier en mémoire) ; si l'app se ferme quand même pendant le chargement (mémoire du téléphone), Blop ne relance pas tout seul au redémarrage et propose le modèle plus petit. Il reçoit à chaque question : la personnalité, l'humeur, le prénom, les consignes de l'admin, les **leçons proches**, le **savoir étudié** et, pour les questions de connaissances, l'**article Wikipédia** trouvé en direct (source affichée sous la réponse). Écriture en direct, bouton stop, Markdown (listes, code, gras). Restent prioritaires : automatisations, calculs exacts, prénom, leçons sûres, heure et date. Sans lui, le cerveau rapide ci-dessous répond seul.
- **Discussion** au style épuré (inspiré de ChatGPT et d'iOS) : clair/sombre automatique, typographie système, plusieurs discussions gardées sur l'appareil (barre latérale), réponses qui s'écrivent mot à mot, suggestions à l'accueil, boutons de réponse rapide, copie d'une réponse. Fonctionne hors-ligne après la première visite (`sw.js`).
- **Comprendre** (`js/core.js`, tout dans le navigateur) — chaîne de réponse :
  1. **Automatisations** (règles de l'admin : « contient », « commence par », « exactement », expression régulière, accueil, « quand il ne sait pas » ; réponses au hasard, émotion, boutons, plages horaires, priorité, variables `{nom}`, `{blop}`, `{heure}`, `{date}`, `{jour}`, `{humeur}`, `{question}`, `{hasard:a|b}`, `{calc:6*7}`) ;
  2. **Mémoire** (« je m'appelle … ») ;
  3. **Maths** (`js/math.js`, sans `eval`) : calculs en français ou en symboles, priorités, puissances, racines, pourcentages, factorielles, modulo, fonctions (sin, cos, log, exp… en radians ou degrés), équations du 1ᵉʳ et 2ᵉ degré avec étapes (autres : recherche numérique), conversions (longueur, masse, durée, volume, vitesse, données, températures), nombres premiers, diviseurs, décomposition, PGCD, PPCM ;
  4. **Savoir** : un **réseau de neurones** entraîné sur GitHub (traits hachés : radicaux, paires de mots, morceaux de 3 lettres → 2 048 entrées → 48 neurones → un neurone par sujet + « hors sujet ») **et** une recherche directe dans les leçons (TF-IDF, correction des fautes de frappe, synonymes, abréviations SMS, couverture des mots importants) : une leçon toute neuve est comprise **immédiatement**, avant même l'entraînement ;
  5. textes et faits lus (la phrase la plus utile d'un article collé, ou du savoir étudié seul sur Wikipédia) ;
  6. **bavardage de base** (salut, ça va, l'heure, la date, blagues…, remplaçable par des leçons) ;
  7. **rêverie** (petit modèle de texte construit sur ce qu'il a lu, si la créativité est activée) ;
  8. « je ne sais pas » (phrases personnalisées) — la question est envoyée, anonyme, dans la boîte **À apprendre** de l'admin.
- **Émotions** : humeur qui évolue (et s'apaise), déclenchée par les leçons, les automatisations ou les mots de la personne ; chaque émotion a son visage (yeux, bouche), sa couleur de halo, son émoji, ses petites phrases et ses particules.
- **Apparence** (`js/face.js`) : une gelée vivante dessinée au canvas (forme goutte/bulle/cube mou/étoile/nuage, deux couleurs, brillance, halo, gélatine qui tremble, yeux, pupilles, bouche, joues, accessoires : antenne, couronne, chapeau, nœud, cornes, auréole, lunettes, casque, fleur), qui cligne des yeux, respire et parle.

## Studio (admin)
Barre latérale › **Administration** : la première fois, on choisit une **clé admin** (12 caractères au moins ; seule son empreinte est stockée ; elle ne peut pas être récupérée). Ensuite **Studio**, présenté comme les Réglages d'iOS :
À apprendre (questions inconnues des visiteurs, regroupées, à traiter d'un geste) · Leçons (question/réponse avec plusieurs formulations et plusieurs réponses au choix, faits, textes à lire ; recherche ; import rapide `question => réponse`) · Apparence (aperçu vivant, palettes) · Émotions · Automatisations (avec testeur) · Maths (chaque capacité activable, précision, essai) · Personnalité (nom, présentation, accueil, suggestions, émojis, créativité, exigence, bavardage de base, phrases d'ignorance, synonymes) · IA complète (marche/arrêt, modèle, Wikipédia, téléchargement d'office sur ordinateur, imagination, longueur, consignes, savoir étudié et auto-évaluation, sujet à étudier) · Entraînement (version du cerveau, compréhension, courbe des séances). Dans la discussion, l'admin voit d'où vient chaque réponse et peut la **corriger** : Blop retient tout de suite.

## Entraînement continu sur GitHub
`.github/workflows/train.yml` tourne **chaque heure** (et à la main : Actions › Entraînement de Blop › Run workflow) : `tools/train.mjs` lit les leçons et réglages (Supabase, `blop_get`), invente des milliers de variantes de chaque question (fautes, mots en plus ou en moins, synonymes, ordre changé), entraîne le réseau 8 minutes en repartant du cerveau précédent et publie `model/model.json` **seulement** s'il y a de nouvelles leçons ou s'il comprend mieux des phrases d'examen jamais vues (toujours les mêmes, pour comparer). Historique des séances dans le modèle (courbe du Studio).

Juste avant, **`tools/learn.mjs` étudie seul** : il lit les sujets abordés par les visiteurs (titres des articles Wikipédia consultés pour leur répondre, et sujets ajoutés par l'admin ; `blop_topics_list`), apprend l'introduction de chaque nouvel article, plus quelques sujets voisins des plus demandés (curiosité), s'auto-évalue (retrouve-t-il chaque sujet sans l'IA complète ?) et publie `model/savoir.json` (600 sujets au plus, les plus demandés d'abord). Ce savoir nourrit l'IA complète et le cerveau rapide, sans intervention de l'admin.

## Données
Supabase, projet « Critical » (tables `blop_*`, indépendantes du jeu) : `supabase/schema.sql`, fichier unique rejouable. Tables fermées, tout passe par des fonctions (`security definer`). Lecture publique des leçons et réglages (`blop_get`) : l'entraînement les lit et le cerveau est publié dans ce dépôt public, **n'y mettre rien de secret**. Questions inconnues : texte seul, sans rien sur la personne, 1 000 au plus. Sujets étudiés (`blop_topics`) : titres d'articles seulement, 2 000 au plus.

## Tests
```
node tools/test.mjs                       # maths, compréhension, émotions, automatisations, réseau
node tools/train.mjs --file l.json --out /tmp/m.json --minutes 0.2   # entraînement hors ligne
node tools/learn.mjs --file sujets.json --out /tmp/s.json    # étude Wikipédia hors Supabase
python3 -m http.server 8000               # essai local (WebGPU ou processeur ; en ligne, sw.js isole la page pour calculer sur plusieurs cœurs)
```
Tests SQL : base PostgreSQL vierge, `create role anon nologin; create role authenticated nologin;`, puis `supabase/schema.sql` (deux fois) et `supabase/tests/blop.sql`. Les mêmes tests tournent sur GitHub (`tests.yml`).
