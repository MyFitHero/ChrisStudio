import { Channel } from '../types/index.js';

export const channels: Record<string, Channel> = {
  'rise-and-ruin': {
    id: 'rise-and-ruin',
    aiImageStyle: 'premium business documentary still, photorealistic, cool corporate interiors and city skylines, controlled teal and amber palette, shallow depth of field, 35mm, highly detailed',
    name: 'Rise & Ruin',
    description: 'How great companies rise, dominate and collapse',
    assetReuseMix: {
      evergreen: 0.6,
      episode_specific: 0.4
    },
    pacing: {
      minShotSeconds: 5,
      maxShotSeconds: 7
    },
    visualMix: {
      image: 0.85,
      video: 0.15
    },
    branding: {
      stingText: '{ChannelName}',
      softCtaText: 'If you like business stories told properly, subscribe.',
      finalCtaText: 'Subscribe so you don\'t miss the next rise, or the next ruin.',
      outroTeaserText: 'Next time: another empire that thought it could not fall.',
      overlay: {
        stingStartSeconds: 7,
        stingDurationSeconds: 3,
        softCtaStartSeconds: 80,
        softCtaDurationSeconds: 5
      },
      overlayStyle: {
        fontSize: 48,
        fontColor: 'white',
        boxColor: '0x0b1e2d',
        boxOpacity: 0.5,
        boxBorderW: 18
      }
    },
    style: {
      theme: 'corporate',
      musicGenre: 'tense-ambient',
      visualStyle: 'business-documentary',
      colorGrading: 'blue-orange'
    },
    voice: {
      provider: 'elevenlabs',
      voiceId: 'gnPxliFHTp6OK6tcoA6i',
      language: 'en-US',
      stability: 0.55,
      similarityBoost: 0.75,
      style: 0.1
    }
  },
  'failure-point': {
    id: 'failure-point',
    aiImageStyle: 'sober engineering documentary still, photorealistic reconstruction, overcast natural light, muted steel and concrete tones, technical precision, wide establishing framing, film grain, highly detailed',
    name: 'Failure Point',
    description: 'Industrial and engineering disasters, explained calmly and precisely',
    assetReuseMix: {
      evergreen: 0.7,
      episode_specific: 0.3
    },
    pacing: {
      minShotSeconds: 6,
      maxShotSeconds: 8
    },
    visualMix: {
      image: 0.85,
      video: 0.15
    },
    branding: {
      stingText: '{ChannelName}',
      softCtaText: 'If you value calm, precise explanations of what went wrong, subscribe.',
      finalCtaText: 'Subscribe for the next investigation.',
      outroTeaserText: 'Next time: a single decision that brought down a structure built to last a century.',
      overlay: {
        stingStartSeconds: 7,
        stingDurationSeconds: 3,
        softCtaStartSeconds: 80,
        softCtaDurationSeconds: 5
      },
      overlayStyle: {
        fontSize: 46,
        fontColor: 'white',
        boxColor: '0x1a1a1a',
        boxOpacity: 0.55,
        boxBorderW: 18
      }
    },
    style: {
      theme: 'industrial',
      musicGenre: 'dark-ambient',
      visualStyle: 'engineering-reconstruction',
      colorGrading: 'desaturated-cold'
    },
    voice: {
      provider: 'elevenlabs',
      voiceId: '2gPFXx8pN3Avh27Dw5Ma',
      language: 'en-US',
      stability: 0.65,
      similarityBoost: 0.75,
      style: 0.05
    }
  },
  'human-odyssey': {
    id: 'human-odyssey',
    aiImageStyle: 'cinematic historical documentary still, photorealistic period-accurate reconstruction of everyday life, warm golden-hour light, film grain, 35mm, highly detailed',
    name: 'The Human Odyssey',
    description: 'How ordinary people actually lived throughout history',
    assetReuseMix: {
      evergreen: 0.7,
      episode_specific: 0.3
    },
    pacing: {
      minShotSeconds: 7,
      maxShotSeconds: 8
    },
    visualMix: {
      image: 0.9,
      video: 0.1
    },
    branding: {
      stingText: '{ChannelName}',
      softCtaText: 'If you enjoy history told through the lives of ordinary people, subscribe.',
      finalCtaText: 'Subscribe and turn on notifications for the next chapter.',
      outroTeaserText: 'Next time, we step into another century and spend a day there.',
      overlay: {
        stingStartSeconds: 7,
        stingDurationSeconds: 3,
        softCtaStartSeconds: 80,
        softCtaDurationSeconds: 5
      },
      overlayStyle: {
        fontSize: 48,
        fontColor: 'white',
        boxColor: '0x2a1a00',
        boxOpacity: 0.5,
        boxBorderW: 18
      }
    },
    style: {
      theme: 'historical',
      musicGenre: 'orchestral',
      visualStyle: 'documentary-classic',
      colorGrading: 'warm-vintage'
    },
    voice: {
      provider: 'elevenlabs',
      voiceId: 'QIhD5ivPGEoYZQDocuHI',
      language: 'en-GB',
      stability: 0.6,
      similarityBoost: 0.8,
      style: 0
    }
  }
};
