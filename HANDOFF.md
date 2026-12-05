# Passation ChrisStudio — à lire avant de toucher au code

Branche de travail : `claude/nice-ritchie-bfw4y4` (pas encore fusionnée dans `main`).
Le PC de l'utilisateur (Windows, `C:\Users\artir\Documents\ChrisStudio-main`) est sur cette branche ; il récupère le code avec `git pull`.
L'utilisateur (Christophe) parle français, veut des réponses directes, et lance tout lui-même sur son PC : cette session cloud n'a accès ni à son disque, ni à ses clés, ni à ses chaînes YouTube.

---

## 1. Les 3 dernières choses terminées

### a) Nouveau tableau de bord (commit `6f28355`)
Une page unique, sobre (thème clair/sombre auto, pas de dégradé ni d'emojis) avec deux vues :
- **Studio** : Produire (chaîne, sujet, bouton Suggérer, progression en 5 étapes + journal), liste des Vidéos (statut, fichiers, bouton Publier = seul chemin de publication), panneau Chaînes (abonnés, vues, dernières vidéos via l'API YouTube).
- **Calendrier** : consultation seule (vidéos générées en contour, vidéos YouTube en plein). Aucune planification.

Supprimé : faux aperçu de miniature, cases d'options par vidéo, fausses stats, carte Informations, rafraîchissement toutes les 30 s, page calendrier séparée (`calendar.html` redirige vers `/#calendrier`).

Fichiers : `public/index.html`, `public/app.js`, `public/styles.css`, `public/calendar.html`, `public/README.md` (supprimé : `public/calendar.js`), `src/server.ts` (`/api/history` enrichi : `projectId`, `subtitles.{en,fr}`, `youtube` ; nouvel endpoint `GET /api/videos/:id/metadata` qui génère titre/description/tags avec Claude et les met en cache dans `output/meta/<projectId>.youtube.json`).

### b) Sous-titres EN + FR (commit `49b81e4`)
- La voix passe par l'endpoint ElevenLabs `/with-timestamps`. L'alignement par caractère est enregistré dans `output/audio/<projectId>.alignment.json`. Repli automatique sur l'endpoint classique si l'appel échoue (le timing est alors estimé).
- Chaque vidéo reçoit `output/videos/<projectId>.en.srt`. Les **10 premières vidéos de chaque chaîne** reçoivent aussi `<projectId>.fr.srt` (traduction Claude) : c'est la demande de l'utilisateur pour comprendre le contenu. Réglable avec `FRENCH_SUBTITLES_LIMIT`. La vidéo publiée reste en anglais.
- `npm run subtitles <projectId>` crée les sous-titres d'une vidéo existante (timing estimé si elle date d'avant l'alignement).

Fichiers : `src/services/subtitle-generator.ts` (nouveau), `src/services/elevenlabs-voice-generator.ts`, `src/workflows/full-video-pipeline.ts` (`writeSubtitles`, `subtitlesForProject`, `narrationText` stocké dans le manifeste), `src/cli.ts`, `package.json`, `.env.example`, `src/__tests__/subtitles.test.ts`.

### c) YouTube multi-chaînes + statistiques (commit `1edaacd`, puis `13493ab`)
- Une connexion OAuth par chaîne, dans `secrets/youtube_tokens_<channel>.json`. Au retour OAuth, le code vérifie que l'identifiant de la chaîne autorisée correspond à celui attendu (erreur `WRONG_CHANNEL` sinon). Les **3 chaînes sont connectées** sur le PC de l'utilisateur.
- L'upload envoie explicitement : langue `en`, catégorie (27 Education, 24 Entertainment pour classified-files), `selfDeclaredMadeForKids=false`, `embeddable=true`, `containsSyntheticMedia=true` (déclaration IA ; si l'API refuse le champ, l'upload repart sans et un avertissement est affiché), visibilité privée par défaut.
- `GET /api/youtube/channels` renvoie, pour chaque chaîne, la connexion et les statistiques.
- Chaîne `what-if` renommée « What If Science » dans `src/config/channels.ts` (validé par l'utilisateur).

Fichiers : `src/services/youtube-uploader.ts`, `src/config/youtube-channels.ts` (nouveau : correspondance chaîne ChrisStudio → identifiant UC…, handle, catégorie), `src/server.ts`, `src/schemas/api.ts`, `src/config/channels.ts`, `src/services/script-generator.ts`, `src/__tests__/youtube-channels.test.ts`.

| Chaîne ChrisStudio | YouTube | Handle | ID |
|---|---|---|---|
| what-if | What If Science | @WhatIfScienceDoc | UCg5KvEQBZ90dsk5O0lXlqeg |
| human-odyssey | The Human Odyssey | @HumanOdysseyDoc | UCWzrIQhDt6IKyVHroDoRWGw |
| classified-files | Classified Files (chaîne personnelle du compte) | @ClassifiedFilesDoc | UCp3fqxkp3kgFJu33gpdcUtA |

---

## 2. Le problème ouvert le plus important

**Personne n'a encore jugé la qualité d'une vidéo, et le nouveau code n'a jamais tourné en vrai.**
- Une seule vidéo complète existe : `human-odyssey-1795769649096` (« The Day Rome Finally Died: The Fall of Constantinople »), générée avant les sous-titres et avant le nouveau tableau de bord. L'utilisateur ne l'a pas encore évaluée : exactitude des faits, qualité des images kie.ai `z-image`, voix, rythme, durée.
- Ni l'endpoint ElevenLabs `/with-timestamps`, ni la traduction des sous-titres, ni le nouveau tableau de bord, ni l'endpoint de métadonnées n'ont tourné avec de vraies clés. Les tests (95 au vert) utilisent des données factices.
- Erreur de l'utilisateur à corriger en premier : il a lancé `npm run subtitles human-odyssey-human-odyssey-1795769649096` (préfixe doublé). La bonne commande est `npm run subtitles human-odyssey-1795769649096`.

Prochaine étape : faire générer les sous-titres de cette vidéo, la faire regarder dans VLC avec les sous-titres FR, recueillir son avis, puis régler les prompts (`script-generator.ts`, `image-prompt-writer.ts`, `aiImageStyle` dans `channels.ts`) avant de produire en série. Rien ne « s'auto-améliore » : la qualité progresse uniquement par ses retours.

Autres points ouverts, par priorité :
1. **Audit de l'API YouTube non demandé.** Tant que le projet Google Cloud n'est pas audité, toute vidéo envoyée par l'API reste privée et ne peut pas être rendue publique. Il faut publier à la main dans Studio (et répondre « Oui » à « Contenu altéré ou synthétique ») jusqu'à l'audit.
2. **Application OAuth en mode « Testing ».** Les connexions expirent tous les 7 jours. Il faut la passer « In production ».
3. **Secret client OAuth exposé.** Il apparaît sur une capture d'écran collée dans la conversation précédente. Il faut le remplacer dans Google Cloud (Ajouter un code secret, remplacer `secrets/youtube_oauth_client.json`, désactiver l'ancien).
4. **Disque presque plein.** Moins de 6 Go libres sur C:, et chaque vidéo produit 0,5 à 1 Go. Aucun nettoyage automatique n'est actif (`asset-cleanup.ts` existe mais n'est démarré nulle part).
5. `npm audit` signale 36 vulnérabilités dans les dépendances. Rien n'a été traité ; ne pas lancer `npm audit fix --force` sans tester.
6. L'utilisateur veut à terme « tout en auto ». Le planificateur (`AUTO_SCHEDULER`) est désactivé volontairement : ne pas l'activer avant validation de la qualité ET audit YouTube. Ses horaires par défaut (`scheduler-db.ts`) prévoient 9 vidéos par semaine, alors que l'objectif est de 2 à 3.

---

## 3. Avertissements avant de toucher au code

- **Règle du projet (`CLAUDE.md`) : demander l'accord de Christophe avant toute modification de `src/config/channels.ts`.** Le mapping YouTube est volontairement dans `src/config/youtube-channels.ts`.
- **Chaque génération coûte de l'argent réel** : Claude Opus 5.5 pour le script, ElevenLabs (quota limité), kie.ai (environ 90 images par vidéo). Ne jamais lancer de génération, ni de `recompose --new-images`, sans demande explicite. `npm run recompose` réutilise les images déjà sur le disque.
- **L'utilisateur est sur Windows**, et alterne entre cmd et PowerShell : `%USERPROFILE%` ne marche pas dans PowerShell (utiliser `$env:USERPROFILE`). Toujours lui donner des commandes une par une, depuis `C:\Users\artir\Documents\ChrisStudio-main`.
- **FFmpeg 8.0.1** sur son PC. Le code de montage date d'avant FFmpeg 8 ; la première vidéo est passée, mais surveiller les erreurs de filtres.
- **Le chargement de `.env` remplace les variables système** (`src/load-env.ts`, `override: true`), car une ancienne `ANTHROPIC_API_KEY` système masquait la bonne. `npm run check:keys` diagnostique les clés sans les afficher : à utiliser au moindre 401.
- **kie.ai renvoie ses erreurs avec un HTTP 200** et un `code` dans le corps : toujours vérifier `code` (voir `kie-image-generator.ts`).
- **Ne jamais demander de clés ni de contenu de `secrets/` dans le chat.** L'utilisateur a déjà collé des captures contenant des secrets partiels ou complets.
- **Forfait Pro de l'utilisateur proche de sa limite hebdomadaire**, partagée entre Claude, Claude Design et Claude Code. Rester concis, éviter les refontes inutiles.
- Le schéma `generateVideoSchema` accepte encore `enableMusic` / `enableVisualEffects` / `enableColorGrading` ; l'interface ne les envoie plus (valeurs par défaut : activées).

---

## 4. `.env` à configurer sur le PC Windows

Fichier : `C:\Users\artir\Documents\ChrisStudio-main\.env`. Une ligne `NOM=valeur` par variable, sans guillemets, sans espaces, sans `$env:` ni commandes. Valeurs connues et vérifiées par `npm run check:keys` (tout au vert) :

```env
# Obligatoires
ANTHROPIC_API_KEY=sk-ant-api03-...        # ~106 caractères, compte console.anthropic.com (crédits prépayés, distinct de l'abonnement Claude)
KIE_API_KEY=...                           # 32 caractères, kie.ai/api-key ; active les images IA (modèle z-image par défaut)
ELEVENLABS_API_KEY=sk_...                 # ~51 caractères, permission Text to Speech
PORT=3000
NODE_ENV=development

# Recommandé (roue de secours si une image IA échoue ; absent actuellement)
PEXELS_API_KEY=...

# Optionnels (valeurs par défaut entre parenthèses)
# ANTHROPIC_MODEL=claude-opus-5-5
# KIE_IMAGE_MODEL=z-image                 # ou flux-2/pro-text-to-image si la qualité est insuffisante
# IMAGE_CONCURRENCY=4
# VISUAL_SOURCE=ai                        # ai (si KIE_API_KEY ou FAL_KEY présent) ou pexels
# FRENCH_SUBTITLES_LIMIT=10
# YOUTUBE_DECLARE_SYNTHETIC=true
# AUTO_SCHEDULER=false                    # NE PAS activer pour l'instant
# LOG_LEVEL=info
```

Hors `.env`, déjà en place sur le PC :
- `secrets\youtube_oauth_client.json` : client OAuth « Desktop app » du projet Google Cloud `chrisstudio` (à remplacer à cause de l'exposition, voir 2.3) ;
- `secrets\youtube_tokens_what-if.json`, `..._human-odyssey.json`, `..._classified-files.json` : les 3 connexions YouTube ;
- FFmpeg 8.0.1 dans le PATH.

Commandes utiles : `npm start` (tableau de bord sur http://localhost:3000), `npm run generate:full <channel> "<topic>"`, `npm run subtitles <projectId>`, `npm run recompose <channel> <projectId>`, `npm run check:keys`, `npm test`.
