import { createHash } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { InferenceClient, InferenceClientInputError, InferenceClientProviderApiError } from '@huggingface/inference';
import logger from '../utils/logger.js';

export interface HfImageOptions {
  token?: string;
  /** Hub model id, e.g. black-forest-labs/FLUX.1-schnell (default) or black-forest-labs/FLUX.1-dev. */
  model?: string;
  width?: number;
  height?: number;
  maxRetries?: number;
  outputDir?: string;
  /** Text-to-image call (injectable for tests). */
  textToImage?: (args: { model: string; inputs: string; parameters: { width: number; height: number } }) => Promise<Blob>;
}

/**
 * Text-to-image through Hugging Face Inference Providers (provider "auto" follows the account's preferred order).
 * HF returns image bytes, not a URL, so the image is saved locally and its path is returned.
 */
export class HfImageGenerator {
  readonly model: string;
  private width: number;
  private height: number;
  private maxRetries: number;
  private outputDir: string;
  private textToImage: NonNullable<HfImageOptions['textToImage']>;

  constructor(options: HfImageOptions = {}) {
    const token = options.token ?? process.env.HF_TOKEN ?? '';
    this.model = options.model ?? process.env.HF_IMAGE_MODEL ?? 'black-forest-labs/FLUX.1-schnell';
    // Same ~1 megapixel 16:9 frame as the other providers.
    this.width = options.width ?? 1344;
    this.height = options.height ?? 768;
    this.maxRetries = options.maxRetries ?? 3;
    this.outputDir = options.outputDir ?? process.env.ASSETS_DOWNLOADS_DIR ?? './assets/downloads';

    if (options.textToImage) {
      this.textToImage = options.textToImage;
    } else {
      if (!token) logger.warn('HF_TOKEN not set - Hugging Face image generation will fail');
      const client = new InferenceClient(token);
      this.textToImage = args => client.textToImage({ ...args, provider: 'auto' }, { outputType: 'blob' });
    }
  }

  async generate(prompt: string): Promise<string> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const image = await this.textToImage({
          model: this.model,
          inputs: prompt,
          parameters: { width: this.width, height: this.height }
        });
        const bytes = Buffer.from(await image.arrayBuffer());
        if (bytes.length === 0) throw new Error('Hugging Face returned an empty image');

        const extension = image.type === 'image/jpeg' ? 'jpg' : image.type === 'image/webp' ? 'webp' : 'png';
        const name = `hf-${createHash('sha1').update(`${this.model}:${prompt}`).digest('hex').slice(0, 16)}.${extension}`;
        await mkdir(this.outputDir, { recursive: true });
        const file = path.join(this.outputDir, name);
        await writeFile(file, bytes);
        return file;
      } catch (error) {
        lastError = error;
        const status = error instanceof InferenceClientProviderApiError ? error.httpResponse.status : undefined;
        const retryable = !(error instanceof InferenceClientInputError) && (status === undefined || status === 429 || status >= 500);
        if (!retryable || attempt === this.maxRetries) break;
        const delayMs = 2000 * 2 ** attempt;
        logger.warn({ status, attempt: attempt + 1, delayMs }, 'Hugging Face request failed, retrying');
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
    throw new Error(`Hugging Face image generation failed: ${(lastError as Error)?.message ?? String(lastError)}`);
  }
}
