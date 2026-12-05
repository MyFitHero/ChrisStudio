import '../load-env.js';
import { EnhancedVideoScript } from '../services/script-generator.js';
import { VoiceGeneratorFactory } from '../services/voice-generator-factory.js';
import { AssetCollector } from '../services/asset-collector.js';
import { AiVisualCollector, resolveVisualSource } from '../services/ai-visual-collector.js';
import { AssetDownloader } from '../services/asset-downloader.js';
import { VideoComposer, ComposeOptions } from '../services/video-composer.js';
import { Asset, Channel, VisualRequest, VideoScript } from '../types/index.js';
import { existsSync } from 'fs';
import { countFrenchSubtitles, frenchSubtitleLimit, generateSubtitles, SubtitleResult } from '../services/subtitle-generator.js';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { promisify } from 'util';
import { exec } from 'child_process';
import logger from '../utils/logger.js';

const execAsync = promisify(exec);

export interface RenderOptions extends Pick<ComposeOptions, 'enableMusic' | 'enableVisualEffects' | 'enableColorGrading'> {
  /** Art director's brief for this episode, passed to the image prompt writer. */
  artDirection?: string;
}

export interface RenderResult {
  videoPath: string;
  scriptPath: string;
  audioPath: string;
  audioDuration: number;
  narrationText: string;
  subtitles: SubtitleResult | null;
  aiImages: number;
}

export class FullVideoPipeline {
  private voiceGeneratorFactory: VoiceGeneratorFactory;
  private assetCollector: AssetCollector;
  private aiVisualCollector: AiVisualCollector;
  private assetDownloader: AssetDownloader;
  private videoComposer: VideoComposer;

  constructor() {
    this.voiceGeneratorFactory = new VoiceGeneratorFactory();
    this.assetCollector = new AssetCollector();
    this.aiVisualCollector = new AiVisualCollector(undefined, undefined, this.assetCollector);
    this.assetDownloader = new AssetDownloader();
    this.videoComposer = new VideoComposer();
  }

  /**
   * Post-production for a script the studio has already approved: voice, visuals, edit, subtitles.
   * Script writing and every editorial check happen upstream in the ProductionDirector.
   */
  async renderEpisode(
    channel: Channel,
    topic: string,
    projectId: string,
    script: VideoScript,
    options: RenderOptions = {}
  ): Promise<RenderResult> {
    const metaDir = './output/meta';
    const metaPath = `${metaDir}/${projectId}.json`;

    const scriptPath = `./output/scripts/${projectId}.json`;
    await mkdir('./output/scripts', { recursive: true });
    await writeFile(scriptPath, JSON.stringify(script, null, 2));

    console.log('🎙️  Voice: recording narration...');
    const narrationText = this.buildNarrationWithBranding(channel, script);
    const audioPath = await this.voiceGeneratorFactory.generateAudio(narrationText, channel.voice, `${projectId}.mp3`);
    const audioDuration = await this.probeDurationSeconds(audioPath);
    script.duration = Math.round(audioDuration);
    await writeFile(scriptPath, JSON.stringify(script, null, 2));
    console.log(`   Audio: ${Math.floor(audioDuration / 60)}:${String(Math.round(audioDuration % 60)).padStart(2, '0')}`);

    // AI images never include stock clips: record it so the pre-publish clip-ratio check does not fail.
    const visualSource = resolveVisualSource();
    await mkdir(metaDir, { recursive: true });
    await this.updateProjectManifest(metaPath, (curr) => ({
      ...curr,
      projectId,
      channelId: channel.id,
      topic,
      createdAt: curr.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      scriptPath,
      audioPath,
      videoPath: null,
      audioDurationSeconds: audioDuration,
      narrationText,
      forceImagesOnly: visualSource === 'ai',
      minClipsRequested: null
    }));

    console.log(`🎨 Visuals: ${visualSource === 'ai' ? 'AI images' : 'Pexels'}...`);
    const requests = this.buildVisualTimelineRequests(channel, topic, script, audioDuration, {
      forceImagesOnly: visualSource === 'ai'
    });
    const assets = await this.collectVisuals(channel, topic, requests, options.artDirection);
    await this.updateProjectManifest(metaPath, (curr) => ({
      ...curr,
      updatedAt: new Date().toISOString(),
      beatsPlanned: requests.length,
      requests,
      collectedAssets: assets
    }));

    console.log('📥 Downloading assets...');
    const downloadedAssets = await this.assetDownloader.downloadAssets(assets);
    await this.updateProjectManifest(metaPath, (curr) => ({
      ...curr,
      updatedAt: new Date().toISOString(),
      downloadedAssets
    }));

    console.log('🎬 Editing: composing the final video with FFmpeg...');
    const composeOptions: ComposeOptions = {
      channel,
      shortVideoStrategy: 'loop',
      enableMusic: options.enableMusic ?? true,
      enableSFX: false,
      enableVisualEffects: options.enableVisualEffects ?? true,
      enableColorGrading: options.enableColorGrading ?? true,
      musicVolume: 0.15,
      enhancedScript: script as EnhancedVideoScript
    };
    const videoPath = await this.videoComposer.composeVideo(
      script,
      audioPath,
      downloadedAssets.filter(a => a.localPath),
      `${projectId}.mp4`,
      composeOptions
    );
    await this.updateProjectManifest(metaPath, (curr) => ({
      ...curr,
      updatedAt: new Date().toISOString(),
      videoPath
    }));

    // Subtitles never block a finished video.
    const subtitles = await this.writeSubtitles(channel, topic, videoPath, audioPath, narrationText, audioDuration, true).catch(error => {
      console.warn(`⚠️  Subtitles skipped: ${(error as Error).message}`);
      return null;
    });

    return {
      videoPath,
      scriptPath,
      audioPath,
      audioDuration,
      narrationText,
      subtitles,
      aiImages: assets.filter(a => a.source === 'ai').length
    };
  }

  /**
   * Regenerate only visuals (assets + downloads + compose) using the existing script/audio on disk.
   * This is used by pre-publish “fix it” actions.
   */
  async regenerateAssetsAndRecompose(
    channel: Channel,
    topic: string,
    projectId: string,
    options: { forceImagesOnly?: boolean; minClipsRequested?: number; reuseExistingAssets?: boolean } = {}
  ): Promise<string> {
    const metaDir = './output/meta';
    const metaPath = `${metaDir}/${projectId}.json`;

    const scriptPath = `./output/scripts/${projectId}.json`;
    const audioPath = `./output/audio/${projectId}.mp3`;

    const script = JSON.parse(await readFile(scriptPath, 'utf-8')) as VideoScript;
    const audioDuration = await this.probeDurationSeconds(audioPath);

    await mkdir(metaDir, { recursive: true });

    // Recompose from the images already on disk (no new paid generation) when possible.
    let downloadedAssets: Asset[] | null = null;
    if (options.reuseExistingAssets) {
      try {
        const manifest = JSON.parse(await readFile(metaPath, 'utf-8'));
        const previous = (manifest.downloadedAssets || []) as Asset[];
        const onDisk = previous.filter(a => a.localPath && existsSync(a.localPath));
        if (onDisk.length > 0) {
          console.log(`♻️  REGEN: Reusing ${onDisk.length}/${previous.length} assets already downloaded (no new generation)`);
          downloadedAssets = onDisk;
        }
      } catch {
        // No manifest: fall through to a fresh collection.
      }
    }

    if (!downloadedAssets) {
    console.log('🎨 REGEN: Collecting visual assets...');
    const requests = this.buildVisualTimelineRequests(channel, topic, script, audioDuration, {
      forceImagesOnly: !!options.forceImagesOnly || resolveVisualSource() === 'ai',
      minClipsRequested: options.minClipsRequested
    });
    const assets = await this.collectVisuals(channel, topic, requests);

    await this.updateProjectManifest(metaPath, (curr) => ({
      ...curr,
      projectId,
      channelId: channel.id,
      topic,
      scriptPath,
      audioPath,
      updatedAt: new Date().toISOString(),
      audioDurationSeconds: audioDuration,
      beatsPlanned: requests.length,
      forceImagesOnly: !!options.forceImagesOnly,
      minClipsRequested: options.minClipsRequested ?? null,
      requests,
      collectedAssets: assets
    }));

    console.log('📥 REGEN: Downloading assets...');
    const fresh = await this.assetDownloader.downloadAssets(assets);
    downloadedAssets = fresh;

    await this.updateProjectManifest(metaPath, (curr) => ({
      ...curr,
      updatedAt: new Date().toISOString(),
      downloadedAssets: fresh
    }));
    }

    console.log('🎬 REGEN: Composing video with enhanced effects...');
    const composeOptions: ComposeOptions = {
      channel,
      shortVideoStrategy: 'loop',
      enableMusic: true,
      enableSFX: false,
      enableVisualEffects: true,
      enableColorGrading: true,
      musicVolume: 0.15,
      enhancedScript: script as EnhancedVideoScript
    };

    const videoPath = await this.videoComposer.composeVideo(
      script,
      audioPath,
      downloadedAssets.filter(a => a.localPath),
      `${projectId}.mp4`,
      composeOptions
    );

    await this.updateProjectManifest(metaPath, (curr) => ({
      ...curr,
      updatedAt: new Date().toISOString(),
      videoPath
    }));

    return videoPath;
  }

  /**
   * English subtitles for every video; French ones for the first FRENCH_SUBTITLES_LIMIT videos
   * of each channel (review copies so the author can follow the content).
   */
  private async writeSubtitles(
    channel: Channel,
    topic: string,
    videoPath: string,
    audioPath: string,
    narrationText: string,
    audioDuration: number,
    forceFrench = false
  ): Promise<SubtitleResult> {
    const videosDir = videoPath.replace(/\\/g, '/').split('/').slice(0, -1).join('/') || '.';
    const already = await countFrenchSubtitles(videosDir, channel.id);
    const french = forceFrench || already < frenchSubtitleLimit();
    if (french) {
      console.log(`💬 Writing EN + FR subtitles (French review copy ${already + 1}/${frenchSubtitleLimit()} for ${channel.name})...`);
    }
    return generateSubtitles({
      videoPath,
      audioPath,
      narrationText,
      audioDurationSeconds: audioDuration,
      french,
      context: `${channel.name} - ${channel.description}. Episode topic: ${topic}`
    });
  }

  /** Subtitles for an existing project (CLI: npm run subtitles <projectId>). */
  async subtitlesForProject(channel: Channel, projectId: string): Promise<SubtitleResult> {
    const metaPath = `./output/meta/${projectId}.json`;
    const manifest = existsSync(metaPath) ? JSON.parse(await readFile(metaPath, 'utf-8')) : {};
    const script = JSON.parse(await readFile(`./output/scripts/${projectId}.json`, 'utf-8')) as VideoScript;
    const audioPath = `./output/audio/${projectId}.mp3`;
    const narrationText: string = manifest.narrationText || this.buildNarrationWithBranding(channel, script);
    const audioDuration = await this.probeDurationSeconds(audioPath);
    return this.writeSubtitles(channel, manifest.topic || script.title, `./output/videos/${projectId}.mp4`, audioPath, narrationText, audioDuration, true);
  }

  private async updateProjectManifest(
    metaPath: string,
    mutate: (curr: any) => any
  ): Promise<void> {
    try {
      const curr = JSON.parse(await readFile(metaPath, 'utf-8'));
      const next = mutate(curr);
      await writeFile(metaPath, JSON.stringify(next, null, 2));
    } catch {
      const next = mutate({});
      await writeFile(metaPath, JSON.stringify(next, null, 2));
    }
  }

  private buildNarrationWithBranding(channel: Channel, script: VideoScript): string {
    const sting = channel.branding?.stingText?.replace('{ChannelName}', channel.name);
    const softCta = channel.branding?.softCtaText;
    const outroTeaser = channel.branding?.outroTeaserText;
    const finalCta = channel.branding?.finalCtaText;

    // Hook ~0:00–0:07 (no intro)
    const parts: string[] = [script.hook.trim()];

    // Sting 2–3s after hook
    if (sting) parts.push(sting);

    // Main body: insert soft CTA around ~1:20 by placing after first section
    script.sections.forEach((section, idx) => {
      parts.push(section.narration.trim());
      if (idx === 0 && softCta) {
        parts.push(softCta);
      }
    });

    parts.push(script.conclusion.trim());

    // Outro teaser 10–12s + final CTA
    if (outroTeaser) parts.push(outroTeaser);
    if (finalCta) parts.push(finalCta);

    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  private async probeDurationSeconds(mediaPath: string): Promise<number> {
    const { stdout } = await execAsync(
      `ffprobe -i "${mediaPath}" -show_entries format=duration -v quiet -of csv="p=0"`
    );
    const value = parseFloat(stdout.trim());
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`Unable to determine duration via ffprobe for: ${mediaPath}`);
    }
    return value;
  }

  /** AI images when VISUAL_SOURCE resolves to "ai" (KIE_API_KEY or FAL_KEY set), Pexels/local library otherwise. */
  private async collectVisuals(channel: Channel, topic: string, requests: VisualRequest[], artDirection?: string) {
    if (resolveVisualSource() === 'ai') {
      return this.aiVisualCollector.collect(channel, topic, requests, artDirection);
    }
    return this.assetCollector.collectAssetsForTimeline(requests);
  }

  private buildVisualTimelineRequests(
    channel: Channel,
    topic: string,
    script: VideoScript,
    audioDuration: number,
    overrides: { forceImagesOnly?: boolean; minClipsRequested?: number } = {}
  ): VisualRequest[] {
    // Beats timeline (indispensable): ~6–8s shots => docu monté (pas slideshow).
    const pacing = channel.pacing || { minShotSeconds: 6, maxShotSeconds: 8 };

    // Règle produit: plans ~6–8s pour un montage “docu” (même si un channel préfère plus rapide).
    const minBeat = Math.max(6, pacing.minShotSeconds);
    const maxBeat = Math.max(minBeat, Math.min(8, pacing.maxShotSeconds));

    // Majoritairement images animées + quelques clips.
    const baseMix = channel.visualMix || { image: 0.85, video: 0.15 };
    const visualMix = overrides.forceImagesOnly
      ? { image: 1, video: 0 }
      : baseMix;

    const rng = this.mulberry32(this.hashStringToSeed(`${channel.id}:${topic}:${script.title}`));

    const stingText = channel.branding?.stingText?.replace('{ChannelName}', channel.name)?.trim();
    const softCtaText = channel.branding?.softCtaText?.trim();
    const outroTeaserText = channel.branding?.outroTeaserText?.trim();
    const finalCtaText = channel.branding?.finalCtaText?.trim();

    const stingQuery = channel.id === 'failure-point'
      ? 'engineering blueprint technical drawing steel structure'
      : channel.id === 'human-odyssey'
        ? 'old map parchment everyday objects museum'
        : 'corporate headquarters glass tower city skyline';

    const outroQuery = channel.id === 'failure-point'
      ? 'abandoned industrial site overcast memorial'
      : channel.id === 'human-odyssey'
        ? 'cinematic historic village street sunset'
        : 'empty boardroom city lights night cinematic';

    type Segment = {
      label: string;
      text: string;
      baseQuery: string;
      transition?: VisualRequest['transition'];
      forceType?: VisualRequest['preferredType'];
    };

    const segments: Segment[] = [];

    // Hook first (7–8s typiquement)
    segments.push({
      label: 'hook',
      text: script.hook || topic,
      baseQuery: script.sections[0]?.searchQuery || topic,
      transition: 'fade'
    });

    // Branding sting text exists in narration; give it a dedicated segment to avoid jarring visuals.
    if (stingText) {
      segments.push({
        label: 'sting',
        text: stingText,
        baseQuery: stingQuery,
        transition: 'fade',
        forceType: 'image'
      });
    }

    // Sections: base is section.searchQuery
    script.sections.forEach((section, idx) => {
      segments.push({
        label: `section-${idx + 1}`,
        text: section.narration,
        baseQuery: section.searchQuery || topic,
        transition: section.transition
      });

      // Soft CTA is injected after first section in narration; allocate a small segment so the timeline matches audio better.
      if (idx === 0 && softCtaText) {
        segments.push({
          label: 'soft-cta',
          text: softCtaText,
          baseQuery: section.searchQuery || topic,
          transition: section.transition,
          forceType: 'image'
        });
      }
    });

    // Conclusion
    segments.push({
      label: 'conclusion',
      text: script.conclusion || '',
      baseQuery: `${topic} legacy aftermath`.
        replace(/\s+/g, ' ')
        .trim(),
      transition: 'dissolve'
    });

    if (outroTeaserText) {
      segments.push({
        label: 'outro-teaser',
        text: outroTeaserText,
        baseQuery: outroQuery,
        transition: 'fade',
        forceType: 'image'
      });
    }

    if (finalCtaText) {
      segments.push({
        label: 'final-cta',
        text: finalCtaText,
        baseQuery: outroQuery,
        transition: 'fade',
        forceType: 'image'
      });
    }

    const weights = segments.map(s => Math.max(1, this.wordCount(s.text)));
    const totalWeight = Math.max(1, weights.reduce((a, b) => a + b, 0));

    const requests: VisualRequest[] = [];
    let lastQuery: string | null = null;

    const pickType = (forceType?: VisualRequest['preferredType']): VisualRequest['preferredType'] => {
      if (forceType) return forceType;
      if (overrides.forceImagesOnly) return 'image';
      return rng() < visualMix.video ? 'video' : 'image';
    };

    const pickBeatDuration = (remaining: number): number => {
      if (remaining <= 0.2) return remaining;
      // If the remaining time is small, don't force a 6s+ beat.
      if (remaining < minBeat * 0.75) return remaining;

      const raw = minBeat + (maxBeat - minBeat) * rng();
      return Math.min(remaining, Math.max(minBeat, Math.min(maxBeat, raw)));
    };

    const pickQueryFromPalette = (
      baseQuery: string,
      theme: Channel['style']['theme'],
      preferredType: VisualRequest['preferredType'],
      beatIndex: number
    ): string => {
      const palette = this.buildBeatQueryPalette(baseQuery, theme, preferredType);
      if (palette.length === 0) return baseQuery;
      // Rotate deterministically to keep caching effective (few unique queries per segment).
      let q = palette[beatIndex % palette.length];
      if (lastQuery && q === lastQuery && palette.length > 1) {
        q = palette[(beatIndex + 1) % palette.length];
      }
      lastQuery = q;
      return q;
    };

    segments.forEach((seg, segIdx) => {
      const segSeconds = (weights[segIdx] / totalWeight) * audioDuration;
      let remaining = segSeconds;
      let beat = 0;
      const segWords = seg.text.split(/\s+/).filter(Boolean);
      let wordCursor = 0;

      while (remaining > 0.05) {
        beat += 1;
        const dur = pickBeatDuration(remaining);
        remaining -= dur;

        // Words spoken during this beat (narration is spread evenly over the segment).
        const wordEnd = remaining > 0.05
          ? Math.min(segWords.length, wordCursor + Math.max(1, Math.round((dur / segSeconds) * segWords.length)))
          : segWords.length;
        const narration = segWords.slice(wordCursor, wordEnd).join(' ');
        wordCursor = wordEnd;

        const preferredType = pickType(seg.forceType);
        const searchQuery = pickQueryFromPalette(seg.baseQuery, channel.style.theme, preferredType, beat - 1);

        requests.push({
          label: `${seg.label}-beat-${beat}`,
          preferredType,
          durationSeconds: Math.max(0.1, dur),
          transition: seg.transition,
          searchQuery,
          channelId: channel.id,
          narration: narration || seg.text.slice(0, 300)
        });
      }
    });

    // If requested, ensure we hit a minimum number of video beats.
    const minClips = Math.max(0, Math.floor(overrides.minClipsRequested || 0));
    if (!overrides.forceImagesOnly && minClips > 0) {
      const videoEligible = requests
        .map((r, idx) => ({ r, idx }))
        .filter(({ r }) => r.preferredType !== 'video');

      let currentVideos = requests.filter(r => r.preferredType === 'video').length;
      while (currentVideos < minClips && videoEligible.length > 0) {
        // deterministic pick to keep results stable
        const pickIdx = Math.floor(rng() * videoEligible.length);
        const { idx } = videoEligible.splice(pickIdx, 1)[0];
        requests[idx] = { ...requests[idx], preferredType: 'video' };
        currentVideos++;
      }
    }

    // Ensure the visual timeline is never shorter than audio (composer enforces too).
    const sum = requests.reduce((s, r) => s + r.durationSeconds, 0);
    if (sum + 0.05 < audioDuration) {
      requests[requests.length - 1].durationSeconds += (audioDuration - sum);
    }

    return requests;
  }

  private buildBeatQueryPalette(
    baseQuery: string,
    theme: Channel['style']['theme'],
    preferredType: VisualRequest['preferredType']
  ): string[] {
    const base = (baseQuery || '').trim();
    if (!base) return [];

    // Keep palettes small to preserve Pexels caching (avoid 80 unique queries).
    if (theme === 'historical') {
      if (preferredType === 'video') {
        return [
          base,
          `${base} archival footage`,
          `${base} cinematic b-roll`
        ];
      }
      return [
        base,
        `${base} archival photo`,
        `${base} old map`
      ];
    }

    if (theme === 'industrial') {
      if (preferredType === 'video') {
        return [
          base,
          `${base} industrial b-roll`,
          `${base} engineering site`
        ];
      }
      return [
        base,
        `${base} engineering blueprint`,
        `${base} industrial structure`
      ];
    }

    // corporate
    if (preferredType === 'video') {
      return [
        base,
        `${base} cinematic b-roll`,
        `${base} business district`
      ];
    }
    return [
      base,
      `${base} corporate office`,
      `${base} stock market chart`
    ];
  }

  private wordCount(text: string): number {
    return (text || '').trim().split(/\s+/).filter(Boolean).length;
  }

  private hashStringToSeed(input: string): number {
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  private mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
      t += 0x6D2B79F5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
}
