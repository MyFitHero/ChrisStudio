import { Channel, VideoScript } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { EpisodeBrief, PackagingPlan, packagingPlanSchema, ResearchDossier } from '../schemas.js';

export const AI_DISCLOSURE =
  'Narration and visuals produced with AI tools. Research, fact-checking and editing by the ChrisStudio team.';

export function packageEpisode(channel: Channel, brief: EpisodeBrief, script: VideoScript): Promise<PackagingPlan> {
  return runRole({
    role: 'packaging',
    channel,
    effort: 'medium',
    task: `Package this episode for YouTube. Give one short chapter title per script section, in order (${script.sections.length} sections).`,
    input: {
      brief,
      title: script.title,
      hook: script.hook,
      sections: script.sections.map((s, i) => ({ index: i, opening: s.narration.slice(0, 300) }))
    },
    schema: packagingPlanSchema,
    format: `{
  "titleOptions": ["...", "...", "..."],
  "title": "Kodak Invented Digital Photography. Then It Buried It.",
  "thumbnail": { "image": "A dusty 1975 prototype camera in a dark lab, single beam of light", "words": "THEY HAD IT" },
  "hookLines": "Two sentences that make people want to watch.",
  "chapterTitles": ["The prototype", "..."],
  "tags": ["kodak", "business history", "..."]
}`
  });
}

const timestamp = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/**
 * YouTube chapters from section word positions over the real audio duration.
 * YouTube needs a first chapter at 0:00, at least 3 chapters, each at least 10 seconds long.
 */
export function buildChapters(script: VideoScript, chapterTitles: string[], audioSeconds: number): string[] {
  const words = (text: string) => (text || '').split(/\s+/).filter(Boolean).length;
  const hookWords = words(script.hook);
  const sectionWords = script.sections.map(s => words(s.narration));
  const total = hookWords + sectionWords.reduce((a, b) => a + b, 0) + words(script.conclusion);
  if (total === 0) return [];

  const chapters: Array<{ at: number; title: string }> = [{ at: 0, title: 'Introduction' }];
  let cursor = hookWords;
  sectionWords.forEach((count, i) => {
    const at = (cursor / total) * audioSeconds;
    const title = chapterTitles[i]?.trim() || `Part ${i + 1}`;
    if (at - chapters[chapters.length - 1].at >= 10) chapters.push({ at, title });
    cursor += count;
  });
  return chapters.length >= 3 ? chapters.map(c => `${timestamp(c.at)} ${c.title}`) : [];
}

export function buildDescription(plan: PackagingPlan, chapters: string[], dossier: ResearchDossier): string {
  const sources = dossier.sources.slice(0, 10).map(s => `- ${s.publisher ? `${s.publisher}: ` : ''}${s.title} ${s.url}`);
  return [
    plan.hookLines.trim(),
    chapters.length ? `Chapters\n${chapters.join('\n')}` : '',
    sources.length ? `Sources\n${sources.join('\n')}` : '',
    AI_DISCLOSURE
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 5000);
}
