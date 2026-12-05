import { execFile } from 'child_process';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { promisify } from 'util';
import { channels } from '../config/channels.js';
import { youtubeChannels } from '../config/youtube-channels.js';
import { PrepublishValidator } from '../services/prepublish-validator.js';
import { VoiceGeneratorFactory } from '../services/voice-generator-factory.js';
import { Channel, VideoScript } from '../types/index.js';
import { FullVideoPipeline, RenderOptions, RenderResult } from '../workflows/full-video-pipeline.js';
import { productionContext, withRole } from './context.js';
import { BudgetExceededError, costLedger } from './cost-ledger.js';
import { listProductions, ProductionJournal, ProductionStatus } from './production-journal.js';
import { buildReview } from './review.js';
import { artDirectionBrief, directVisuals } from './roles/art-director.js';
import { complianceBlocks, finalReview, screenTopic } from './roles/compliance.js';
import { checkFacts, factCheckBlocks } from './roles/fact-checker.js';
import { dubLanguages, translateNarration } from './roles/localization.js';
import { buildChapters, buildDescription, packageEpisode } from './roles/packaging.js';
import { dossierShortfall, researchEpisode } from './roles/researcher.js';
import { scriptNarration, wordCount, WORD_RANGE, writeScript } from './roles/scriptwriter.js';
import { commissionEpisode } from './roles/showrunner.js';
import { editorialBlocks, reviewScript } from './roles/story-editor.js';
import { EpisodeBrief, ResearchDossier } from './schemas.js';

const execFileAsync = promisify(execFile);

/** Initial draft + at most 2 send-backs, as the charter requires. */
const MAX_SCRIPT_DRAFTS = 3;
const DURATION_RANGE_SECONDS = { min: 9 * 60, max: 13 * 60 };

/** Rough per-stage estimates in EUR, used by the controller's budget gate before paying for a stage. */
const STAGE_ESTIMATE_EUR = { research: 1.5, draft: 0.8, render: 5, localization: 2.5, review: 0.5 };

export class EscalationError extends Error {}

export interface ProduceRequest {
  /** Topic proposed by the executive producer; the showrunner picks one when omitted. */
  topic?: string;
  projectId?: string;
  render?: RenderOptions;
}

export interface ProductionOutcome {
  projectId: string;
  status: ProductionStatus;
  videoPath?: string;
  reason?: string;
}

/**
 * The production director walks every video through the quality gates in order and keeps the journal.
 * It never writes or judges content itself: it assigns work, enforces verdicts and escalates to Christophe.
 */
export class ProductionDirector {
  constructor(
    private pipeline = new FullVideoPipeline(),
    private validator = new PrepublishValidator(),
    private voices = new VoiceGeneratorFactory()
  ) {}

  async produce(channel: Channel, request: ProduceRequest = {}): Promise<ProductionOutcome> {
    const projectId = request.projectId || `${channel.id}-${Date.now()}`;
    const journal = await ProductionJournal.open(projectId, channel.id, request.topic || '(choisi par le showrunner)');
    await journal.log('production-director', 'executed', `Production ouverte pour ${channel.name}`);

    return this.run(journal, channel, async () => {
      const brief = await this.commission(journal, channel, request.topic);
      const dossier = await this.research(journal, channel, brief);
      await this.produceFromResearch(journal, channel, brief, dossier, { requiredChanges: [] }, request.render);
    });
  }

  /** Christophe sent the video back: his notes become mandatory changes and every gate runs again. */
  async revise(projectId: string, notes: string, by: string): Promise<ProductionOutcome> {
    const journal = await ProductionJournal.load(projectId);
    const channel = channels[journal.record.channelId];
    const brief = await journal.loadDeliverable<EpisodeBrief>('brief');
    const dossier = await journal.loadDeliverable<ResearchDossier>('research');
    const previousScript = await journal.loadDeliverable<VideoScript>('script');
    if (!channel || !brief || !dossier || !previousScript) {
      throw new Error(`Production ${projectId} cannot be revised: brief, research or script is missing`);
    }

    await journal.update({
      status: 'in_production',
      revisions: journal.record.revisions + 1,
      approval: undefined,
      escalation: undefined
    });
    await journal.log('executive-producer', 'human_decision', `Renvoyée par ${by} : ${notes}`);

    return this.run(journal, channel, () =>
      this.produceFromResearch(journal, channel, brief, dossier, {
        requiredChanges: [`Executive producer's notes (mandatory): ${notes}`],
        previousScript
      })
    );
  }

  async approve(projectId: string, by: string, notes = ''): Promise<void> {
    const journal = await ProductionJournal.load(projectId);
    if (journal.record.status !== 'awaiting_approval') {
      throw new Error(`Only a video awaiting approval can be approved (current status: ${journal.record.status})`);
    }
    await journal.update({ status: 'approved', approval: { by, at: new Date().toISOString(), notes } });
    await journal.log('executive-producer', 'human_decision', `Approuvée par ${by}${notes ? ` : ${notes}` : ''}`);
    await this.writeReview(journal);
  }

  async requestChanges(projectId: string, by: string, notes: string): Promise<void> {
    const journal = await ProductionJournal.load(projectId);
    await journal.update({ status: 'changes_requested' });
    await journal.log('executive-producer', 'human_decision', `Modifications demandées par ${by} : ${notes}`);
  }

  private run(journal: ProductionJournal, channel: Channel, work: () => Promise<void>): Promise<ProductionOutcome> {
    const { projectId } = journal;
    return productionContext.run({ projectId, channelId: channel.id }, async () => {
      try {
        await work();
        return { projectId, status: journal.record.status, videoPath: journal.record.videoPath };
      } catch (error) {
        const reason = (error as Error).message;
        if (error instanceof EscalationError || error instanceof BudgetExceededError) {
          await journal.update({ status: 'escalated', escalation: { reason, at: new Date().toISOString() } });
          await journal.log('production-director', 'escalated', reason);
        } else {
          await journal.update({ status: 'failed' });
          await journal.log('production-director', 'warning', `Échec technique : ${reason}`);
        }
        await this.writeReview(journal);
        return { projectId, status: journal.record.status, videoPath: journal.record.videoPath, reason };
      }
    });
  }

  private async commission(journal: ProductionJournal, channel: Channel, topic?: string): Promise<EpisodeBrief> {
    const previousTopics = (await listProductions())
      .filter(p => p.channelId === channel.id && p.projectId !== journal.projectId)
      .map(p => p.topic);
    const brief = await commissionEpisode(channel, { proposedTopic: topic, previousTopics });
    await journal.saveDeliverable('brief', brief);
    await journal.update({ topic: brief.topic });
    await journal.log('showrunner', 'delivered', `Commande : « ${brief.workingTitle} » — angle : ${brief.angle}`);

    const screen = await screenTopic(channel, brief);
    await journal.saveDeliverable('topic-screen', screen);
    if (screen.verdict === 'block') {
      await journal.log('compliance', 'blocked', `Sujet bloqué : ${screen.reasons.join(' ; ')}`);
      throw new EscalationError(`Sujet bloqué par la conformité : ${screen.reasons.join(' ; ')}`);
    }
    await journal.log('compliance', 'approved', 'Sujet autorisé');
    return brief;
  }

  private async research(journal: ProductionJournal, channel: Channel, brief: EpisodeBrief): Promise<ResearchDossier> {
    await costLedger.assertBudget(journal.projectId, STAGE_ESTIMATE_EUR.research, 'recherche');
    let dossier = await researchEpisode(channel, brief);
    let shortfall = dossierShortfall(dossier);
    if (shortfall) {
      await journal.log('production-director', 'revise', `Dossier de recherche insuffisant (${shortfall}), renvoyé au documentaliste`);
      dossier = await researchEpisode(channel, brief, shortfall);
      shortfall = dossierShortfall(dossier);
      if (shortfall) throw new EscalationError(`Recherche insuffisante après 2 tentatives : ${shortfall}`);
    }
    await journal.saveDeliverable('research', dossier);
    await journal.log('researcher', 'delivered', `${dossier.keyFacts.length} faits sourcés, ${dossier.sources.length} sources`);
    return dossier;
  }

  private async writeApprovedScript(
    journal: ProductionJournal,
    channel: Channel,
    brief: EpisodeBrief,
    dossier: ResearchDossier,
    start: { requiredChanges: string[]; previousScript?: VideoScript }
  ): Promise<VideoScript> {
    let requiredChanges = start.requiredChanges;
    let previous = start.previousScript;

    for (let draft = 1; draft <= MAX_SCRIPT_DRAFTS; draft++) {
      await costLedger.assertBudget(journal.projectId, STAGE_ESTIMATE_EUR.draft, `script v${draft}`);
      const revision = previous && requiredChanges.length ? { previousScript: previous, requiredChanges } : undefined;
      const script = await writeScript(channel, brief, dossier, revision);
      const words = wordCount(scriptNarration(script));
      await journal.saveDeliverable(`script-v${journal.record.revisions + 1}.${draft}`, script);
      await journal.log('scriptwriter', 'delivered', `Version ${draft} : « ${script.title} », ${words} mots`);
      previous = script;

      if (words < WORD_RANGE.min * 0.9 || words > WORD_RANGE.max * 1.1) {
        requiredChanges = [
          `The narration is ${words} words long; it must be between ${WORD_RANGE.min} and ${WORD_RANGE.max} words. ${words < WORD_RANGE.min ? 'Expand with material from the dossier.' : 'Cut redundancy.'}`
        ];
        await journal.log('production-director', 'revise', `Longueur hors norme (${words} mots), renvoyé au scénariste`);
        continue;
      }

      const factCheck = await checkFacts(channel, script, dossier);
      await journal.saveDeliverable('factcheck', factCheck);
      if (factCheckBlocks(factCheck)) {
        const blocking = factCheck.issues.filter(i => i.severity !== 'minor');
        requiredChanges = blocking.length
          ? blocking.map(i => `Fact-check (${i.severity}): "${i.quote}" — ${i.problem}${i.fix ? ` Fix: ${i.fix}` : ''}`)
          : factCheck.unsupportedClaims.map(c => `Unsupported claim, remove or source it from the dossier: "${c}"`);
        await journal.log('fact-checker', 'revise', `${blocking.length} problème(s) bloquant(s) — ${factCheck.summaryFr}`);
        continue;
      }
      await journal.log('fact-checker', 'approved', factCheck.summaryFr || 'Faits vérifiés');

      const editorial = await reviewScript(channel, brief, script);
      await journal.saveDeliverable('editorial', editorial);
      if (editorialBlocks(editorial)) {
        requiredChanges = editorial.requiredChanges.length
          ? editorial.requiredChanges
          : [`The hook scored ${editorial.scores.hook}/10: rewrite it so the tension is clear within 20 seconds.`];
        await journal.log('story-editor', 'revise', editorial.summaryFr || `${requiredChanges.length} correction(s) exigée(s)`);
        continue;
      }
      await journal.log('story-editor', 'approved', editorial.summaryFr || 'Script approuvé');

      await journal.saveDeliverable('script', script);
      return script;
    }

    throw new EscalationError(
      `Script non validé après ${MAX_SCRIPT_DRAFTS} versions. Derniers points ouverts : ${requiredChanges.join(' | ')}`
    );
  }

  private async produceFromResearch(
    journal: ProductionJournal,
    channel: Channel,
    brief: EpisodeBrief,
    dossier: ResearchDossier,
    start: { requiredChanges: string[]; previousScript?: VideoScript },
    renderOptions: RenderOptions = {}
  ): Promise<void> {
    const script = await this.writeApprovedScript(journal, channel, brief, dossier, start);

    const art = await directVisuals(channel, brief, script);
    await journal.saveDeliverable('art-direction', art);
    await journal.log('art-director', 'delivered', `Palette : ${art.palette}`);

    await costLedger.assertBudget(journal.projectId, STAGE_ESTIMATE_EUR.render, 'post-production');
    const render = await withRole('post-production', async () => {
      const result = await this.pipeline.renderEpisode(channel, brief.topic, journal.projectId, script, {
        ...renderOptions,
        artDirection: artDirectionBrief(art)
      });
      await costLedger.recordEstimate('voice', result.narrationText.length, `narration EN, ${result.narrationText.length} caractères`);
      await costLedger.recordEstimate('images', result.aiImages, `${result.aiImages} images IA`);
      return result;
    });
    await journal.update({ videoPath: render.videoPath });
    await journal.log(
      'post-production',
      'executed',
      `Vidéo montée : ${Math.round(render.audioDuration / 60)} min, ${render.aiImages} images IA`
    );
    if (render.audioDuration < DURATION_RANGE_SECONDS.min || render.audioDuration > DURATION_RANGE_SECONDS.max) {
      await journal.log('post-production', 'warning', `Durée hors cible : ${Math.round(render.audioDuration)} s`);
    }

    await this.localize(journal, channel, render);
    const metadata = await this.package(journal, channel, brief, script, dossier, render);
    await this.complianceGate(journal, channel, brief, render, metadata);

    await journal.update({ status: 'awaiting_approval' });
    await journal.log('production-director', 'executed', 'Dossier de relecture prêt : en attente du producteur exécutif');
    await this.writeReview(journal);
  }

  /** Dubbed FR/ES tracks for YouTube's multi-language audio. A failure here never blocks the English video. */
  private async localize(journal: ProductionJournal, channel: Channel, render: RenderResult): Promise<void> {
    const languages = dubLanguages();
    if (languages.length === 0) return;

    const tracks: Record<string, string> = {};
    for (const language of languages) {
      try {
        await costLedger.assertBudget(journal.projectId, STAGE_ESTIMATE_EUR.localization / languages.length, `doublage ${language}`);
        const translation = await translateNarration(channel, render.narrationText, language);
        const rawAudio = await withRole('localization', async () => {
          const file = await this.voices.generateAudio(translation.narration, channel.voice, `${journal.projectId}.${language}.mp3`);
          await costLedger.recordEstimate('voice', translation.narration.length, `doublage ${language}`);
          return file;
        });
        tracks[language] = await this.fitToVideo(rawAudio, render, language, journal);
        await journal.log('localization', 'delivered', `Piste ${language.toUpperCase()} prête`);
      } catch (error) {
        if (error instanceof BudgetExceededError) throw error;
        await journal.log('localization', 'warning', `Piste ${language.toUpperCase()} non produite : ${(error as Error).message}`);
      }
    }
    await journal.saveDeliverable('dubbed-tracks', tracks);
  }

  /** YouTube expects an audio track as long as the video: speed up slightly if needed, then pad with silence. */
  private async fitToVideo(rawAudio: string, render: RenderResult, language: string, journal: ProductionJournal): Promise<string> {
    const probe = async (file: string) => {
      const { stdout } = await execFileAsync('ffprobe', ['-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
      return parseFloat(stdout.trim());
    };
    const videoSeconds = await probe(render.videoPath);
    const audioSeconds = await probe(rawAudio);
    const tempo = audioSeconds > videoSeconds ? Math.min(1.2, audioSeconds / videoSeconds) : 1;
    if (audioSeconds / videoSeconds > 1.2) {
      await journal.log('localization', 'warning', `Piste ${language.toUpperCase()} trop longue, la fin sera coupée`);
    }

    const out = path.join(path.dirname(render.videoPath), `${journal.projectId}.audio-${language}.mp3`);
    await mkdir(path.dirname(out), { recursive: true });
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      rawAudio,
      '-af',
      `atempo=${tempo.toFixed(4)},apad`,
      '-t',
      videoSeconds.toFixed(3),
      '-c:a',
      'libmp3lame',
      '-b:a',
      '192k',
      out
    ]);
    return out;
  }

  private async package(
    journal: ProductionJournal,
    channel: Channel,
    brief: EpisodeBrief,
    script: VideoScript,
    dossier: ResearchDossier,
    render: RenderResult
  ): Promise<{ title: string; description: string; tags: string[]; categoryId: string }> {
    const plan = await packageEpisode(channel, brief, script);
    const chapters = buildChapters(script, plan.chapterTitles, render.audioDuration);
    const description = buildDescription(plan, chapters, dossier);
    const metadata = {
      title: plan.title.slice(0, 100),
      description,
      tags: plan.tags.map(t => t.slice(0, 30)).slice(0, 15),
      categoryId: youtubeChannels[channel.id]?.categoryId || '27'
    };

    await journal.saveDeliverable('packaging', { ...plan, description });
    // Same cache file the dashboard reads for upload metadata.
    await mkdir('./output/meta', { recursive: true });
    await writeFile(`./output/meta/${journal.projectId}.youtube.json`, JSON.stringify(metadata, null, 2));
    await journal.log('packaging', 'delivered', `Titre : « ${plan.title} », ${chapters.length} chapitres`);
    return metadata;
  }

  private async complianceGate(
    journal: ProductionJournal,
    channel: Channel,
    brief: EpisodeBrief,
    render: RenderResult,
    metadata: { title: string; description: string; tags: string[] }
  ): Promise<void> {
    await costLedger.assertBudget(journal.projectId, STAGE_ESTIMATE_EUR.review, 'conformité');
    const prepublish = await this.validator.validate({
      videoAbsPath: path.resolve(render.videoPath),
      videoUiPath: render.videoPath.replace('./output/', '/output/'),
      metadata
    });
    const technical = [
      ...prepublish.checks.map(c => ({ check: c.label, ok: c.ok, details: c.details })),
      {
        check: 'Duration between 9 and 13 minutes',
        ok: render.audioDuration >= DURATION_RANGE_SECONDS.min && render.audioDuration <= DURATION_RANGE_SECONDS.max,
        details: `${Math.round(render.audioDuration)} s`
      },
      { check: 'English subtitles present', ok: !!render.subtitles?.englishPath }
    ];

    const factCheck = await journal.loadDeliverable<{ summaryFr?: string }>('factcheck');
    const report = await finalReview(channel, {
      brief,
      narration: render.narrationText,
      title: metadata.title,
      description: metadata.description,
      tags: metadata.tags,
      factCheckSummary: factCheck?.summaryFr || '',
      technical
    });
    await journal.saveDeliverable('compliance', report);

    if (complianceBlocks(report)) {
      await journal.log('compliance', 'blocked', report.requiredFixes.join(' ; ') || 'Veto de la conformité');
      throw new EscalationError(`Veto de la conformité : ${report.requiredFixes.join(' ; ') || 'voir le rapport'}`);
    }
    await journal.log('compliance', 'approved', `${report.checks.length} contrôles passés`);
  }

  private async writeReview(journal: ProductionJournal): Promise<void> {
    const cost = await costLedger.projectSpendEur(journal.projectId);
    await journal.writeReview(await buildReview(journal, cost));
  }
}
