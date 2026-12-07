# Passation de session — ChrisStudio

> Document de continuité entre sessions Claude. Dernière mise à jour : 2026-12-05.
> À lire en premier, avec `CLAUDE.md` et `docs/STUDIO.md`.

---

## Décisions de la session du 2026-12-05

### 1. Audit des niches : les chaînes ont changé
Un audit (3 recherches web, sources dans la conversation) a montré que seule la chaîne histoire tenait :

| Ancienne chaîne | Note | Décision |
|---|---|---|
| What If (science-fiction) | 4/10 | Abandonnée : saturée, rendu « AI slop » en images fixes |
| Classified Files (mystères) | 5/10 | Abandonnée : saturée, risques true crime et conspirations |
| The Human Odyssey | 7/10 | Gardée, recentrée sur la vie quotidienne |

Les 3 chaînes retenues (en anglais ; doublage automatique YouTube, pistes ElevenLabs FR/ES en option) :
- `rise-and-ruin` — **Rise & Ruin** : ascension et chute d'entreprises (8/10, meilleur RPM)
- `failure-point` — **Failure Point** : catastrophes industrielles et techniques, ton sobre (8/10)
- `human-odyssey` — **The Human Odyssey** : la vie quotidienne à travers l'histoire (7/10)

Choix de Christophe : anglais + pistes FR/ES, budget de 250 à 500 €/mois, 2 à 4 h de relecture par semaine.

### 2. Le studio : une société de production hiérarchisée
À la demande de Christophe (« une équipe sérieuse, comme aux États-Unis ou en Allemagne »), le pipeline est devenu une société de production. Chaque rôle a sa charte, chaque vidéo passe par des portes de qualité, et Christophe valide avant toute publication. Tout est décrit dans `docs/STUDIO.md`.

### 3. Risque n°1 identifié : la politique YouTube sur le contenu IA
Depuis juillet 2025, YouTube démonétise le contenu IA « produit en masse ». Parades en place :
- recherche sourcée et vérification des faits ;
- validation humaine de chaque vidéo ;
- cadence de 2 vidéos par semaine et par chaîne ;
- un style visuel différent par chaîne ;
- divulgation automatique du contenu synthétique ;
- sources citées dans chaque description.

**À surveiller** : plusieurs sources annoncent que, dès le 1er février 2027, il faudra 8 000 h de visionnage au lieu de 4 000 pour la monétisation. Ce n'est pas confirmé.

---

## Correction du 2026-12-07 : coût réel de la voix

Une vidéo fait environ 11 000 caractères en anglais, et environ 35 000 avec les pistes FR et ES. Avec les doublages ElevenLabs, une vidéo coûte donc **9 à 12 €**, et non 6 à 8 €.

Décision : le doublage ElevenLabs est **désactivé par défaut** (`DUB_LANGUAGES=` vide). On s'appuie sur le doublage automatique gratuit de YouTube, et on réserve les pistes payantes aux vidéos qui marchent.

- Coût sans doublage : **5 à 7 € par vidéo**, soit 130 à 180 € par mois.
- Volume ElevenLabs à prévoir : environ 300 000 caractères par mois.

**Limite YouTube** : une application Google non vérifiée ne peut publier qu'en **privé**. Christophe passe les vidéos en public à la main dans Studio. On demandera l'audit YouTube plus tard.

## Ce qu'il faut pour produire les premières vidéos (lundi)

1. **Clés dans `.env`** : `ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, `KIE_API_KEY` (ou `FAL_KEY`), `PEXELS_API_KEY`. Plafonds : `MONTHLY_BUDGET_EUR=400`, `VIDEO_BUDGET_EUR=15`.
2. **Renommer 2 chaînes YouTube existantes** dans YouTube Studio (les IDs `UC...` sont conservés dans `src/config/youtube-channels.ts`) :
   - ex-« What If » (`UCg5KvEQBZ90dsk5O0lXlqeg`) → **Rise & Ruin**, handle `@RiseAndRuinDoc`
   - ex-« Classified Files » (`UCp3fqxkp3kgFJu33gpdcUtA`) → **Failure Point**, handle `@FailurePointDoc`
   - Si un autre handle est choisi, mettre à jour `src/config/youtube-channels.ts`.
3. **YouTube OAuth** (Google Cloud Console) :
   - créer un projet et activer « YouTube Data API v3 » ;
   - écran de consentement de type « Externe », en mode test, avec le compte de Christophe comme testeur ;
   - identifiant OAuth de type « Application Web », avec la redirection `http://localhost:3000/api/youtube/oauth/callback` ;
   - enregistrer le JSON sous `secrets/youtube_oauth_client.json`, puis connecter chaque chaîne depuis le dashboard.
4. **Premières productions** : 3 sujets par chaîne.
   - Rise & Ruin : How Blockbuster Lost to Netflix ; How Kodak Invented Digital Photography, Then Buried It ; The Rise and Fall of BlackBerry.
   - Failure Point : The Hyatt Regency Walkway Collapse ; Why the Tacoma Narrows Bridge Tore Itself Apart ; The Great Boston Molasses Flood.
   - Human Odyssey : A Day in the Life of a Roman Legionary ; What Medieval Peasants Actually Ate ; A Day in the Life of a Victorian Factory Worker.
   - Budget de la première semaine : environ 50 à 65 € pour 9 vidéos sans doublage.
5. **Voix** : les voice IDs actuels sont repris des anciennes chaînes. Écouter un échantillon, et en changer dans `src/config/channels.ts` si le ton ne colle pas (sobre pour Failure Point).

---

## État technique

- Repo : `MyFitHero/ChrisStudio`, branche `main`.
- Stack : Claude Opus 5.5 (rôles + recherche web), ElevenLabs, kie.ai/fal.ai, FFmpeg, YouTube Data API.
- Tests : `npm test`, dont `src/__tests__/studio.test.ts`, qui couvre les portes de qualité, les renvois, les escalades et le budget.
- Corrigé dans cette session :
  - `docs/ARCHITECTURE.md` et `docs/QUICKSTART.md` réécrits ;
  - 4 contrastes WCAG AA dans le calendrier ;
  - le manifeste du mode images IA, qui faisait échouer le contrôle « ratio de clips ».

### Voice IDs par chaîne

| Chaîne | Voice ID |
|---|---|
| Rise & Ruin | `gnPxliFHTp6OK6tcoA6i` |
| Failure Point | `2gPFXx8pN3Avh27Dw5Ma` |
| The Human Odyssey | `QIhD5ivPGEoYZQDocuHI` |

---

## Prochaines étapes (phase 2)

1. **Analyste** : lecture hebdomadaire des statistiques YouTube et rapport pour les showrunners (rétention, CTR, sujets gagnants).
2. **Shorts** : 3 extraits verticaux par vidéo, pour faire venir du public.
3. **Compilation mensuelle « pour s'endormir »** (Human Odyssey, 1 à 2 h) : beaucoup de temps de visionnage, utile si le seuil passe à 8 000 h.
4. **Import automatique des pistes FR/ES**, si l'API YouTube le permet (pour l'instant, import manuel dans Studio > Langues).
5. **Musique et SFX** : déposer des MP3 dans `assets/music/` et `assets/sfx/`.

---

## Historique (compte Toulouse790, avant décembre 2026)
Le projet est né sur `Toulouse790/youtube-creator-studio`, qui utilisait GPT-4o et Pexels. Les changements importants de cette époque (ElevenLabs, interface en français, scheduler qui recrée ses fichiers, audit de sécurité) sont déjà présents dans ce repo.

## Contexte utilisateur
- **Utilisateur** : Christophe SENTENAC, sur PC Windows (FFmpeg 8.0.1 dans `C:\ffmpeg-8.0.1-essentials_build\bin`).
- **Objectif** : faire vivre 3 chaînes documentaires automatisées, avec une qualité professionnelle et un contrôle humain.
