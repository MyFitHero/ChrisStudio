import { Channel, VideoScript } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { FactCheckReport, factCheckReportSchema, ResearchDossier } from '../schemas.js';
import { scriptNarration } from './scriptwriter.js';

export function checkFacts(channel: Channel, script: VideoScript, dossier: ResearchDossier): Promise<FactCheckReport> {
  return runRole({
    role: 'fact-checker',
    channel,
    effort: 'high',
    webSearchMaxUses: 5,
    task: `Check every factual statement of the narration against the research dossier.
Use web search only for statements the dossier does not cover.
Verdict "revise" as soon as there is one critical or major issue.`,
    input: { title: script.title, narration: scriptNarration(script), dossier },
    schema: factCheckReportSchema,
    format: `{
  "verdict": "revise",
  "issues": [{ "quote": "exact passage", "problem": "The dossier dates this to 1975, not 1973", "severity": "major", "fix": "Say 1975" }],
  "unsupportedClaims": ["passage with no source"],
  "summaryFr": "Résumé du contrôle en français."
}`
  });
}

/** The fact-checker cannot wave through a blocking issue, whatever verdict it wrote. */
export function factCheckBlocks(report: FactCheckReport): boolean {
  return report.verdict === 'revise' || report.issues.some(i => i.severity !== 'minor');
}
