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
```

### Coût indicatif par vidéo

| Service | Coût estimé |
|---------|------------|
| Anthropic (Claude Opus 5.5) | ~0.10–0.30 EUR |
| ElevenLabs | ~0.50–1.50 EUR |
| kie.ai (~90 images IA) | ~2–3 EUR |
| Pexels | Gratuit |
| **Total** | **~3–5 EUR** |

---

## 4. Lancer le serveur

```bash
npm run server:dev
```

Ouvre **http://localhost:3000** dans ton navigateur.

---

## 5. Générer ta première vidéo (interface web)

1. Choisis une chaîne (What If, Human Odyssey, Classified Files)
2. Entre un sujet, ex : *"Et si l'IA devenait consciente ?"*
3. Clique **Générer** (ou utilise le bouton IA pour des suggestions automatiques)
4. Suis la progression en temps réel (~10–15 min)
5. Vidéo prête dans `output/videos/`

---

## 6. Générer en ligne de commande

```bash
# Pipeline complet (script + voix + images IA + montage)
npm run generate:full what-if "Et si l'IA devenait consciente ?"
npm run generate:full human-odyssey "La chute de Rome"
npm run generate:full classified-files "Le mystère du triangle des Bermudes"
```

---

## 7. Chaînes disponibles

| ID | Nom | Style | Voice ID ElevenLabs |
|----|-----|-------|---------------------|
| `what-if` | What If... | Sci-fi, futuriste | `gnPxliFHTp6OK2tcoA6i` |
| `human-odyssey` | The Human Odyssey | Historique, documentaire | `QIhD5ivPGEoYZQDocuHI` |
| `classified-files` | Classified Files | Mystère, noir | `2gPFXx8pN3Avh27Dw5Ma` |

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
