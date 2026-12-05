import { Channel } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { EpisodeBrief, ResearchDossier, researchDossierSchema } from '../schemas.js';

export const MIN_SOURCES = 4;
export const MIN_FACTS = 8;

export function researchEpisode(channel: Channel, brief: EpisodeBrief, feedback?: string): Promise<ResearchDossier> {
  return runRole({
    role: 'researcher',
    channel,
    effort: 'high',
    webSearchMaxUses: 12,
    maxTokens: 32000,
    task: `Research this episode with web searches and build the research dossier.
Use only what you actually found; every key fact carries the URL where you found it.
Minimum: ${MIN_SOURCES} distinct sources and ${MIN_FACTS} sourced key facts.${feedback ? `\n\nYour previous dossier was rejected: ${feedback}` : ''}`,
    input: { brief },
    schema: researchDossierSchema,
    format: `{
  "summaryFr": "Synthèse en français, 5 à 8 phrases.",
  "keyFacts": [{ "claim": "Steven Sasson built the first digital camera prototype at Kodak in 1975.", "sourceUrl": "https://...", "sourceTitle": "...", "confidence": "high" }],
  "timeline": [{ "date": "1975", "event": "..." }],
  "people": ["Steven Sasson — Kodak engineer"],
  "figures": [{ "label": "Kodak revenue 1996", "value": "$16 billion", "sourceUrl": "https://..." }],
  "counterpoints": ["..."],
  "openQuestions": ["..."],
  "sources": [{ "title": "...", "url": "https://...", "publisher": "The New York Times", "type": "press" }]
}`
  });
}

export function dossierShortfall(dossier: ResearchDossier): string | null {
  const distinct = new Set(dossier.sources.map(s => s.url.replace(/[#?].*$/, ''))).size;
  if (distinct < MIN_SOURCES) return `only ${distinct} distinct sources (minimum ${MIN_SOURCES})`;
  if (dossier.keyFacts.length < MIN_FACTS) return `only ${dossier.keyFacts.length} sourced key facts (minimum ${MIN_FACTS})`;
  return null;
}
