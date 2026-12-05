import { existsSync, readFileSync } from 'fs';
import path from 'path';

export type RoleId =
  | 'showrunner'
  | 'researcher'
  | 'scriptwriter'
  | 'fact-checker'
  | 'story-editor'
  | 'art-director'
  | 'localization'
  | 'packaging'
  | 'compliance';

/** Charters and bibles are plain Markdown so Christophe can read and edit them; they are read at runtime, not compiled. */
const STUDIO_DIR = process.env.STUDIO_DIR || path.resolve(process.cwd(), 'src', 'studio');

const cache = new Map<string, string>();

function readStudioFile(relative: string): string {
  const cached = cache.get(relative);
  if (cached !== undefined) return cached;
  const file = path.join(STUDIO_DIR, relative);
  if (!existsSync(file)) {
    throw new Error(`Missing studio document: ${file}`);
  }
  const content = readFileSync(file, 'utf-8');
  cache.set(relative, content);
  return content;
}

export function loadCharter(role: RoleId): string {
  return readStudioFile(path.join('charters', `${role}.md`));
}

export function loadBible(channelId: string): string {
  return readStudioFile(path.join('bibles', `${channelId}.md`));
}
