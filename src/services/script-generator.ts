import { CLAUDE_MODEL, generateText } from './claude-client.js';
import { loadBible, loadCharter } from '../studio/documents.js';
import { Channel, VideoScript, ScriptSection } from '../types/index.js';
import logger from '../utils/logger.js';

export type ScriptDurationMode = 'normal' | 'expand' | 'compress';

export type ContentType = 'hook' | 'reveal' | 'exposition' | 'action' | 'conclusion' | 'transition_moment';

export type EmotionalTone = 'curiosity' | 'tension' | 'wonder' | 'mystery' | 'excitement' | 'resolution' | 'intrigue';

export interface EnhancedSection extends ScriptSection {
  contentType: ContentType;
  emotionalTone: EmotionalTone;
  act: 1 | 2 | 3;
  isMicroHook?: boolean;
  cliffhanger?: string;
}

export interface EnhancedVideoScript extends VideoScript {
  sections: EnhancedSection[];
  microHooks: Array<{
    timestamp: number;
    text: string;
    type: 'question' | 'teaser' | 'callback' | 'stakes';
  }>;
  emotionalArc: Array<{
    timestamp: number;
    intensity: number; // 0-10
    tone: EmotionalTone;
  }>;
  threeActStructure: {
    act1End: number; // Section index
    act2End: number; // Section index
    climaxSection: number; // Section index
  };
}

export interface ScriptGenerationOptions {
  mode?: ScriptDurationMode;
  targetWordCount?: { min: number; max: number };
  model?: string;
  targetDurationMinutes?: number;
}

// Storytelling patterns for YouTube retention
const MICRO_HOOK_PATTERNS = {
  question: [
    "But here's where things get strange...",
    "What happened next changed everything.",
    "But wait... there's more to this story.",
    "And that's when they discovered something unexpected.",
    "But this was just the beginning.",
    "What if I told you it gets even more bizarre?"
  ],
  teaser: [
    "In just a moment, you'll see why this matters.",
    "Stay with me, because what comes next is mind-blowing.",
    "The answer might surprise you.",
    "But the real revelation is still to come.",
    "Keep watching, because this changes everything we know."
  ],
  callback: [
    "Remember what we said earlier? This proves it.",
    "Now you understand why that detail was so important.",
    "This connects directly to what we discovered before.",
    "And suddenly, everything starts to make sense."
  ],
  stakes: [
    "The consequences were enormous.",
    "Everything hung in the balance.",
    "The stakes couldn't have been higher.",
    "Failure was not an option.",
    "The world was watching."
  ]
};

export interface ScriptStudioContext {
  /** Showrunner's episode brief (angle, thesis). */
  brief?: unknown;
  /** Researcher's dossier: the only allowed source of facts. */
  dossier?: unknown;
  /** Previous draft and the corrections the reviewers (or Christophe) require. */
  revision?: { previousScript: VideoScript; requiredChanges: string[] };
}

export class ScriptGenerator {
  async generateScript(
    channel: Channel,
    topic: string,
    options: ScriptGenerationOptions = {},
    studio: ScriptStudioContext = {}
  ): Promise<EnhancedVideoScript> {
    const prompt = this.buildEnhancedPrompt(channel, topic, options, studio);

    logger.info({ model: CLAUDE_MODEL, topic, mode: options.mode || 'normal', revision: !!studio.revision }, 'Generating enhanced script');

    const content = await generateText({
      maxTokens: 32000,
      effort: 'high',
      system: [
        {
          type: 'text',
          text: `${loadCharter('scriptwriter')}

---

${loadBible(channel.id)}

---

You write the narration in English. Always respond with valid JSON only, no markdown formatting.`,
          cache_control: { type: 'ephemeral' }
        }
      ],
      prompt
    });

    logger.info({ responseLength: content.length }, 'Received script response');
    return this.parseEnhancedScript(content);
  }

  private buildEnhancedPrompt(
    channel: Channel,
    topic: string,
    options: ScriptGenerationOptions,
    studio: ScriptStudioContext
  ): string {
    const mode = options.mode || 'normal';
    const targetMinutes = options.targetDurationMinutes || 11;
    const targetWords = options.targetWordCount || { min: 1450, max: 1750 };

    const durationGuidance =
      mode === 'expand'
        ? `The previous version was too short. EXPAND with richer detail from the research dossier while maintaining engagement.`
        : mode === 'compress'
          ? `The previous version was too long. COMPRESS by removing redundancy while keeping the strongest beats.`
          : `Keep the script naturally paced.`;

    const studioBlock = [
      studio.brief ? `=== EPISODE BRIEF (from the showrunner) ===\n${JSON.stringify(studio.brief, null, 2)}` : '',
      studio.dossier
        ? `=== RESEARCH DOSSIER (the ONLY allowed source of facts) ===\n${JSON.stringify(studio.dossier, null, 2)}`
        : '',
      studio.revision
        ? `=== REVISION REQUIRED ===\nApply EVERY required change below, then return the full revised script.\n${studio.revision.requiredChanges
            .map((c, i) => `${i + 1}. ${c}`)
            .join('\n')}\n\nPrevious draft:\n${JSON.stringify(studio.revision.previousScript)}`
        : ''
    ]
      .filter(Boolean)
      .join('\n\n');

    return `You are writing an episode of "${channel.name}" (${channel.description}).
Topic: "${topic}"
Follow the structure imposed by the channel bible, section by section.

${studioBlock}

=== RETENTION ===
1. Re-engage the viewer every 2-3 minutes with a hook specific to this story (a question, a stake, a callback). Never reuse stock phrases.
2. The script has peaks and valleys: strong opening, build-up, a clear turning point, a moment of reflection, a satisfying ending.
3. Some sections end on an honest open question that the next section answers.

=== CONSTRAINTS ===
- Total length: ${targetWords.min}-${targetWords.max} words (target: ${targetMinutes} minutes narration)
- Hook: Punchy, ~7-10 seconds, immediately grabs attention
- Sections: 8-12 sections, each with:
  - Clear content type (hook/reveal/exposition/action/conclusion/transition_moment)
  - Emotional tone (curiosity/tension/wonder/mystery/excitement/resolution/intrigue)
  - Act assignment (1, 2, or 3)
  - Specific visual search query (concrete nouns: locations, objects, artifacts)
  - Duration suggestion based on pacing (shorter for action: 30-60s, longer for exposition: 60-90s)
- Each section narration: 2-4 dynamic paragraphs, not monolithic blocks
- Conclusion: Memorable, thought-provoking, invites reflection

Duration calibration: ${durationGuidance}

=== OUTPUT FORMAT ===
Respond with this exact JSON structure:
{
  "title": "Clickable, curiosity-inducing title (60 chars max)",
  "hook": "7-10 second attention grabber that poses a compelling question or scenario",
  "sections": [
    {
      "narration": "Section narration with 2-4 dynamic paragraphs. Use line breaks between paragraphs.",
      "visualType": "image or video",
      "searchQuery": "Specific, concrete visual keywords (e.g., 'ancient Roman aqueduct ruins aerial view')",
      "duration": 60,
      "transition": "fade|dissolve|dip_to_black|wipe_left|zoom_in",
      "contentType": "hook|reveal|exposition|action|conclusion|transition_moment",
      "emotionalTone": "curiosity|tension|wonder|mystery|excitement|resolution|intrigue",
      "act": 1,
      "isMicroHook": false,
      "cliffhanger": "Optional: mini-cliffhanger sentence to end this section"
    }
  ],
  "conclusion": "Final powerful statement that resonates and invites reflection",
  "duration": ${targetMinutes * 60},
  "microHooks": [
    {
      "timestamp": 120,
      "text": "But here's where things get strange...",
      "type": "question|teaser|callback|stakes"
    }
  ],
  "emotionalArc": [
    {"timestamp": 0, "intensity": 8, "tone": "curiosity"},
    {"timestamp": 120, "intensity": 7, "tone": "wonder"},
    {"timestamp": 300, "intensity": 9, "tone": "tension"},
    {"timestamp": 450, "intensity": 5, "tone": "mystery"},
    {"timestamp": 550, "intensity": 9, "tone": "excitement"},
    {"timestamp": 660, "intensity": 7, "tone": "resolution"}
  ],
  "threeActStructure": {
    "act1End": 2,
    "act2End": 7,
    "climaxSection": 6
  }
}`;
  }

  private parseEnhancedScript(response: string): EnhancedVideoScript {
    if (!response || response.trim().length === 0) {
      throw new Error('Empty response from Anthropic');
    }

    // Extract JSON from markdown code blocks if present
    const jsonMatch = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    let jsonStr = jsonMatch ? jsonMatch[1] : response;

    // Clean up the JSON string
    jsonStr = jsonStr.trim();

    // Remove any trailing commas before closing braces/brackets
    jsonStr = jsonStr.replace(/,(\s*[}\]])/g, '$1');

    try {
      const parsed = JSON.parse(jsonStr);

      // Validate required fields
      if (!parsed.title || !parsed.sections || !Array.isArray(parsed.sections)) {
        throw new Error('Missing required fields: title or sections');
      }

      // Ensure all enhanced fields exist with defaults
      const enhanced: EnhancedVideoScript = {
        ...parsed,
        microHooks: parsed.microHooks || this.generateDefaultMicroHooks(parsed.sections),
        emotionalArc: parsed.emotionalArc || this.generateDefaultEmotionalArc(parsed.duration || 660),
        threeActStructure: parsed.threeActStructure || this.calculateActStructure(parsed.sections)
      };

      // Ensure all sections have enhanced fields
      enhanced.sections = enhanced.sections.map((section: any, index: number) => ({
        ...section,
        contentType: section.contentType || this.inferContentType(index, enhanced.sections.length),
        emotionalTone: section.emotionalTone || 'curiosity',
        act: section.act || this.inferAct(index, enhanced.sections.length),
        isMicroHook: section.isMicroHook || false
      }));

      return enhanced;
    } catch (error: any) {
      logger.error({
        error: error.message,
        responsePreview: response.substring(0, 500)
      }, 'Failed to parse enhanced script');
      throw new Error(`Invalid script format from Claude: ${error.message}`);
    }
  }

  private generateDefaultMicroHooks(sections: any[]): EnhancedVideoScript['microHooks'] {
    const hooks: EnhancedVideoScript['microHooks'] = [];
    let cumulativeTime = 0;

    sections.forEach((section, index) => {
      cumulativeTime += section.duration || 60;

      // Add micro-hook every ~150 seconds (2.5 minutes)
      if (cumulativeTime >= 150 && hooks.length < Math.floor(cumulativeTime / 150)) {
        const hookTypes = ['question', 'teaser', 'callback', 'stakes'] as const;
        const type = hookTypes[index % hookTypes.length];
        const patterns = MICRO_HOOK_PATTERNS[type];

        hooks.push({
          timestamp: cumulativeTime,
          text: patterns[Math.floor(Math.random() * patterns.length)],
          type
        });
      }
    });

    return hooks;
  }

  private generateDefaultEmotionalArc(duration: number): EnhancedVideoScript['emotionalArc'] {
    const tones: EmotionalTone[] = ['curiosity', 'wonder', 'tension', 'mystery', 'excitement', 'resolution'];

    return [
      { timestamp: 0, intensity: 8, tone: 'curiosity' },
      { timestamp: Math.round(duration * 0.15), intensity: 7, tone: 'wonder' },
      { timestamp: Math.round(duration * 0.4), intensity: 9, tone: 'tension' },
      { timestamp: Math.round(duration * 0.55), intensity: 5, tone: 'mystery' },
      { timestamp: Math.round(duration * 0.75), intensity: 9, tone: 'excitement' },
      { timestamp: duration, intensity: 7, tone: 'resolution' }
    ];
  }

  private calculateActStructure(sections: any[]): EnhancedVideoScript['threeActStructure'] {
    const total = sections.length;
    return {
      act1End: Math.max(1, Math.floor(total * 0.25)),
      act2End: Math.max(2, Math.floor(total * 0.75)),
      climaxSection: Math.max(1, Math.floor(total * 0.7))
    };
  }

  private inferContentType(index: number, total: number): ContentType {
    const position = index / total;

    if (index === 0) return 'hook';
    if (index === total - 1) return 'conclusion';
    if (position < 0.25) return 'exposition';
    if (position < 0.5) return 'action';
    if (position < 0.75) return Math.random() > 0.5 ? 'reveal' : 'action';
    return 'exposition';
  }

  private inferAct(index: number, total: number): 1 | 2 | 3 {
    const position = index / total;
    if (position < 0.25) return 1;
    if (position < 0.75) return 2;
    return 3;
  }

  /**
   * Get suggested pacing based on content type
   */
  static getSuggestedDuration(contentType: ContentType): { min: number; max: number } {
    const pacingMap: Record<ContentType, { min: number; max: number }> = {
      hook: { min: 5, max: 10 },
      reveal: { min: 30, max: 60 },
      exposition: { min: 45, max: 90 },
      action: { min: 20, max: 45 },
      conclusion: { min: 30, max: 60 },
      transition_moment: { min: 5, max: 15 }
    };
    return pacingMap[contentType];
  }

  /**
   * Get micro-hook patterns for manual insertion
   */
  static getMicroHookPatterns(): typeof MICRO_HOOK_PATTERNS {
    return MICRO_HOOK_PATTERNS;
  }
}
