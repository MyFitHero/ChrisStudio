import { Channel } from '../../types/index.js';
import { runRole } from '../role-runner.js';
import { ComplianceReport, complianceReportSchema, EpisodeBrief, TopicScreen, topicScreenSchema } from '../schemas.js';

export function screenTopic(channel: Channel, brief: EpisodeBrief): Promise<TopicScreen> {
  return runRole({
    role: 'compliance',
    channel,
    effort: 'medium',
    task: `Gate 2 — screen this episode brief before any research money is spent. Block it only for the reasons listed in your charter.`,
    input: { brief },
    schema: topicScreenSchema,
    format: `{ "verdict": "pass", "reasons": [] }`
  });
}

export interface FinalReviewInput {
  brief: EpisodeBrief;
  narration: string;
  title: string;
  description: string;
  tags: string[];
  factCheckSummary: string;
  technical: Array<{ check: string; ok: boolean; details?: string }>;
}

export function finalReview(channel: Channel, input: FinalReviewInput): Promise<ComplianceReport> {
  return runRole({
    role: 'compliance',
    channel,
    effort: 'high',
    task: `Gate 9 — final editorial and technical compliance review before the executive producer sees the video.
Run every check of your charter. A failed technical check is a "fail". Verdict "block" if any check fails.`,
    input: { ...input },
    schema: complianceReportSchema,
    format: `{
  "verdict": "pass",
  "checks": [
    { "name": "Inauthentic content policy", "status": "pass", "note": "Original analysis, 9 sources cited" },
    { "name": "Synthetic content disclosure", "status": "pass", "note": "Realistic AI imagery: disclose at upload" }
  ],
  "requiredFixes": []
}`
  });
}

export function complianceBlocks(report: ComplianceReport): boolean {
  return report.verdict === 'block' || report.checks.some(c => c.status === 'fail');
}
