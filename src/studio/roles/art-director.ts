import { Channel, VideoScript } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { ArtDirection, artDirectionSchema, EpisodeBrief } from '../schemas.js';

export function directVisuals(channel: Channel, brief: EpisodeBrief, script: VideoScript): Promise<ArtDirection> {
  return runRole({
    role: 'art-director',
    channel,
    effort: 'medium',
    task: `Define the visual direction of this episode for the image generation team.`,
    input: { brief, title: script.title, sections: script.sections.map(s => s.narration.slice(0, 600)) },
    schema: artDirectionSchema,
    format: `{
  "palette": "cool teal shadows, warm amber highlights",
  "lighting": "low-key office light, late afternoon",
  "recurringMotifs": ["the 1975 prototype camera on a lab bench", "Rochester headquarters tower"],
  "preferredShots": ["wide establishing shots of factories", "close-ups of hands and objects"],
  "avoid": ["recognizable faces of real executives", "logos", "readable text"],
  "realPeopleRule": "Real people appear only as silhouettes, from behind, or as hands."
}`
  });
}

/** Text handed to the image prompt writer. */
export function artDirectionBrief(direction: ArtDirection): string {
  return [
    `Palette: ${direction.palette}`,
    `Lighting: ${direction.lighting}`,
    direction.recurringMotifs.length ? `Recurring motifs (keep consistent): ${direction.recurringMotifs.join('; ')}` : '',
    direction.preferredShots.length ? `Preferred shots: ${direction.preferredShots.join('; ')}` : '',
    direction.avoid.length ? `Never show: ${direction.avoid.join('; ')}` : '',
    `Real people: ${direction.realPeopleRule}`
  ]
    .filter(Boolean)
    .join('\n');
}
