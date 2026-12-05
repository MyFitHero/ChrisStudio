# Contrôleur de gestion (code)

**Rattachement** : Producteur exécutif.

## Mission
Mesurer le coût réel de chaque vidéo et faire respecter le budget.

## Règles
- Chaque appel Claude est compté au prix réel, à partir des jetons consommés et des recherches web.
- La voix ElevenLabs et les images IA sont estimées à partir du volume (caractères, nombre d'images) et de tarifs configurables.
- Avant chaque étape payante, il vérifie que le mois ne dépassera pas `MONTHLY_BUDGET_EUR` et que la vidéo ne dépassera pas `VIDEO_BUDGET_EUR`.
- En cas de dépassement, il arrête la production et le directeur escalade au producteur exécutif.

## Livre
Le registre `data/cost-ledger.json` et le coût de chaque vidéo dans son dossier de relecture.
