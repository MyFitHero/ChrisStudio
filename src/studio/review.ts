import { ProductionJournal } from './production-journal.js';
import {
  ArtDirection,
  ComplianceReport,
  EditorialReview,
  EpisodeBrief,
  FactCheckReport,
  PackagingPlan,
  ResearchDossier
} from './schemas.js';

const STATUS_FR: Record<string, string> = {
  in_production: 'En production',
  awaiting_approval: 'En attente de ta validation',
  changes_requested: 'Renvoyée avec tes notes',
  approved: 'Approuvée — publiable',
  escalated: 'Escaladée — ta décision est requise',
  failed: 'Échec technique'
};

/** The review packet: everything Christophe needs to approve a video in 20 to 40 minutes. */
export async function buildReview(journal: ProductionJournal, costEur: number): Promise<string> {
  const r = journal.record;
  const brief = await journal.loadDeliverable<EpisodeBrief>('brief');
  const dossier = await journal.loadDeliverable<ResearchDossier>('research');
  const factCheck = await journal.loadDeliverable<FactCheckReport>('factcheck');
  const editorial = await journal.loadDeliverable<EditorialReview>('editorial');
  const art = await journal.loadDeliverable<ArtDirection>('art-direction');
  const packaging = await journal.loadDeliverable<PackagingPlan & { description?: string }>('packaging');
  const compliance = await journal.loadDeliverable<ComplianceReport>('compliance');
  const dubs = await journal.loadDeliverable<Record<string, string>>('dubbed-tracks');

  const lines: string[] = [];
  const add = (...items: string[]) => lines.push(...items);

  add(`# Dossier de relecture — ${packaging?.title || brief?.workingTitle || r.topic}`, '');
  add(`- **Chaîne** : ${r.channelId}`, `- **Statut** : ${STATUS_FR[r.status] || r.status}`, `- **Version** : ${r.revisions + 1}`);
  add(`- **Coût de production** : ${costEur.toFixed(2)} €`);
  if (r.escalation) add(`- **Motif d'escalade** : ${r.escalation.reason}`);
  if (r.videoPath) add(`- **Vidéo** : \`${r.videoPath}\``);
  if (dubs && Object.keys(dubs).length) {
    add(`- **Pistes audio doublées** : ${Object.entries(dubs).map(([l, p]) => `${l.toUpperCase()} \`${p}\``).join(', ')}`);
  }
  add('');

  add('## Ta checklist (20 à 40 min)', '');
  add(
    '- [ ] Regarder la vidéo en entier (vitesse x1,5 acceptable)',
    '- [ ] Vérifier 3 faits au hasard avec les sources ci-dessous',
    '- [ ] Valider le titre et la miniature',
    '- [ ] Écouter 1 minute de chaque piste doublée',
    "- [ ] À l'upload : vérifier que le contenu synthétique est déclaré (automatique, sauf si `YOUTUBE_DECLARE_SYNTHETIC=false`)",
    '- [ ] Approuver ou renvoyer avec des notes depuis le dashboard',
    ''
  );

  if (brief) {
    add('## Commande du showrunner', '', `- **Sujet** : ${brief.topic}`, `- **Angle** : ${brief.angle}`, `- **Thèse** : ${brief.thesis}`, `- **Pourquoi on clique** : ${brief.whyClick}`, '');
  }

  if (dossier) {
    add('## Recherche', '', dossier.summaryFr, '');
    add('**Sources**', '', ...dossier.sources.map(s => `- [${s.title}](${s.url})${s.publisher ? ` — ${s.publisher}` : ''}`), '');
    if (dossier.counterpoints.length) add('**Points débattus**', '', ...dossier.counterpoints.map(c => `- ${c}`), '');
  }

  if (factCheck) {
    add('## Vérification des faits', '', factCheck.summaryFr || `Verdict : ${factCheck.verdict}`, '');
    const minor = factCheck.issues.filter(i => i.severity === 'minor');
    if (minor.length) add('**Remarques mineures restantes**', '', ...minor.map(i => `- « ${i.quote} » — ${i.problem}`), '');
  }

  if (editorial) {
    const s = editorial.scores;
    add('## Rédaction en chef', '', `Accroche ${s.hook}/10 · Structure ${s.structure}/10 · Rythme ${s.pacing}/10 · Clarté ${s.clarity}/10`, '', editorial.summaryFr, '');
  }

  if (art) add('## Direction artistique', '', `- Palette : ${art.palette}`, `- Lumière : ${art.lighting}`, `- Personnes réelles : ${art.realPeopleRule}`, '');

  if (packaging) {
    add('## Packaging YouTube', '', `**Titre retenu** : ${packaging.title}`, '', '**Autres titres** :', ...packaging.titleOptions.map(t => `- ${t}`), '');
    add(`**Miniature** : ${packaging.thumbnail.image} — texte « ${packaging.thumbnail.words} »`, '');
    if (packaging.description) add('**Description**', '', '```', packaging.description, '```', '');
  }

  if (compliance) {
    add('## Conformité', '', `Verdict : **${compliance.verdict === 'pass' ? 'conforme' : 'bloqué'}**`, '');
    add(...compliance.checks.map(c => `- ${c.status === 'pass' ? '✅' : c.status === 'warn' ? '⚠️' : '❌'} ${c.name}${c.note ? ` — ${c.note}` : ''}`), '');
    if (compliance.requiredFixes.length) add('**Corrections exigées**', '', ...compliance.requiredFixes.map(f => `- ${f}`), '');
  }

  add('## Journal de production', '');
  add(...r.entries.map(e => `- ${e.at.replace('T', ' ').slice(0, 16)} · **${e.role}** · ${e.event} — ${e.summary}`), '');

  return lines.join('\n');
}
