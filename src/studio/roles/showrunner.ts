import { Channel } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { EpisodeBrief, episodeBriefSchema } from '../schemas.js';

export function commissionEpisode(
  channel: Channel,
  options: { proposedTopic?: string; previousTopics: string[] }
): Promise<EpisodeBrief> {
  return runRole({
    role: 'showrunner',
    channel,
    effort: 'high',
    task: options.proposedTopic
      ? `The executive producer proposes this topic. Keep it unless it breaks the channel bible, and turn it into a precise episode brief with a sharp angle.`
      : `Pick the next episode for the channel and write its brief. Choose a documentable topic that keeps the channel promise and is not already covered.`,
    input: {
      proposedTopic: options.proposedTopic ?? null,
      alreadyProduced: options.previousTopics.slice(0, 50)
    },
    schema: episodeBriefSchema,
    format: `{
  "topic": "How Kodak invented the digital camera and then buried it",
  "workingTitle": "Kodak Invented the Future. Then It Hid It.",
  "angle": "Focus on the 1975 prototype and the internal decisions that protected film revenue",
  "thesis": "Kodak did not miss digital; it chose short-term margins over its own invention",
  "whyClick": "Paradox: the company that invented digital photography was killed by it",
  "audience": "Business-curious adults 25-55",
  "sensitivities": []
}`
  });
}
