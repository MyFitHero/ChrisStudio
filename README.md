# ChrisStudio

Copyright (c) 2026 Christophe SENTENAC

Studio de production automatisee de videos YouTube style documentaire avec IA.

## Chaines

Trois chaines en anglais (doublage automatique YouTube, pistes ElevenLabs FR/ES en option), choisies apres un audit des niches en decembre 2026. Chaque chaine a sa bible dans `src/studio/bibles/`.

### 1. Rise & Ruin
Comment les grandes entreprises montent, dominent puis s'effondrent (Kodak, Nokia, Blockbuster...). Une lecon de strategie par episode.

### 2. Failure Point
Catastrophes industrielles et techniques, expliquees calmement et precisement a partir des rapports d'enquete.

### 3. The Human Odyssey
La vie quotidienne des gens ordinaires a travers l'histoire (« une journee dans la vie de... »).

## Le studio

Chaque video est produite par une societe de production virtuelle : showrunner, documentaliste, scenariste, verificateur des faits, redacteur en chef, directeur artistique, post-production, localisation, packaging, conformite et controleur de gestion. Chaque role a sa charte et ses portes de qualite. **Aucune video n'est publiee sans ta validation.** Details dans [docs/STUDIO.md](docs/STUDIO.md).

## Prerequis

- Node.js 18+
- FFmpeg (pour le montage video)

### Installation FFmpeg

**Windows:**
1. Telecharge: https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip
2. Extrait dans `C:\ffmpeg`
3. Ajoute `C:\ffmpeg\bin` au PATH Windows

**Linux:**
```bash
sudo apt install ffmpeg
```

**Mac:**
```bash
brew install ffmpeg
```

## Installation

```bash
# Clone le repo
git clone https://github.com/MyFitHero/ChrisStudio.git
cd ChrisStudio

# Installe les dependances
npm install

# Configure les cles API
cp .env.example .env
# Edite .env avec tes cles
```

## Configuration (.env)

```env
# Anthropic (Claude) - Sujets, scripts, metadonnees, prompts d'images
ANTHROPIC_API_KEY=sk-ant-...

# kie.ai - Images IA (une par plan) ; ou FAL_KEY pour fal.ai
KIE_API_KEY=...

# Pexels (gratuit) - B-roll videos/images
PEXELS_API_KEY=...

# ElevenLabs - Synthese vocale pro
ELEVENLABS_API_KEY=...

PORT=3000
NODE_ENV=development
```

**Obtenir les cles API:**
- **Anthropic**: https://console.anthropic.com/settings/keys
- **kie.ai**: https://kie.ai/api-key (ou fal.ai: https://fal.ai/dashboard/keys)
- **Pexels** (gratuit): https://www.pexels.com/api/
- **ElevenLabs**: https://elevenlabs.io/

## Utilisation

### Interface Web (Recommande)

```bash
npm start
```

Ouvre **http://localhost:3000**

1. Choisis ta chaine
2. Entre un sujet, ou laisse vide : le showrunner choisit
3. Clique « Lancer la production »
4. Attends ~20-40 min (recherche, controles, montage)
5. Clique « Valider », lis le dossier de relecture, puis approuve ou renvoie avec tes notes
6. Une fois approuvee, clique « Publier »

### Ligne de commande

```bash
# Production complete par le studio (sujet facultatif)
npm run generate:full rise-and-ruin "How Blockbuster lost to Netflix"
npm run generate:full failure-point

# Script seul (sans controles du studio)
npm run generate human-odyssey "A day in the life of a Roman legionary"

# Tests
npm run test:tts      # Test voix
npm run test:assets   # Test Pexels
npm run test:video    # Test FFmpeg
```

## Fonctionnalites

| Fonctionnalite | Statut |
|----------------|--------|
| Multi-chaines (3 chaines) | OK |
| Studio : roles, chartes, portes de qualite, journal | OK |
| Recherche web sourcee + verification des faits | OK |
| Validation humaine obligatoire avant publication | OK |
| Pistes audio doublees FR / ES (option `DUB_LANGUAGES`) | OK |
| Controle du budget (mensuel et par video) | OK |
| Generation de scripts IA (Claude Opus 5.5) | OK |
| Images IA par plan (fal.ai / Flux) | OK |
| Synthese vocale pro (ElevenLabs) | OK |
| B-roll automatique (Pexels API) | OK |
| Montage video (FFmpeg 1080p) | OK |
| Structure narrative 3 actes | OK |
| Pacing dynamique (2-12s/plan) | OK |
| Effets visuels (8+ effets) | OK |
| Color grading par chaine | OK |
| Transitions fluides | OK |
| Interface francaise | OK |
| Interface mobile responsive | OK |
| Musique de fond + auto-ducking | En attente d'assets |
| Sound design (SFX) | En attente d'assets |
| Upload YouTube | OK |

## Architecture

```
src/
├── config/
│   └── channels.ts              # Configuration des chaines
├── services/
│   ├── script-generator.ts      # Claude (3 actes, micro-hooks)
│   ├── voice-generator-elevenlabs.ts  # ElevenLabs TTS
│   ├── asset-collector.ts       # Pexels API
│   ├── video-composer.ts        # FFmpeg montage
│   ├── visual-effects-engine.ts # 8+ effets visuels
│   ├── dynamic-pacing-engine.ts # Pacing adaptatif
│   ├── music-manager.ts         # Musique + auto-ducking
│   └── sound-design-manager.ts  # SFX
├── workflows/
│   └── full-video-pipeline.ts   # Pipeline complet
└── server.ts                    # Serveur Express

public/
├── index.html    # Interface (francais)
├── styles.css    # Themes par chaine
└── app.js        # Logique frontend

output/
├── audio/        # Narrations generees
├── videos/       # Videos finales
├── scripts/      # Scripts JSON
└── meta/         # Metadonnees projets
```

## Stack technique

- **Scripts**: Claude Opus 5.5 (Anthropic)
- **Images**: Flux via fal.ai
- **Voix**: ElevenLabs
- **Video**: FFmpeg
- **B-roll**: Pexels API
- **Backend**: Node.js + Express + TypeScript
- **Frontend**: HTML/CSS/JS vanilla

## Voix par chaine

| Chaine | Voice ID ElevenLabs |
|--------|---------------------|
| Rise & Ruin | `gnPxliFHTp6OK6tcoA6i` |
| Failure Point | `2gPFXx8pN3Avh27Dw5Ma` |
| The Human Odyssey | `QIhD5ivPGEoYZQDocuHI` |

## Musique (optionnel)

Pour ajouter de la musique de fond, place des fichiers MP3 dans:

```
assets/music/
├── ambient/      # Ambiance calme
├── epic/         # Epique/dramatique
├── mysterious/   # Mysterieux
└── uplifting/    # Inspirant
```

## SFX (optionnel)

Pour les effets sonores:

```
assets/sfx/
├── whoosh/       # Transitions
├── impact/       # Impacts
├── transition/   # Changements de scene
├── reveal/       # Revelations
└── tension/      # Tension
```

## Cout estime par video

- **Claude** : ~1-2 EUR (recherche web, script et revisions, controles, packaging)
- **ElevenLabs** : ~2 EUR (narration anglaise, ~11 000 caracteres)
- **Images IA** : ~2-3 EUR (~90 images)
- **Pexels** : gratuit
- **Total** : ~5-7 EUR par video, soit ~130-180 EUR/mois a 2 videos/semaine/chaine
- **Option pistes ElevenLabs FR + ES** (`DUB_LANGUAGES=fr,es`) : +4-5 EUR par video (~24 000 caracteres de plus)

Volume ElevenLabs a prevoir : ~300 000 caracteres/mois sans doublage, ~900 000 avec. Choisis ton forfait en consequence (tarifs sur elevenlabs.io).

Limite YouTube : tant que ton application Google n'est pas verifiee (audit YouTube), les videos envoyees par l'API restent **privees**. Tu les passes en public a la main dans YouTube Studio, ce qui colle a ta validation.

Le cout reel de chaque video figure dans son dossier de relecture. Les plafonds se reglent avec `MONTHLY_BUDGET_EUR` et `VIDEO_BUDGET_EUR`.

## Licence

MIT

## Auteur

Toulouse790
"# ChrisStudio" 
