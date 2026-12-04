# Passation de session — ChrisStudio

> Document de continuité entre sessions Claude.
> Rédigé le 2026-12-04 depuis la session `Toulouse790/youtube-creator-studio`.

---

## Ce qui a été fait dans la session précédente (compte Toulouse790)

Le dépôt de travail était `Toulouse790/youtube-creator-studio` (maintenant renommé `Toulouse790/ChrisStudio`).
7 pull requests ont été fusionnées sur la branche `claude/repo-audit-Vuz5B` → `main`.

### Commits réalisés (du plus ancien au plus récent)

| Commit | Description |
|--------|-------------|
| `7f5a394` | Remplacement de Edge TTS par ElevenLabs (voix pro) |
| `08b46bd` | Ajout des moteurs de production vidéo pro (effets visuels, pacing, musique, SFX) |
| `1e77a97` | Intégration de tous les moteurs dans le composer et le pipeline |
| `9326d8c` | Refonte complète de l'interface web en français |
| `6d79cdc` | Génération automatique de sujets par IA |
| `deaf0bc` | Police Inter, focus-visible, scroll smooth, Socket.IO 4.8.1 |
| `f2d8120` | **Audit production P0/P1/P2** : sécurité (JWT, bcrypt), stabilité, infra |
| `2c32251` | **Fix critique** : `scheduler-db.ts` auto-crée les fichiers JSON manquants |
| `0550962` | **Fix WCAG AA** : 7 corrections de contraste dans `styles.css` |
| `8ec3e6a` | README complet en français avec coûts, architecture, stack technique |

### Clés API configurées sur le PC de l'utilisateur (.env)

```
PEXELS_API_KEY=<clé configurée sur le PC — voir .env local>
ELEVENLABS_API_KEY=<clé configurée sur le PC — voir .env local>
OPENAI_API_KEY=   ← N'était pas nécessaire ici (ce repo utilise Claude)
```

---

## État de CE repo (MyFitHero/ChrisStudio) au moment de la passation

### Stack technique (plus avancée que Toulouse790)

| Composant | Toulouse790 | MyFitHero (ce repo) |
|-----------|-------------|----------------------|
| Scripts IA | GPT-4o (OpenAI) | **Claude Opus 5.5** (Anthropic) |
| Visuels | Pexels uniquement | **Images IA** kie.ai / fal.ai + Pexels secours |
| Voix | ElevenLabs | ElevenLabs (identique) |
| Montage | FFmpeg 1080p | FFmpeg 1080p (identique) |
| Sous-titres | Non | **subtitle-generator.ts** |
| Interface CSS | Dark mode sombre | **Light + Dark mode** système |
| Coût/vidéo | ~0.60–1.70 EUR | ~3–5 EUR (images IA) |

### Services supplémentaires dans MyFitHero (absents dans Toulouse790)

```
src/services/
├── claude-client.ts        # Client Claude centralisé (@anthropic-ai/sdk)
├── ai-visual-collector.ts  # Collecte images IA par plan (kie.ai/fal.ai)
├── image-prompt-writer.ts  # Narration → prompts d'images IA
├── kie-image-generator.ts  # API kie.ai (createTask + polling)
├── fal-image-generator.ts  # API fal.ai (alternative)
└── subtitle-generator.ts   # Génération automatique de sous-titres
```

### Fixes déjà présents dans MyFitHero (pas besoin de réappliquer)

- ✅ `scheduler-db.ts` : auto-création des fichiers JSON manquants (déjà présent)
- ✅ Interface CSS redesignée avec light/dark mode natif

### Choses à vérifier / mettre à jour

- ⚠️ `docs/ARCHITECTURE.md` est **OBSOLÈTE** — mentionne encore Edge TTS et Claude Sonnet 4
- ⚠️ Le contraste WCAG AA du nouveau CSS (light/dark) n'a pas été vérifié
- ⚠️ `docs/PEXELS_SETUP.md` date de la version initiale Edge TTS

---

## Clés API nécessaires pour ce repo (.env)

Ce repo utilise **Claude** (Anthropic) et **kie.ai/fal.ai** au lieu de GPT-4o.

```env
# OBLIGATOIRES
ANTHROPIC_API_KEY=    ← Clé Anthropic (claude.ai → API Keys)
ELEVENLABS_API_KEY=   ← Même clé que Toulouse790
PEXELS_API_KEY=       ← Même clé que Toulouse790

# AU MOINS UN des deux pour les images IA
KIE_API_KEY=          ← https://kie.ai/api-key (recommandé, moins cher)
FAL_KEY=              ← https://fal.ai/dashboard/keys (alternative)
```

---

## Prochaines tâches prioritaires

### P0 — Prérequis (avant toute production)
1. **Configurer `.env`** avec les clés ci-dessus (surtout `ANTHROPIC_API_KEY` + au moins une clé image IA)
2. **Tester le pipeline** : `npm run generate:full what-if "Et si l'IA devenait consciente?"`
3. **Vérifier FFmpeg** dans le PATH : `ffprobe -version`

### P1 — Qualité
4. **Mettre à jour `docs/ARCHITECTURE.md`** avec le vrai stack (Claude Opus 5.5, images IA, ElevenLabs)
5. **Vérifier la conformité WCAG AA** du nouveau CSS light/dark mode
6. **Brancher YouTube OAuth** : déposer `secrets/youtube_oauth_client.json` et connecter chaque chaîne depuis le dashboard

### P2 — Fonctionnalités futures
7. **Whisper** pour timing mot-à-mot dans les sous-titres (mentionné, non implémenté)
8. **Musique de fond** : déposer des fichiers MP3 dans `assets/music/` (ambient, epic, mysterious, uplifting)
9. **SFX** : `assets/sfx/` (whoosh, impact, transition, reveal, tension)
10. **N8N** : automatisation batch pour la planification multi-chaînes

---

## Contexte utilisateur

- **Utilisateur** : Christophe SENTENAC
- **PC** : Windows, FFmpeg 8.0.1 installé dans `C:\ffmpeg-8.0.1-essentials_build\bin`
- **Objectif** : Produire des vidéos YouTube documentaires automatiquement pour 3 chaînes
- **Rythme cible** : 3 vidéos/semaine/chaîne (scheduler configuré dans `data/schedules.json`)
- **Chaînes** :
  - `what-if` → voice ID ElevenLabs : `gnPxliFHTp6OK2tcoA6i`
  - `human-odyssey` → voice ID ElevenLabs : `QIhD5ivPGEoYZQDocuHI`
  - `classified-files` → voice ID ElevenLabs : `2gPFXx8pN3Avh27Dw5Ma`
