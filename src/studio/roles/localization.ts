import { Channel } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { Translation, translationSchema } from '../schemas.js';

export const LANGUAGE_NAMES: Record<string, string> = {
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  pt: 'Portuguese',
  it: 'Italian'
};

/**
 * Languages for premium ElevenLabs dubbed tracks (DUB_LANGUAGES, e.g. "fr,es"). Off by default:
 * YouTube's free auto-dubbing covers new videos; paid dubs are kept for videos that perform.
 */
export function dubLanguages(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = env.DUB_LANGUAGES ?? '';
  return raw
    .split(',')
    .map(l => l.trim().toLowerCase())
    .filter(l => l in LANGUAGE_NAMES);
}

export function translateNarration(channel: Channel, narration: string, language: string): Promise<Translation> {
  return runRole({
    role: 'localization',
    channel,
    effort: 'medium',
    maxTokens: 32000,
    task: `Translate this final English narration into ${LANGUAGE_NAMES[language]} for a dubbed audio track. Keep paragraph breaks.`,
    input: { language: LANGUAGE_NAMES[language], narration },
    schema: translationSchema,
    format: `{ "narration": "full translated narration" }`
  });
}
