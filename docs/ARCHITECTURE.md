# ChrisStudio — Architecture

> Dernière mise à jour : 2026-12-04

---

## Pipeline de production (le studio)

Chaque vidéo traverse la société de production décrite dans [STUDIO.md](STUDIO.md) :

```
Sujet (facultatif)
    ↓
[1] SHOWRUNNER         commande d'épisode (angle, thèse) selon la bible de la chaîne
[2] CONFORMITÉ         contrôle du sujet → escalade si bloqué
[3] DOCUMENTALISTE     recherche web (Claude + web_search) → dossier sourcé
[4] SCÉNARISTE         script à partir du dossier uniquement
    ↳ VÉRIFICATEUR     faits contrôlés → renvoi si problème critique ou majeur
    ↳ RÉDACTION        accroche, structure, rythme → renvoi (3 versions max, puis escalade)
[5] DIRECTION ARTIST.  palette, motifs, règle « pas de personne réelle identifiable »
[6] POST-PRODUCTION    voix ElevenLabs → images IA (kie.ai/fal.ai, Pexels en secours) → FFmpeg 1080p → sous-titres
[7] LOCALISATION       traduction + pistes audio FR / ES ajustées à la durée de la vidéo
[8] PACKAGING          titre, miniature, description avec chapitres + sources + mention IA
[9] CONFORMITÉ         contrôle éditorial et technique final → veto possible
[10] CHRISTOPHE        dossier de relecture → approuver ou renvoyer avec notes
    ↓
Publication YouTube (refusée par le serveur sans approbation)
```

Le contrôleur de gestion vérifie le budget avant chaque étape payante. Le journal `output/productions/<id>/journal.json` trace chaque décision.

---

## Structure du code

```
src/
├── studio/
│   ├── charters/*.md            # Chartes de mission, une par rôle
│   ├── bibles/*.md              # Bibles des 3 chaînes
│   ├── roles/*.ts               # Showrunner, documentaliste, scénariste, vérificateur, rédaction,
│   │                            #   direction artistique, localisation, packaging, conformité
│   ├── role-runner.ts           # Charte + bible + tâche → livrable JSON validé (zod), 1 correction max
│   ├── production-director.ts   # Portes de qualité, renvois, escalades
│   ├── production-journal.ts    # Journal, livrables et dossier de relecture par vidéo
│   ├── cost-ledger.ts           # Contrôleur de gestion
│   └── review.ts                # Dossier de relecture (review.md)
│
├── config/
│   ├── channels.ts              # Config des 3 chaînes (voix, style visuel, rythme)
│   └── youtube-channels.ts      # IDs YouTube (UC...), handles, catégories
│
├── services/
│   ├── claude-client.ts         # Client Anthropic centralisé (claude-opus-5-5)
│   ├── script-generator.ts      # Scripts IA (3 actes, micro-hooks, sections visuelles)
│   ├── topic-generator.ts       # Génération automatique de sujets par IA
│   ├── youtube-metadata-generator.ts  # Titres, descriptions, tags SEO
│   │
│   ├── elevenlabs-voice-generator.ts  # Synthèse vocale ElevenLabs
│   ├── voice-generator-factory.ts     # Factory : choisit le moteur voix
│   ├── voice-generator.ts             # Interface commune
│   │
│   ├── ai-visual-collector.ts   # Collecte images IA par plan (kie.ai/fal.ai + fallback Pexels)
│   ├── image-prompt-writer.ts   # Narration → prompts d'images IA (via Claude)
│   ├── kie-image-generator.ts   # API kie.ai (createTask + polling)
│   ├── fal-image-generator.ts   # API fal.ai (alternative)
│   ├── asset-collector.ts       # Pexels API (secours ou VISUAL_SOURCE=pexels)
│   ├── asset-downloader.ts      # Téléchargement parallèle avec gestion timeout
│   ├── asset-library.ts         # Bibliothèque locale d'assets réutilisables
│   ├── asset-cleanup.ts         # Suppression automatique des assets anciens
│   │
│   ├── subtitle-generator.ts    # Génération SRT (EN toujours, FR si FRENCH_SUBTITLES_LIMIT)
│   │
│   ├── video-composer.ts        # FFmpeg : assemblage MP4 1080p
│   ├── visual-effects-engine.ts # 8+ effets visuels (Ken Burns, zoom, dissolve…)
│   ├── dynamic-pacing-engine.ts # Durée adaptive par plan (2–12s selon rythme chaîne)
│   ├── music-manager.ts         # Musique de fond + auto-ducking (assets non fournis)
│   ├── sound-design-manager.ts  # SFX (assets non fournis)
│   │
│   ├── scheduler-db.ts          # Planification vidéos (scheduler.json, schedules.json)
│   ├── video-scheduler.ts       # Déclenchement automatique selon planning
│   ├── prepublish-validator.ts  # Validation avant publication
│   ├── youtube-uploader.ts      # Upload YouTube Data API v3 (OAuth par chaîne)
│   └── youtube-publish-store.ts # Suivi des publications
│
├── workflows/
│   └── full-video-pipeline.ts   # Post-production d'un script validé (renderEpisode)
│
├── server.ts                    # Express + Socket.IO (interface web + progression)
└── cli.ts                       # Entrée CLI
```

---

## Chaînes configurées

| Chaîne | Thème | Voice ID ElevenLabs | Visuels |
|--------|-------|---------------------|---------|
| `rise-and-ruin` | Ascension et chute d'entreprises | `gnPxliFHTp6OK6tcoA6i` | Bureaux, skylines, sarcelle et ambre |
| `failure-point` | Catastrophes industrielles, ton sobre | `2gPFXx8pN3Avh27Dw5Ma` | Reconstitutions techniques, acier et béton |
| `human-odyssey` | Vie quotidienne dans l'histoire | `QIhD5ivPGEoYZQDocuHI` | Scènes d'époque, lumière dorée |

---

## Technologies

| Composant | Technologie | Coût |
|-----------|-------------|------|
| Recherche, scripts, contrôles | Claude Opus 5.5 (`@anthropic-ai/sdk`) | ~1–2 EUR |
| Voix | ElevenLabs (`eleven_multilingual_v2`) | ~2 EUR |
| Images IA (principal) | kie.ai (`z-image` par défaut) ou fal.ai | ~2–3 EUR (~90 images) |
| Images stock (secours) | Pexels API | Gratuit |
| Montage | FFmpeg | Gratuit |
| Sous-titres | subtitle-generator.ts (interne) | Gratuit |
| Upload | YouTube Data API v3 | Gratuit |
| **Total estimé** | | **~5–7 EUR/vidéo** |
| Option pistes FR / ES (`DUB_LANGUAGES=fr,es`) | ElevenLabs + traduction Claude | +4–5 EUR |

---

## Variables d'environnement clés

```env
# Obligatoires
ANTHROPIC_API_KEY=     # Claude — scripts, prompts images, métadonnées
ELEVENLABS_API_KEY=    # Voix
KIE_API_KEY=           # Images IA (recommandé) — kie.ai
# ou : FAL_KEY=        # Images IA alternative — fal.ai

# Optionnelles mais utiles
PEXELS_API_KEY=        # Fallback images stock
VISUAL_SOURCE=ai       # "ai" (défaut) ou "pexels" pour forcer le stock

# YouTube (OAuth, un token par chaîne)
YOUTUBE_OAUTH_CLIENT_PATH=./secrets/youtube_oauth_client.json
```

Voir `.env.example` pour la liste complète et documentée.

---

## Flux de données détaillé

```
channels.ts
  └─ channelId → config (voix, style, pacing, prompts)
        │
        ▼
script-generator.ts (Claude)
  └─ script JSON : [{text, duration, searchQuery, visualType}, ...]
        │
        ├──▶ elevenlabs-voice-generator.ts → narration.mp3
        │
        ├──▶ image-prompt-writer.ts (Claude) → prompts par plan
        │       └──▶ ai-visual-collector.ts
        │               ├── kie-image-generator.ts (principal)
        │               ├── fal-image-generator.ts (alternatif)
        │               └── asset-collector.ts (Pexels, secours)
        │
        ├──▶ subtitle-generator.ts → narration.srt
        │
        └──▶ video-composer.ts (FFmpeg)
                ├── visual-effects-engine.ts
                ├── dynamic-pacing-engine.ts
                └── → output/videos/<channel>/<topic>.mp4
                        └──▶ youtube-uploader.ts → YouTube
```

---

## Commandes principales

```bash
npm run server:dev                                    # Interface web (http://localhost:3000)
npm run generate:full rise-and-ruin "How Blockbuster lost to Netflix"  # Production complète
npm run generate:full failure-point                                    # Le showrunner choisit
npm test                                              # Vitest
npm run build                                         # Compilation TypeScript
```

---

## Statut des fonctionnalités

| Fonctionnalité | Statut |
|----------------|--------|
| Studio : rôles, portes de qualité, journal | OK |
| Validation humaine avant publication | OK |
| Pistes audio FR / ES | OK |
| Génération script Claude Opus 5.5 | OK |
| Voix ElevenLabs | OK |
| Images IA par plan (kie.ai/fal.ai) | OK |
| B-roll Pexels (secours) | OK |
| Montage FFmpeg 1080p | OK |
| Sous-titres SRT | OK |
| Upload YouTube OAuth | OK |
| Scheduler automatique | OK |
| Interface web + Socket.IO | OK |
| Génération sujets automatique | OK |
| Musique de fond | En attente d'assets MP3 |
| SFX | En attente d'assets |

---

## Documentation

- [README.md](../README.md) — Guide d'installation et d'utilisation
- [QUICKSTART.md](QUICKSTART.md) — Démarrage rapide
- [STUDIO.md](STUDIO.md) — Organisation du studio, portes de qualité, ton rôle de validation
- [HANDOFF.md](../HANDOFF.md) — Passation de session (historique + prochaines tâches)
