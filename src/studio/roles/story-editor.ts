import { Channel, VideoScript } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { EditorialReview, editorialReviewSchema, EpisodeBrief } from '../schemas.js';

export function reviewScript(channel: Channel, brief: EpisodeBrief, script: VideoScript): Promise<EditorialReview> {
  return runRole({
    role: 'story-editor',
    channel,
    effort: 'high',
    task: `Review this fact-checked script as the story editor. Score it and decide: approve, or send back with precise, actionable required changes.`,
    input: { brief, script },
    schema: editorialReviewSchema,
    format: `{
  "verdict": "approved",
  "scores": { "hook": 8, "structure": 8, "pacing": 7, "clarity": 9 },
  "requiredChanges": [],
  "keep": ["The 1975 prototype scene"],
  "summaryFr": "Avis de la rédaction en chef en français."
}`
  });
}

export function editorialBlocks(review: EditorialReview): boolean {
  return review.verdict === 'revise' || review.scores.hook < 7;
}
