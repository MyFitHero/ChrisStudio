import { z } from 'zod';

const list = <T extends z.ZodTypeAny>(item: T) => z.array(item).default([]);

export const episodeBriefSchema = z.object({
  topic: z.string().min(5),
  workingTitle: z.string().min(5),
  angle: z.string().min(10),
  thesis: z.string().min(10),
  whyClick: z.string().min(5),
  audience: z.string().min(3),
  sensitivities: list(z.string())
});
export type EpisodeBrief = z.infer<typeof episodeBriefSchema>;

export const topicScreenSchema = z.object({
  verdict: z.enum(['pass', 'block']),
  reasons: list(z.string())
});
export type TopicScreen = z.infer<typeof topicScreenSchema>;

export const researchDossierSchema = z.object({
  summaryFr: z.string().min(20),
  keyFacts: z.array(
    z.object({
      claim: z.string().min(5),
      sourceUrl: z.string().url(),
      sourceTitle: z.string().default(''),
      confidence: z.enum(['high', 'medium', 'low'])
    })
  ),
  timeline: list(z.object({ date: z.string(), event: z.string() })),
  people: list(z.string()),
  figures: list(z.object({ label: z.string(), value: z.string(), sourceUrl: z.string().default('') })),
  counterpoints: list(z.string()),
  openQuestions: list(z.string()),
  sources: z.array(
    z.object({
      title: z.string(),
      url: z.string().url(),
      publisher: z.string().default(''),
      type: z.string().default('')
    })
  )
});
export type ResearchDossier = z.infer<typeof researchDossierSchema>;

export const factCheckReportSchema = z.object({
  verdict: z.enum(['approved', 'revise']),
  issues: list(
    z.object({
      quote: z.string(),
      problem: z.string(),
      severity: z.enum(['critical', 'major', 'minor']),
      fix: z.string().default('')
    })
  ),
  unsupportedClaims: list(z.string()),
  summaryFr: z.string().default('')
});
export type FactCheckReport = z.infer<typeof factCheckReportSchema>;

export const editorialReviewSchema = z.object({
  verdict: z.enum(['approved', 'revise']),
  scores: z.object({
    hook: z.number().min(0).max(10),
    structure: z.number().min(0).max(10),
    pacing: z.number().min(0).max(10),
    clarity: z.number().min(0).max(10)
  }),
  requiredChanges: list(z.string()),
  keep: list(z.string()),
  summaryFr: z.string().default('')
});
export type EditorialReview = z.infer<typeof editorialReviewSchema>;

export const artDirectionSchema = z.object({
  palette: z.string(),
  lighting: z.string(),
  recurringMotifs: list(z.string()),
  preferredShots: list(z.string()),
  avoid: list(z.string()),
  realPeopleRule: z.string()
});
export type ArtDirection = z.infer<typeof artDirectionSchema>;

export const translationSchema = z.object({
  narration: z.string().min(50)
});
export type Translation = z.infer<typeof translationSchema>;

export const packagingPlanSchema = z.object({
  titleOptions: z.array(z.string()).min(3),
  title: z.string().min(5).max(100),
  thumbnail: z.object({ image: z.string(), words: z.string() }),
  hookLines: z.string().min(10),
  chapterTitles: list(z.string()),
  tags: z.array(z.string()).min(5)
});
export type PackagingPlan = z.infer<typeof packagingPlanSchema>;

export const complianceReportSchema = z.object({
  verdict: z.enum(['pass', 'block']),
  checks: z.array(
    z.object({
      name: z.string(),
      status: z.enum(['pass', 'warn', 'fail']),
      note: z.string().default('')
    })
  ),
  requiredFixes: list(z.string())
});
export type ComplianceReport = z.infer<typeof complianceReportSchema>;
