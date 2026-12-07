# CLAUDE.md — ChrisStudio

> Studio de production automatisée de vidéos YouTube style documentaire avec IA.
> Créé le 2026-04-24.

---

## C'est quoi ce projet

Une **société de production virtuelle** en Node.js/TypeScript : chaque vidéo passe par des rôles d'agents Claude hiérarchisés, avec des chartes écrites et des portes de qualité, puis par la validation humaine de Christophe avant toute publication. Voir `docs/STUDIO.md`.

1. Showrunner : sujet et angle (bible de la chaîne)
2. Conformité : contrôle du sujet
3. Documentaliste : recherche web sourcée
4. Scénariste, puis vérificateur des faits, puis rédacteur en chef (2 renvois au maximum, ensuite escalade)
5. Directeur artistique, puis post-production : voix ElevenLabs, images IA kie.ai/fal.ai, montage FFmpeg 1080p, sous-titres
6. Localisation (option `DUB_LANGUAGES`) : pistes audio ElevenLabs FR/ES ; par défaut, doublage automatique gratuit de YouTube
7. Packaging : titre, description sourcée, chapitres
8. Conformité finale (veto), dossier de relecture, **approbation de Christophe**, publication

**3 chaînes (en anglais, choisies après l'audit de décembre 2026) :**
- `rise-and-ruin` — Ascension et chute d'entreprises
- `failure-point` — Catastrophes industrielles et techniques, ton sobre
- `human-odyssey` — La vie quotidienne à travers l'histoire

**Coût estimé par vidéo :** ~5–7 EUR, ou ~9–12 EUR avec les pistes ElevenLabs FR/ES (plafonds `MONTHLY_BUDGET_EUR` et `VIDEO_BUDGET_EUR`)

---

## Stack technique

- **Backend** : Node.js 18+ + Express + TypeScript (`tsx`)
- **Scripts IA** : Claude (`claude-opus-5-5`) via `@anthropic-ai/sdk`, appels centralisés dans `src/services/claude-client.ts`
- **Voix** : ElevenLabs (voix différente par chaîne)
- **Visuels** : images IA fal.ai (`ai-visual-collector.ts`), Pexels en secours ou avec `VISUAL_SOURCE=pexels`
- **Montage** : FFmpeg (requis en PATH)
- **Tests** : Vitest
- **Upload** : googleapis (YouTube Data API v3)

---

## Clés API nécessaires (`.env`)

```env
ANTHROPIC_API_KEY=     # Claude — sujets, scripts, métadonnées, prompts d'images
KIE_API_KEY=           # kie.ai — génération d'images (ou FAL_KEY pour fal.ai)
PEXELS_API_KEY=        # B-roll gratuit
ELEVENLABS_API_KEY=    # Synthèse vocale
PORT=3000
NODE_ENV=development
```

Voir `.env.example` pour la liste complète.

---

## Lancer le projet

```bash
npm install
npm run server:dev     # Serveur Express + interface web http://localhost:3000
npm run generate:full rise-and-ruin "How Blockbuster lost to Netflix"  # Production complète (sujet facultatif)
npm test               # Vitest
```

---

## Architecture `src/`

```
src/
├── studio/                         # La société de production
│   ├── charters/*.md               # Chartes de mission (une par rôle) — éditables
│   ├── bibles/*.md                 # Bibles des chaînes (promesse, structure, interdits)
│   ├── roles/*.ts                  # Un module par rôle (livrable validé par zod)
│   ├── production-director.ts      # Portes de qualité, renvois, escalades
│   ├── production-journal.ts       # output/productions/<id>/journal.json + review.md
│   ├── cost-ledger.ts              # Contrôleur de gestion (coûts réels, plafonds)
│   └── role-runner.ts              # Charte + bible + tâche -> livrable JSON validé
├── config/channels.ts              # Config des 3 chaînes (voix, style visuel, rythme)
├── config/youtube-channels.ts      # Chaîne ChrisStudio -> ID YouTube (UC...), handle, catégorie
├── services/
│   ├── claude-client.ts            # Client Claude partagé
│   ├── script-generator.ts         # Claude, structure 3 actes
│   ├── ai-visual-collector.ts      # Images IA par plan (+ fallback Pexels)
│   ├── image-prompt-writer.ts      # Narration -> prompts d'images
│   ├── kie-image-generator.ts      # API kie.ai (createTask + polling)
│   ├── fal-image-generator.ts      # API fal.ai
│   ├── elevenlabs-voice-generator.ts
│   ├── asset-collector.ts          # Pexels API
│   ├── video-composer.ts           # FFmpeg
│   ├── visual-effects-engine.ts    # 8+ effets visuels
│   ├── dynamic-pacing-engine.ts    # Pacing adaptatif 2–12s/plan
│   ├── youtube-uploader.ts         # YouTube Data API (1 login par chaîne, stats)
│   ├── video-scheduler.ts          # Planification des uploads
│   └── ...
├── workflows/full-video-pipeline.ts  # Post-production (renderEpisode) d'un script validé
├── server.ts                         # Express + Socket.io
└── cli.ts                            # Entrée CLI
```

---

## État du projet (2026-12-05)

| Fonctionnalité | Statut |
|---|---|
| Studio (rôles, chartes, portes de qualité, journal) | OK |
| Recherche web sourcée + vérification des faits | OK |
| Validation humaine obligatoire avant publication | OK |
| Contrôleur de gestion (budget mensuel et par vidéo) | OK |
| Images IA par plan (kie.ai / fal.ai) | OK |
| Voix ElevenLabs + pistes doublées FR/ES | OK, désactivées par défaut (`DUB_LANGUAGES=fr,es`) |
| Montage FFmpeg, sous-titres EN/FR | OK |
| Upload YouTube (1 login par chaîne) | OK |
| Musique de fond / SFX | En attente d'assets |
| Analyste (statistiques hebdo pour les showrunners) | Phase 2 |
| Shorts, compilations « pour s'endormir » | Phase 2 |

---

## Règles pour ce projet

- Ne jamais committer les clés API (`.env` est dans `.gitignore`)
- Valider avec Christophe avant tout changement dans `src/config/channels.ts`, `src/studio/bibles/` ou `src/studio/charters/` (ligne éditoriale et organisation = cœur du projet)
- Aucune vidéo ne se publie sans approbation enregistrée dans son journal de production : ne jamais contourner cette porte
- Chaque rôle reste dans sa charte : un rôle qui écrit ne valide jamais son propre travail
- FFmpeg doit être installé et dans le PATH pour que les tests vidéo fonctionnent
- Les outputs (`output/`, `data/`) ne sont pas versionnés
