import { existsSync } from 'fs';
import { mkdir, readdir, readFile, writeFile } from 'fs/promises';
import path from 'path';

export type ProductionStatus =
  | 'in_production'
  | 'awaiting_approval'
  | 'changes_requested'
  | 'approved'
  | 'escalated'
  | 'failed';

export type JournalEvent =
  | 'delivered'
  | 'approved'
  | 'revise'
  | 'blocked'
  | 'executed'
  | 'warning'
  | 'escalated'
  | 'human_decision';

export interface JournalEntry {
  at: string;
  role: string;
  event: JournalEvent;
  summary: string;
}

export interface ProductionRecord {
  projectId: string;
  channelId: string;
  topic: string;
  status: ProductionStatus;
  createdAt: string;
  updatedAt: string;
  revisions: number;
  videoPath?: string;
  escalation?: { reason: string; at: string };
  approval?: { by: string; at: string; notes: string };
  entries: JournalEntry[];
}

const ROOT = path.resolve(process.cwd(), 'output', 'productions');
const SAFE_ID = /^[a-z0-9-]+$/i;

export function productionDir(projectId: string): string {
  if (!SAFE_ID.test(projectId)) throw new Error(`Invalid project id: ${projectId}`);
  return path.join(ROOT, projectId);
}

/** One folder per video: journal.json (who did what, when), each deliverable as JSON, and review.md for Christophe. */
export class ProductionJournal {
  private constructor(public record: ProductionRecord) {}

  static async open(projectId: string, channelId: string, topic: string): Promise<ProductionJournal> {
    if (existsSync(path.join(productionDir(projectId), 'journal.json'))) {
      return ProductionJournal.load(projectId);
    }
    const now = new Date().toISOString();
    const journal = new ProductionJournal({
      projectId,
      channelId,
      topic,
      status: 'in_production',
      createdAt: now,
      updatedAt: now,
      revisions: 0,
      entries: []
    });
    await journal.save();
    return journal;
  }

  static async load(projectId: string): Promise<ProductionJournal> {
    const file = path.join(productionDir(projectId), 'journal.json');
    return new ProductionJournal(JSON.parse(await readFile(file, 'utf-8')) as ProductionRecord);
  }

  static exists(projectId: string): boolean {
    return SAFE_ID.test(projectId) && existsSync(path.join(productionDir(projectId), 'journal.json'));
  }

  get projectId(): string {
    return this.record.projectId;
  }

  async log(role: string, event: JournalEvent, summary: string): Promise<void> {
    this.record.entries.push({ at: new Date().toISOString(), role, event, summary });
    // The dashboard relays console output and maps "[role]" to its progress steps.
    console.log(`🏢 [${role}] ${summary}`);
    await this.save();
  }

  async update(patch: Partial<ProductionRecord>): Promise<void> {
    Object.assign(this.record, patch);
    await this.save();
  }

  async saveDeliverable(name: string, data: unknown): Promise<void> {
    await mkdir(productionDir(this.projectId), { recursive: true });
    await writeFile(path.join(productionDir(this.projectId), `${name}.json`), JSON.stringify(data, null, 2));
  }

  async loadDeliverable<T>(name: string): Promise<T | undefined> {
    const file = path.join(productionDir(this.projectId), `${name}.json`);
    return existsSync(file) ? (JSON.parse(await readFile(file, 'utf-8')) as T) : undefined;
  }

  async writeReview(markdown: string): Promise<void> {
    await mkdir(productionDir(this.projectId), { recursive: true });
    await writeFile(path.join(productionDir(this.projectId), 'review.md'), markdown);
  }

  async readReview(): Promise<string | undefined> {
    const file = path.join(productionDir(this.projectId), 'review.md');
    return existsSync(file) ? readFile(file, 'utf-8') : undefined;
  }

  private async save(): Promise<void> {
    this.record.updatedAt = new Date().toISOString();
    await mkdir(productionDir(this.projectId), { recursive: true });
    await writeFile(path.join(productionDir(this.projectId), 'journal.json'), JSON.stringify(this.record, null, 2));
  }
}

export async function listProductions(): Promise<ProductionRecord[]> {
  const ids = await readdir(ROOT).catch(() => [] as string[]);
  const records = await Promise.all(
    ids.filter(id => ProductionJournal.exists(id)).map(async id => (await ProductionJournal.load(id)).record)
  );
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
