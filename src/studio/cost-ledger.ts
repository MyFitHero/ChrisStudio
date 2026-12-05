import { existsSync } from 'fs';
import { mkdir, readFile, writeFile } from 'fs/promises';
import path from 'path';
import type Anthropic from '@anthropic-ai/sdk';
import { setUsageListener } from '../services/claude-client.js';
import { currentProduction } from './context.js';
import logger from '../utils/logger.js';

export type CostKind = 'claude' | 'voice' | 'images';

export interface LedgerEntry {
  at: string;
  projectId: string;
  channelId: string;
  role: string;
  kind: CostKind;
  usd: number;
  /** Claude costs are exact (tokens x list price); voice and images are estimated from volume. */
  estimated: boolean;
  detail: string;
}

/** USD per million tokens (list prices). Unknown models are priced as Claude Opus 5.5. */
const CLAUDE_PRICES: Record<string, { input: number; output: number; cacheWrite: number; cacheRead: number }> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 }
};
const WEB_SEARCH_USD_EACH = 0.01;

const num = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const costSettings = () => ({
  monthlyBudgetEur: num(process.env.MONTHLY_BUDGET_EUR, 400),
  videoBudgetEur: num(process.env.VIDEO_BUDGET_EUR, 15),
  eurPerUsd: num(process.env.EUR_PER_USD, 0.87),
  voiceUsdPer1kChars: num(process.env.ELEVENLABS_USD_PER_1K_CHARS, 0.2),
  imageUsdEach: num(process.env.IMAGE_USD_EACH, 0.03)
});

export class BudgetExceededError extends Error {}

export function claudeCostUsd(model: string, usage: Anthropic.Usage): number {
  const price = CLAUDE_PRICES[model] ?? CLAUDE_PRICES['claude-opus-5-5'];
  const tokens =
    (usage.input_tokens * price.input +
      (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite +
      (usage.cache_read_input_tokens ?? 0) * price.cacheRead +
      usage.output_tokens * price.output) /
    1_000_000;
  return tokens + (usage.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_USD_EACH;
}

export class CostLedger {
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private file = path.resolve(process.cwd(), 'data', 'cost-ledger.json')) {}

  async entries(): Promise<LedgerEntry[]> {
    await this.writeChain;
    if (!existsSync(this.file)) return [];
    return JSON.parse(await readFile(this.file, 'utf-8')) as LedgerEntry[];
  }

  record(entry: Omit<LedgerEntry, 'at'>): Promise<void> {
    this.writeChain = this.writeChain
      .then(async () => {
        const all = existsSync(this.file) ? (JSON.parse(await readFile(this.file, 'utf-8')) as LedgerEntry[]) : [];
        all.push({ at: new Date().toISOString(), ...entry });
        await mkdir(path.dirname(this.file), { recursive: true });
        await writeFile(this.file, JSON.stringify(all, null, 2));
      })
      .catch(error => logger.error({ error: (error as Error).message }, 'Cost ledger write failed'));
    return this.writeChain;
  }

  /** Voice and image costs are not reported by those APIs, so they are estimated from volume. */
  recordEstimate(kind: 'voice' | 'images', units: number, detail: string): Promise<void> {
    const settings = costSettings();
    const usd = kind === 'voice' ? (units / 1000) * settings.voiceUsdPer1kChars : units * settings.imageUsdEach;
    const ctx = currentProduction();
    return this.record({
      projectId: ctx?.projectId ?? 'studio-overhead',
      channelId: ctx?.channelId ?? '',
      role: ctx?.role ?? kind,
      kind,
      usd,
      estimated: true,
      detail
    });
  }

  async spendEur(filter: (entry: LedgerEntry) => boolean): Promise<number> {
    const usd = (await this.entries()).filter(filter).reduce((sum, e) => sum + e.usd, 0);
    return usd * costSettings().eurPerUsd;
  }

  monthSpendEur(now = new Date()): Promise<number> {
    const month = now.toISOString().slice(0, 7);
    return this.spendEur(e => e.at.startsWith(month));
  }

  projectSpendEur(projectId: string): Promise<number> {
    return this.spendEur(e => e.projectId === projectId);
  }

  /** The controller's gate before each paid stage. */
  async assertBudget(projectId: string, nextStageEur: number, stage: string): Promise<void> {
    const settings = costSettings();
    const month = await this.monthSpendEur();
    if (month + nextStageEur > settings.monthlyBudgetEur) {
      throw new BudgetExceededError(
        `Budget mensuel atteint avant l'étape « ${stage} » : ${month.toFixed(2)} € dépensés + ${nextStageEur.toFixed(2)} € estimés > ${settings.monthlyBudgetEur} €.`
      );
    }
    const project = await this.projectSpendEur(projectId);
    if (project + nextStageEur > settings.videoBudgetEur) {
      throw new BudgetExceededError(
        `Budget par vidéo dépassé avant l'étape « ${stage} » : ${project.toFixed(2)} € + ${nextStageEur.toFixed(2)} € estimés > ${settings.videoBudgetEur} €.`
      );
    }
  }
}

export const costLedger = new CostLedger();

setUsageListener(({ model, usage }) => {
  const ctx = currentProduction();
  void costLedger.record({
    projectId: ctx?.projectId ?? 'studio-overhead',
    channelId: ctx?.channelId ?? '',
    role: ctx?.role ?? 'unassigned',
    kind: 'claude',
    usd: claudeCostUsd(model, usage),
    estimated: false,
    detail: `${model} in=${usage.input_tokens} out=${usage.output_tokens} search=${usage.server_tool_use?.web_search_requests ?? 0}`
  });
});
