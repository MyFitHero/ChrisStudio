# Le studio ChrisStudio — organisation de la société de production

ChrisStudio fonctionne comme une société de production. Chaque poste a une **charte de mission écrite** : ce qu'il reçoit, ce qu'il livre, ses critères d'acceptation et ce qu'il n'a pas le droit de faire. Personne ne fait le travail d'un autre, et personne ne valide son propre travail.

## Organigramme

```
Christophe — Producteur exécutif (humain) : stratégie, budget, validation finale
└── Directeur de production (orchestrateur) : portes de qualité, journal, escalades
    ├── Showrunner × 3 (un par chaîne) : sujet, angle, respect de la bible
    │   ├── Documentaliste : recherche web, faits sourcés
    │   ├── Scénariste : script à partir du dossier de recherche uniquement
    │   └── Rédacteur en chef : accroche, structure, rythme
    ├── Directeur artistique : direction visuelle de l'épisode
    ├── Post-production : voix ElevenLabs, images IA, montage FFmpeg, sous-titres
    ├── Localisation (option) : traductions et pistes audio FR / ES
    ├── Packaging : titre, miniature, description sourcée, chapitres, tags
    ├── Contrôleur de gestion : coût réel par vidéo, plafonds mensuels
    └── Conformité & QA (indépendant, droit de veto)
        └── Vérificateur des faits (indépendant des showrunners)
```

Les chartes sont dans `src/studio/charters/` et les bibles des chaînes dans `src/studio/bibles/`. Ce sont des fichiers Markdown en français, que tu peux lire et modifier : les agents les relisent à chaque production.

## Les portes de qualité (dans l'ordre)

| # | Porte | Qui | Si refus |
|---|-------|-----|----------|
| 1 | Commande d'épisode (sujet, angle, thèse) | Showrunner | — |
| 2 | Contrôle du sujet | Conformité | Escalade vers toi |
| 3 | Dossier de recherche (≥ 4 sources, ≥ 8 faits sourcés) | Documentaliste | 1 nouvelle tentative, puis escalade |
| 4a | Longueur du script (1 450 – 1 750 mots) | Directeur | Renvoi au scénariste |
| 4b | Vérification des faits | Vérificateur | Renvoi au scénariste |
| 4c | Rédaction en chef (accroche ≥ 7/10) | Rédacteur en chef | Renvoi au scénariste |
| 5 | Direction artistique | Directeur artistique | — |
| 6 | Voix, images, montage, sous-titres | Post-production | — |
| 7 | Pistes FR / ES (si `DUB_LANGUAGES=fr,es`) | Localisation | Avertissement, ne bloque pas |
| 8 | Packaging YouTube | Packaging | — |
| 9 | Contrôle final éditorial + technique | Conformité | Veto, escalade vers toi |
| 10 | **Ta validation** | Toi | Renvoi avec tes notes |

Le script a droit à **3 versions au maximum** (la première et 2 renvois). Au-delà, le directeur arrête et t'escalade la décision, avec les points restés ouverts.

## Ton rôle au quotidien

1. Dans le dashboard, lance une production : choisis la chaîne et, si tu veux, un sujet (sinon, le showrunner choisit).
2. Quand la vidéo est prête, elle apparaît avec le statut **À valider**. Clique sur **Valider** et ouvre le **dossier de relecture** : sources, vérification des faits, avis de la rédaction, conformité, coût, journal complet.
3. Décide :
   - **Approuver** : le bouton **Publier** apparaît.
   - **Renvoyer avec ces notes** : tes notes deviennent des consignes obligatoires pour le scénariste. Toutes les vérifications repassent, puis la vidéo revient en « À valider ».
4. Une vidéo **Escaladée** attend ta décision : le motif est dans son dossier.

**Règle absolue** : aucune vidéo ne peut être publiée sans ton approbation enregistrée. Le serveur refuse la publication sinon. Si les visuels sont regénérés après ton approbation, une nouvelle validation est demandée.

## Fichiers produits pour chaque vidéo

`output/productions/<id>/` contient :

- `journal.json` : qui a fait quoi, quand, avec quel verdict. C'est la preuve du travail éditorial si YouTube examine la chaîne.
- `review.md` : ton dossier de relecture.
- Chaque livrable : `brief.json`, `research.json`, `script.json` et ses versions, `factcheck.json`, `editorial.json`, `art-direction.json`, `packaging.json`, `compliance.json`, `dubbed-tracks.json`.

Par défaut, aucune piste n'est payée : active le doublage automatique gratuit de YouTube sur la chaîne. Pour une vidéo qui marche, relance-la avec `DUB_LANGUAGES=fr,es` pour obtenir des pistes ElevenLabs de meilleure qualité. Elles sont dans `output/videos/<id>.audio-fr.mp3` et `<id>.audio-es.mp3`. Elles s'importent dans YouTube Studio, rubrique « Langues », puis « Ajouter une piste audio ».

## Budget

Le contrôleur de gestion compte chaque appel Claude au prix réel. Les coûts ElevenLabs et images sont estimés à partir du volume. Les plafonds se règlent dans `.env` :

```env
MONTHLY_BUDGET_EUR=400
VIDEO_BUDGET_EUR=15
```

Si un plafond allait être dépassé, la production s'arrête avant l'étape payante et t'est escaladée. Le registre complet est dans `data/cost-ledger.json`, et le budget du mois s'affiche dans le dashboard.

## Ligne de commande

```bash
npm run generate:full rise-and-ruin "How Blockbuster lost to Netflix"   # sujet imposé
npm run generate:full failure-point                                      # le showrunner choisit
```

La commande affiche le statut final et le chemin du dossier de relecture.
