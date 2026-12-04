# ChrisStudio — Architecture

> Dernière mise à jour : 2026-12-04

---

## Pipeline de génération vidéo

```
Sujet (texte libre)
    ↓
[1] GÉNÉRATION SCRIPT        Claude Opus 5.5 → JSON structuré (3 actes)
    ↓
[2] SUJETS & MÉTADONNÉES     Claude Opus 5.5 → titres YouTube, tags, description SEO
    ↓
[3] VOIX                     ElevenLabs → narration MP3 (voix par chaîne)
    ↓
[4] VISUELS IA               kie.ai / fal.ai → 1 image générée par plan narratif
    ↑ fallback Pexels si l'image IA échoue
    ↓
[5] TÉLÉCHARGEMENT           Téléchargement local des assets
    ↓
[6] SOUS-TITRES              subtitle-generator.ts → fichiers .srt (EN + FR optionnel)
    ↓
[7] MONTAGE VIDEO            FFmpeg → MP4 1080p 30fps (effets Ken Burns, transitions)
    ↓
[8] UPLOAD YOUTUBE           YouTube Data API v3 → publication programmée par chaîne
```

---

## Structure du code

```
src/
├── config/
│   ├── channels.ts              # Config des 3 chaînes (voix, style, prompts, pacing)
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
│   └── full-video-pipeline.ts   # Orchestration complète (toutes les étapes)
│
├── server.ts                    # Express + Socket.IO (interface web + progression)
└── cli.ts                       # Entrée CLI
```

---

## Chaînes configurées

| Chaîne | Style | Voice ID ElevenLabs | Visuels |
|--------|-------|---------------------|---------|
| `what-if` | Sci-fi / futuriste | `gnPxliFHTp6OK2tcoA6i` | Images IA bleutées |
| `human-odyssey` | Historique / documentaire | `QIhD5ivPGEoYZQDocuHI` | Images IA sépia/vintage |
| `classified-files` | Mystère / noir | `2gPFXx8pN3Avh27Dw5Ma` | Images IA désaturées |

---

## Technologies

| Composant | Technologie | Coût |
|-----------|-------------|------|
| Scripts & prompts IA | Claude Opus 5.5 (`@anthropic-ai/sdk`) | ~0.10–0.30 EUR |
| Voix | ElevenLabs (`eleven_multilingual_v2`) | ~0.50–1.50 EUR |
| Images IA (principal) | kie.ai (`z-image` par défaut) ou fal.ai | ~2–3 EUR (~90 images) |
| Images stock (secours) | Pexels API | Gratuit |
| Montage | FFmpeg | Gratuit |
| Sous-titres | subtitle-generator.ts (interne) | Gratuit |
| Upload | YouTube Data API v3 | Gratuit |
| **Total estimé** | | **~3–5 EUR/vidéo** |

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
npm run generate:full what-if "Et si l'IA..."        # Pipeline CLI complet
npm run generate:full human-odyssey "Les Romains..."
npm test                                              # Vitest
npm run build                                         # Compilation TypeScript
```

---

## Statut des fonctionnalités

| Fonctionnalité | Statut |
|----------------|--------|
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
- [HANDOFF.md](../HANDOFF.md) — Passation de session (historique + prochaines tâches)
