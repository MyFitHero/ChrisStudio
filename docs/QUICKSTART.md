# Démarrage rapide — ChrisStudio

> Générer ta première vidéo YouTube documentaire en ~15 minutes.

---

## 1. Prérequis

| Outil | Version | Vérification |
|-------|---------|--------------|
| Node.js | 18+ | `node -v` |
| FFmpeg | Toute version récente | `ffprobe -version` |

**Windows** — FFmpeg : télécharge sur [gyan.dev/ffmpeg/builds](https://www.gyan.dev/ffmpeg/builds/), extrais dans `C:\ffmpeg`, ajoute `C:\ffmpeg\bin` au PATH, rouvre le terminal.

---

## 2. Installation

```bash
git clone https://github.com/MyFitHero/ChrisStudio.git
cd ChrisStudio
npm install
cp .env.example .env
```

---

## 3. Clés API (édite `.env`)

### Obligatoires

```env
# Claude — scripts, prompts images, métadonnées SEO
ANTHROPIC_API_KEY=sk-ant-...

# ElevenLabs — synthèse vocale
ELEVENLABS_API_KEY=...

# Au moins une source d'images IA
KIE_API_KEY=...        # https://kie.ai/api-key  (recommandé, moins cher)
# ou :
# FAL_KEY=...          # https://fal.ai/dashboard/keys

# Pexels — images stock (secours automatique si l'image IA échoue)
PEXELS_API_KEY=...     # https://www.pexels.com/api/  (gratuit)

# Plafonds du contrôleur de gestion
MONTHLY_BUDGET_EUR=400
VIDEO_BUDGET_EUR=15
```

### Coût indicatif par vidéo

| Service | Coût estimé |
|---------|------------|
| Anthropic (Claude Opus 5.5 : recherche, script, contrôles) | ~1–2 EUR |
| ElevenLabs (narration anglaise) | ~2 EUR |
| kie.ai (~90 images IA) | ~2–3 EUR |
| Pexels | Gratuit |
| **Total** | **~5–7 EUR** |
| Option pistes ElevenLabs FR + ES (`DUB_LANGUAGES=fr,es`) | +4–5 EUR |

---

### Test facultatif : Hugging Face pour les images

Pour comparer Hugging Face à kie.ai sur les mêmes images, sans toucher à la production :

1. Crée un token sur https://huggingface.co/settings/tokens avec la permission « Make calls to Inference Providers ».
2. Ajoute `HF_TOKEN=...` dans `.env`, en gardant `KIE_API_KEY`.
3. Lance `npm run compare:images`, puis ouvre `output/image-compare/index.html` pour voir les 6 images de chaque fournisseur côte à côte.
4. Compare le coût sur https://huggingface.co/settings/billing et sur ton tableau de bord kie.ai.

Si Hugging Face te convainc, `IMAGE_PROVIDER=hf` l'utilise pour les vidéos. Sinon, ne change rien.

---

## 4. Lancer le serveur

```bash
npm run server:dev
```

Ouvre **http://localhost:3000** dans ton navigateur.

---

## 5. Produire ta première vidéo (interface web)

1. Choisis une chaîne (Rise & Ruin, Failure Point, The Human Odyssey)
2. Entre un sujet (ex. *How Blockbuster lost to Netflix*) ou laisse vide : le showrunner choisit
3. Clique **Lancer la production** et suis les étapes en direct (~20–40 min)
4. Quand le statut passe à **À valider**, clique **Valider**, puis lis le dossier de relecture
5. **Approuver**, ou **Renvoyer avec ces notes** (toutes les vérifications repassent)
6. Une fois approuvée, clique **Publier**

Tout le fonctionnement du studio est décrit dans [STUDIO.md](STUDIO.md).

---

## 6. Générer en ligne de commande

```bash
# Production complète par le studio (sujet facultatif)
npm run generate:full rise-and-ruin "How Blockbuster lost to Netflix"
npm run generate:full failure-point "The Hyatt Regency walkway collapse"
npm run generate:full human-odyssey
```

---

## 7. Chaînes disponibles

| ID | Nom | Style | Voice ID ElevenLabs |
|----|-----|-------|---------------------|
| `rise-and-ruin` | Rise & Ruin | Ascension et chute d'entreprises | `gnPxliFHTp6OK6tcoA6i` |
| `failure-point` | Failure Point | Catastrophes industrielles, sobre | `2gPFXx8pN3Avh27Dw5Ma` |
| `human-odyssey` | The Human Odyssey | Vie quotidienne dans l'histoire | `QIhD5ivPGEoYZQDocuHI` |

---

## 8. Résolution des problèmes courants

### "ANTHROPIC_API_KEY not found"
Vérifie que le fichier `.env` existe à la racine et que la clé commence par `sk-ant-`.

### "ELEVENLABS_API_KEY not found"
La voix ne peut pas être générée. Ajoute `ELEVENLABS_API_KEY=` dans `.env`.

### "No image provider configured"
Ajoute au moins `KIE_API_KEY=` ou `FAL_KEY=` dans `.env`.
Ou force le mode Pexels : `VISUAL_SOURCE=pexels` dans `.env` (stock uniquement, sans images IA).

### "ffprobe not found" / "ffmpeg not recognized"
FFmpeg n'est pas dans le PATH.
- **Windows** : vérifie que `C:\ffmpeg\bin` est dans les variables d'environnement → rouvre le terminal.
- **Linux** : `sudo apt install ffmpeg`
- **Mac** : `brew install ffmpeg`

### "Cannot find module './dist/...'"
Le TypeScript n'est pas compilé : `npm run build`.

---

## 9. Étapes suivantes

- **Connecter YouTube** : dépose `secrets/youtube_oauth_client.json` et connecte chaque chaîne depuis le dashboard (onglet Chaînes)
- **Ajouter de la musique** : place des fichiers MP3 dans `assets/music/ambient/`, `assets/music/epic/`, etc.
- **Scheduler automatique** : active `AUTO_SCHEDULER=true` dans `.env` (attention : dépense des crédits API sans surveillance)

---

Voir aussi :
- [ARCHITECTURE.md](ARCHITECTURE.md) — vue complète du pipeline et des services
- [README.md](../README.md) — guide d'installation complet
