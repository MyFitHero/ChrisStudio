import { Channel, VideoScript } from '../../types/index.js';
import { EnhancedVideoScript, ScriptGenerator } from '../../services/script-generator.js';
import { withRole } from '../context.js';
import { EpisodeBrief, ResearchDossier } from '../schemas.js';

export const WORD_RANGE = { min: 1450, max: 1750 };

export function writeScript(
  channel: Channel,
  brief: EpisodeBrief,
  dossier: ResearchDossier,
  revision?: { previousScript: VideoScript; requiredChanges: string[] }
): Promise<EnhancedVideoScript> {
  return withRole('scriptwriter', () =>
    new ScriptGenerator().generateScript(
      channel,
      brief.topic,
      { targetWordCount: WORD_RANGE },
      { brief, dossier, revision }
    )
  );
}

/** Narration exactly as written by the scriptwriter (branding lines are added later by post-production). */
export function scriptNarration(script: VideoScript): string {
  return [script.hook, ...script.sections.map(s => s.narration), script.conclusion]
    .map(part => (part || '').trim())
    .filter(Boolean)
    .join('\n\n');
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}
