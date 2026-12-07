import { Asset, Channel, VisualRequest } from '../types/index.js';
import { AssetCollector } from './asset-collector.js';
import { FalImageGenerator } from './fal-image-generator.js';
import { KieImageGenerator } from './kie-image-generator.js';
import { HfImageGenerator } from './hf-image-generator.js';
import { ImagePromptWriter } from './image-prompt-writer.js';
import logger from '../utils/logger.js';

export type VisualSource = 'ai' | 'pexels';
export type ImageProvider = 'kie' | 'fal' | 'hf';

/** Anything that turns a prompt into an image: a URL, or a local file path (Hugging Face returns bytes). */
export interface ImageGenerator {
  readonly model: string;
  generate(prompt: string): Promise<string>;
}

/** VISUAL_SOURCE=ai|pexels. Defaults to ai when an image provider key is set, pexels otherwise. */
export function resolveVisualSource(env: NodeJS.ProcessEnv = process.env): VisualSource {
  const explicit = env.VISUAL_SOURCE?.trim().toLowerCase();
  if (explicit === 'ai' || explicit === 'pexels') return explicit;
  if (env.KIE_API_KEY || env.FAL_KEY) return 'ai';
  return env.IMAGE_PROVIDER?.trim().toLowerCase() === 'hf' && env.HF_TOKEN ? 'ai' : 'pexels';
}

/** IMAGE_PROVIDER=kie|fal|hf. Defaults to kie when KIE_API_KEY is set, fal otherwise; hf is opt-in only. */
export function resolveImageProvider(env: NodeJS.ProcessEnv = process.env): ImageProvider {
  const explicit = env.IMAGE_PROVIDER?.trim().toLowerCase();
  if (explicit === 'kie' || explicit === 'fal' || explicit === 'hf') return explicit;
  return env.KIE_API_KEY ? 'kie' : 'fal';
}

export function createImageGenerator(env: NodeJS.ProcessEnv = process.env): ImageGenerator {
  const provider = resolveImageProvider(env);
  if (provider === 'hf') return new HfImageGenerator();
  return provider === 'kie' ? new KieImageGenerator() : new FalImageGenerator();
}

/**
 * Generates one AI image per timeline beat (kie.ai or fal.ai). Any beat whose generation fails falls back to Pexels,
 * so a video is always produced.
 */
export class AiVisualCollector {
  private concurrency: number;

  constructor(
    private generator: ImageGenerator = createImageGenerator(),
    private promptWriter: ImagePromptWriter = new ImagePromptWriter(),
    private fallbackCollector: Pick<AssetCollector, 'collectAssetsForTimeline'> = new AssetCollector(),
    concurrency: number = Number(process.env.IMAGE_CONCURRENCY || process.env.FAL_CONCURRENCY) || 4
  ) {
    this.concurrency = Math.max(1, concurrency);
  }

  async collect(channel: Channel, topic: string, requests: VisualRequest[], artDirection?: string): Promise<Asset[]> {
    console.log(`\n🖼️  Writing ${requests.length} image prompts...`);
    const prompts = await this.promptWriter.writePrompts(channel, topic, requests, artDirection);

    console.log(`🎨 Generating ${requests.length} images with ${this.generator.model} (x${this.concurrency} parallel)...\n`);
    const results: Array<Asset | null> = new Array(requests.length).fill(null);
    let next = 0;
    let done = 0;

    const worker = async () => {
      while (next < requests.length) {
        const i = next++;
        const req = requests[i];
        try {
          const url = await this.generator.generate(prompts[i]);
          results[i] = {
            type: 'image',
            url,
            // A local file is reused as-is by AssetDownloader (no download).
            ...(/^https?:\/\//i.test(url) ? {} : { localPath: url }),
            duration: req.durationSeconds,
            source: 'ai',
            category: 'episode_specific',
            channelId: req.channelId,
            searchQuery: req.searchQuery,
            prompt: prompts[i],
            attribution: `AI generated (${this.generator.model})`
          };
        } catch (error) {
          logger.warn({ beat: req.label, error: (error as Error).message }, 'AI image failed, will fall back to Pexels');
        }
        done++;
        if (done % 10 === 0 || done === requests.length) {
          console.log(`   ${done}/${requests.length} images`);
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(this.concurrency, requests.length) }, worker));

    const failed = results.map((r, i) => (r ? -1 : i)).filter(i => i >= 0);
    if (failed.length > 0) {
      console.log(`⚠️  ${failed.length} beats failed with AI, falling back to Pexels`);
      const fallback = await this.fallbackCollector.collectAssetsForTimeline(failed.map(i => requests[i]));
      failed.forEach((beatIndex, k) => {
        results[beatIndex] = fallback[k] ?? null;
      });
    }

    return results.filter((a): a is Asset => a !== null);
  }
}
