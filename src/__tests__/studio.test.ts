import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { mkdtempSync } from 'fs';
import { readFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { z } from 'zod';

// Studio files (journal, ledger, meta) are written relative to cwd: run in a scratch directory.
const repoStudio = path.resolve(process.cwd(), 'src', 'studio');
process.env.STUDIO_DIR = repoStudio;
process.env.DUB_LANGUAGES = '';
process.chdir(mkdtempSync(path.join(os.tmpdir(), 'chrisstudio-')));

const generateText = vi.fn();
vi.mock('../services/claude-client.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../services/claude-client.js')>()),
  generateText: (...args: unknown[]) => generateText(...args)
}));

const roles = {
  commissionEpisode: vi.fn(),
  screenTopic: vi.fn(),
  finalReview: vi.fn(),
  researchEpisode: vi.fn(),
  writeScript: vi.fn(),
  checkFacts: vi.fn(),
  reviewScript: vi.fn(),
  directVisuals: vi.fn(),
  packageEpisode: vi.fn()
};
vi.mock('../studio/roles/showrunner.js', () => ({ commissionEpisode: (...a: unknown[]) => roles.commissionEpisode(...a) }));
vi.mock('../studio/roles/compliance.js', async o => ({
  ...(await o<typeof import('../studio/roles/compliance.js')>()),
  screenTopic: (...a: unknown[]) => roles.screenTopic(...a),
  finalReview: (...a: unknown[]) => roles.finalReview(...a)
}));
vi.mock('../studio/roles/researcher.js', async o => ({
  ...(await o<typeof import('../studio/roles/researcher.js')>()),
  researchEpisode: (...a: unknown[]) => roles.researchEpisode(...a)
}));
vi.mock('../studio/roles/scriptwriter.js', async o => ({
  ...(await o<typeof import('../studio/roles/scriptwriter.js')>()),
  writeScript: (...a: unknown[]) => roles.writeScript(...a)
}));
vi.mock('../studio/roles/fact-checker.js', async o => ({
  ...(await o<typeof import('../studio/roles/fact-checker.js')>()),
  checkFacts: (...a: unknown[]) => roles.checkFacts(...a)
}));
vi.mock('../studio/roles/story-editor.js', async o => ({
  ...(await o<typeof import('../studio/roles/story-editor.js')>()),
  reviewScript: (...a: unknown[]) => roles.reviewScript(...a)
}));
vi.mock('../studio/roles/art-director.js', async o => ({
  ...(await o<typeof import('../studio/roles/art-director.js')>()),
  directVisuals: (...a: unknown[]) => roles.directVisuals(...a)
}));
vi.mock('../studio/roles/packaging.js', async o => ({
  ...(await o<typeof import('../studio/roles/packaging.js')>()),
  packageEpisode: (...a: unknown[]) => roles.packageEpisode(...a)
}));

let studio: {
  runRole: typeof import('../studio/role-runner.js').runRole;
  RoleOutputError: typeof import('../studio/role-runner.js').RoleOutputError;
  claudeCostUsd: typeof import('../studio/cost-ledger.js').claudeCostUsd;
  CostLedger: typeof import('../studio/cost-ledger.js').CostLedger;
  BudgetExceededError: typeof import('../studio/cost-ledger.js').BudgetExceededError;
  buildChapters: typeof import('../studio/roles/packaging.js').buildChapters;
  buildDescription: typeof import('../studio/roles/packaging.js').buildDescription;
  ProductionDirector: typeof import('../studio/production-director.js').ProductionDirector;
  ProductionJournal: typeof import('../studio/production-journal.js').ProductionJournal;
  channels: typeof import('../config/channels.js').channels;
};

beforeAll(async () => {
  // Sequential on purpose: importing a partially mocked module twice in parallel can bypass its mock.
  const director = await import('../studio/production-director.js');
  const runner = await import('../studio/role-runner.js');
  const ledger = await import('../studio/cost-ledger.js');
  const packaging = await import('../studio/roles/packaging.js');
  const journal = await import('../studio/production-journal.js');
  const config = await import('../config/channels.js');
  studio = {
    runRole: runner.runRole,
    RoleOutputError: runner.RoleOutputError,
    claudeCostUsd: ledger.claudeCostUsd,
    CostLedger: ledger.CostLedger,
    BudgetExceededError: ledger.BudgetExceededError,
    buildChapters: packaging.buildChapters,
    buildDescription: packaging.buildDescription,
    ProductionDirector: director.ProductionDirector,
    ProductionJournal: journal.ProductionJournal,
    channels: config.channels
  };
});

beforeEach(() => {
  generateText.mockReset();
  Object.values(roles).forEach(fn => fn.mockReset());
});

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');

const script = (narrationWords = 1600) => ({
  title: 'Kodak Invented the Future',
  hook: 'In 1975 a Kodak engineer built the first digital camera.',
  sections: Array.from({ length: 8 }, (_, i) => ({
    narration: words(Math.round(narrationWords / 8)),
    visualType: 'image',
    searchQuery: `kodak ${i}`,
    duration: 60,
    transition: 'fade'
  })),
  conclusion: 'And that is how it ended.',
  duration: 660
});

const dossier = {
  summaryFr: 'Synthèse de la recherche sur Kodak.',
  keyFacts: Array.from({ length: 8 }, (_, i) => ({
    claim: `Fact ${i}`,
    sourceUrl: `https://example.com/${i}`,
    sourceTitle: `Source ${i}`,
    confidence: 'high'
  })),
  timeline: [],
  people: [],
  figures: [],
  counterpoints: [],
  openQuestions: [],
  sources: Array.from({ length: 5 }, (_, i) => ({ title: `Source ${i}`, url: `https://example.com/${i}`, publisher: 'Pub', type: 'press' }))
};

const brief = {
  topic: 'How Kodak buried the digital camera',
  workingTitle: 'Kodak Invented the Future',
  angle: 'The 1975 prototype and the margin decisions',
  thesis: 'Kodak chose margins over its own invention',
  whyClick: 'Paradox',
  audience: 'Business-curious adults',
  sensitivities: []
};

const approvedFactCheck = { verdict: 'approved', issues: [], unsupportedClaims: [], summaryFr: 'OK' };
const revisedFactCheck = {
  verdict: 'revise',
  issues: [{ quote: 'In 1973', problem: 'It was 1975', severity: 'major', fix: 'Say 1975' }],
  unsupportedClaims: [],
  summaryFr: 'Date fausse'
};

function fakeDirector() {
  const pipeline = {
    renderEpisode: vi.fn().mockResolvedValue({
      videoPath: './output/videos/fake.mp4',
      scriptPath: './output/scripts/fake.json',
      audioPath: './output/audio/fake.mp3',
      audioDuration: 650,
      narrationText: 'narration',
      subtitles: { englishPath: './output/videos/fake.en.srt', timed: true },
      aiImages: 90
    })
  };
  const validator = { validate: vi.fn().mockResolvedValue({ ok: true, projectId: 'x', checks: [] }) };
  const director = new studio.ProductionDirector(pipeline as never, validator as never, {} as never);
  return { director, pipeline };
}

function happyRoles() {
  roles.commissionEpisode.mockResolvedValue(brief);
  roles.screenTopic.mockResolvedValue({ verdict: 'pass', reasons: [] });
  roles.researchEpisode.mockResolvedValue(dossier);
  roles.writeScript.mockResolvedValue(script());
  roles.checkFacts.mockResolvedValue(approvedFactCheck);
  roles.reviewScript.mockResolvedValue({
    verdict: 'approved',
    scores: { hook: 8, structure: 8, pacing: 8, clarity: 8 },
    requiredChanges: [],
    keep: [],
    summaryFr: 'Bon script'
  });
  roles.directVisuals.mockResolvedValue({
    palette: 'teal',
    lighting: 'soft',
    recurringMotifs: [],
    preferredShots: [],
    avoid: [],
    realPeopleRule: 'silhouettes only'
  });
  roles.packageEpisode.mockResolvedValue({
    titleOptions: ['A', 'B', 'C'],
    title: 'Kodak Invented the Future. Then Buried It.',
    thumbnail: { image: 'prototype camera', words: 'THEY HAD IT' },
    hookLines: 'Kodak built the first digital camera. Then it hid it.',
    chapterTitles: Array.from({ length: 8 }, (_, i) => `Part ${i + 1}`),
    tags: ['kodak', 'business', 'history', 'digital camera', 'documentary']
  });
  roles.finalReview.mockResolvedValue({ verdict: 'pass', checks: [{ name: 'Inauthentic content', status: 'pass', note: '' }], requiredFixes: [] });
}

describe('role runner', () => {
  const schema = z.object({ verdict: z.enum(['pass', 'block']) });

  it('sends an invalid deliverable back once for correction', async () => {
    generateText.mockResolvedValueOnce('not json').mockResolvedValueOnce('{"verdict":"pass"}');
    const out = await studio.runRole({ role: 'compliance', task: 't', input: {}, schema, format: '{}' });
    expect(out).toEqual({ verdict: 'pass' });
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(String(generateText.mock.calls[1][0].prompt)).toContain('rejected');
  });

  it('rejects a role that fails twice', async () => {
    generateText.mockResolvedValue('{"verdict":"maybe"}');
    await expect(studio.runRole({ role: 'compliance', task: 't', input: {}, schema, format: '{}' })).rejects.toBeInstanceOf(
      studio.RoleOutputError
    );
  });

  it('gives the role its charter and the channel bible', async () => {
    generateText.mockResolvedValueOnce('{"verdict":"pass"}');
    await studio.runRole({ role: 'compliance', channel: studio.channels['failure-point'], task: 't', input: {}, schema, format: '{}' });
    const system = String(generateText.mock.calls[0][0].system);
    expect(system).toContain('Responsable conformité');
    expect(system).toContain('Failure Point');
  });
});

describe('controller (cost ledger)', () => {
  it('prices Claude usage at list price, web searches included', () => {
    const usd = studio.claudeCostUsd('claude-opus-5-5', {
      input_tokens: 1_000_000,
      output_tokens: 100_000,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      server_tool_use: { web_search_requests: 10 }
    } as never);
    expect(usd).toBeCloseTo(4 + 2 + 0.1, 5);
  });

  it('stops production when the per-video budget would be exceeded', async () => {
    process.env.VIDEO_BUDGET_EUR = '5';
    const ledger = new studio.CostLedger(path.join(process.cwd(), 'ledger-test.json'));
    await ledger.record({ projectId: 'p1', channelId: 'c', role: 'r', kind: 'claude', usd: 5, estimated: false, detail: '' });
    await expect(ledger.assertBudget('p1', 1, 'render')).rejects.toBeInstanceOf(studio.BudgetExceededError);
    await expect(ledger.assertBudget('p2', 1, 'render')).resolves.toBeUndefined();
    delete process.env.VIDEO_BUDGET_EUR;
  });
});

describe('packaging', () => {
  it('builds YouTube chapters starting at 0:00', () => {
    const chapters = studio.buildChapters(script() as never, ['One', 'Two', 'Three'], 660);
    expect(chapters[0]).toBe('0:00 Introduction');
    expect(chapters.length).toBeGreaterThanOrEqual(3);
  });

  it('cites sources and discloses AI use in the description', () => {
    const description = studio.buildDescription(
      { hookLines: 'Hook line here.', titleOptions: [], title: 't', thumbnail: { image: '', words: '' }, chapterTitles: [], tags: [] },
      ['0:00 Introduction'],
      dossier as never
    );
    expect(description).toContain('https://example.com/0');
    expect(description).toContain('produced with AI tools');
  });
});

describe('production director (quality gates)', () => {
  const channel = () => studio.channels['rise-and-ruin'];

  it('runs every gate, sends a script back on a fact-check issue, then waits for approval', async () => {
    happyRoles();
    roles.checkFacts.mockResolvedValueOnce(revisedFactCheck).mockResolvedValueOnce(approvedFactCheck);
    const { director, pipeline } = fakeDirector();

    const outcome = await director.produce(channel(), { topic: brief.topic, projectId: 'rise-and-ruin-1' });

    expect(outcome.status).toBe('awaiting_approval');
    expect(roles.writeScript).toHaveBeenCalledTimes(2);
    expect(roles.writeScript.mock.calls[1][3].requiredChanges[0]).toContain('It was 1975');
    expect(pipeline.renderEpisode).toHaveBeenCalledTimes(1);

    const journal = await studio.ProductionJournal.load('rise-and-ruin-1');
    expect(journal.record.entries.map(e => e.role)).toEqual(
      expect.arrayContaining(['showrunner', 'compliance', 'researcher', 'scriptwriter', 'fact-checker', 'story-editor', 'packaging'])
    );
    const review = await journal.readReview();
    expect(review).toContain('Ta checklist');
    const metadata = JSON.parse(await readFile('./output/meta/rise-and-ruin-1.youtube.json', 'utf-8'));
    expect(metadata.description).toContain('Sources');

    await director.approve('rise-and-ruin-1', 'Christophe');
    expect((await studio.ProductionJournal.load('rise-and-ruin-1')).record.status).toBe('approved');
  });

  it('escalates to Christophe after 3 rejected drafts, without rendering', async () => {
    happyRoles();
    roles.checkFacts.mockResolvedValue(revisedFactCheck);
    const { director, pipeline } = fakeDirector();

    const outcome = await director.produce(channel(), { topic: brief.topic, projectId: 'rise-and-ruin-2' });

    expect(outcome.status).toBe('escalated');
    expect(roles.writeScript).toHaveBeenCalledTimes(3);
    expect(pipeline.renderEpisode).not.toHaveBeenCalled();
  });

  it('stops before research when compliance blocks the topic', async () => {
    happyRoles();
    roles.screenTopic.mockResolvedValue({ verdict: 'block', reasons: ['Ongoing investigation'] });
    const { director } = fakeDirector();

    const outcome = await director.produce(channel(), { topic: brief.topic, projectId: 'rise-and-ruin-3' });

    expect(outcome.status).toBe('escalated');
    expect(outcome.reason).toContain('Ongoing investigation');
    expect(roles.researchEpisode).not.toHaveBeenCalled();
  });

  it('sends the script back when it is far too short, before any fact-check', async () => {
    happyRoles();
    roles.writeScript.mockResolvedValueOnce(script(400)).mockResolvedValue(script());
    const { director } = fakeDirector();

    await director.produce(channel(), { topic: brief.topic, projectId: 'rise-and-ruin-4' });

    expect(roles.checkFacts).toHaveBeenCalledTimes(1);
    expect(roles.writeScript.mock.calls[1][3].requiredChanges[0]).toContain('words');
  });

  it("re-runs every check with Christophe's notes as mandatory changes", async () => {
    happyRoles();
    const { director } = fakeDirector();
    await director.produce(channel(), { topic: brief.topic, projectId: 'rise-and-ruin-5' });
    roles.writeScript.mockClear();
    roles.checkFacts.mockClear();

    const outcome = await director.revise('rise-and-ruin-5', 'Faster hook', 'Christophe');

    expect(outcome.status).toBe('awaiting_approval');
    expect(roles.writeScript.mock.calls[0][3].requiredChanges[0]).toContain('Faster hook');
    expect(roles.checkFacts).toHaveBeenCalled();
    expect((await studio.ProductionJournal.load('rise-and-ruin-5')).record.revisions).toBe(1);
  });
});

describe('localization', () => {
  it('pays for dubbed tracks only when DUB_LANGUAGES asks for them', async () => {
    const { dubLanguages } = await import('../studio/roles/localization.js');
    expect(dubLanguages({})).toEqual([]);
    expect(dubLanguages({ DUB_LANGUAGES: 'fr,es' })).toEqual(['fr', 'es']);
    expect(dubLanguages({ DUB_LANGUAGES: 'fr, xx' })).toEqual(['fr']);
  });
});
