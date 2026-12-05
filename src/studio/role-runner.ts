import { z } from 'zod';
import { ClaudeEffort, generateText, parseJsonResponse } from '../services/claude-client.js';
import { Channel } from '../types/index.js';
import { loadBible, loadCharter, RoleId } from './documents.js';
import { withRole } from './context.js';

export interface RoleCall<T> {
  role: RoleId;
  channel?: Channel;
  task: string;
  input: Record<string, unknown>;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  /** Example of the expected JSON, shown to the model. */
  format: string;
  effort?: ClaudeEffort;
  webSearchMaxUses?: number;
  maxTokens?: number;
}

export class RoleOutputError extends Error {
  constructor(public role: RoleId, detail: string) {
    super(`${role} delivered an invalid deliverable: ${detail}`);
  }
}

function validate<T>(text: string, schema: RoleCall<T>['schema']): { ok: true; value: T } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = parseJsonResponse(text);
  } catch (error) {
    return { ok: false, error: `not valid JSON (${(error as Error).message})` };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map(i => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ') };
  }
  return { ok: true, value: parsed.data };
}

/**
 * Runs one studio role: its charter (and the channel bible) as system prompt, a task, and a deliverable
 * validated against a zod schema. An invalid deliverable is sent back once for correction, then rejected.
 */
export async function runRole<T>(call: RoleCall<T>): Promise<T> {
  const system = [
    loadCharter(call.role),
    call.channel ? `\n---\n\n${loadBible(call.channel.id)}` : '',
    '\n---\n\nYou work inside the ChrisStudio production company. Stay strictly within your charter.',
    'Your deliverable is consumed by software: answer with one JSON object only, no prose around it.'
  ].join('\n');

  const prompt = `${call.task}

## Input
${JSON.stringify(call.input, null, 2)}

## Deliverable format
Respond with one JSON object shaped like this example:
${call.format}`;

  return withRole(call.role, async () => {
    const first = await generateText({
      system,
      prompt,
      effort: call.effort ?? 'medium',
      maxTokens: call.maxTokens,
      webSearchMaxUses: call.webSearchMaxUses
    });
    const checked = validate(first, call.schema);
    if (checked.ok) return checked.value;

    const repaired = await generateText({
      system,
      prompt: `${prompt}

## Rejected
The production system rejected your previous deliverable: ${checked.error}

Previous deliverable:
${first.slice(0, 30000)}

Return the corrected JSON object only.`,
      effort: 'low',
      maxTokens: call.maxTokens
    });
    const second = validate(repaired, call.schema);
    if (second.ok) return second.value;
    throw new RoleOutputError(call.role, second.error);
  });
}
