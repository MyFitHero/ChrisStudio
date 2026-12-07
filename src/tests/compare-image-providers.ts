import '../load-env.js';
import axios from 'axios';
import { copyFile, mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { channels } from '../config/channels.js';
import { ImageGenerator } from '../services/ai-visual-collector.js';
import { FalImageGenerator } from '../services/fal-image-generator.js';
import { HfImageGenerator } from '../services/hf-image-generator.js';
import { KieImageGenerator } from '../services/kie-image-generator.js';

/**
 * Same prompts through every configured provider, saved side by side in output/image-compare/.
 * Usage: npm run compare:images   (needs HF_TOKEN plus KIE_API_KEY and/or FAL_KEY in .env)
 */
const SAMPLES: Array<{ channelId: string; prompt: string }> = [
  { channelId: 'rise-and-ruin', prompt: 'A 1975 laboratory bench with an early boxy digital camera prototype wired to a cassette recorder, an engineer seen from behind, wide shot' },
  { channelId: 'rise-and-ruin', prompt: 'An empty video rental store at closing time in 2010, rows of blue shelves, flickering fluorescent lights, a single shopper seen from behind' },
  { channelId: 'failure-point', prompt: 'A hotel atrium in 1981 with two suspended steel walkways above a crowded dance floor, wide establishing shot from ground level' },
  { channelId: 'failure-point', prompt: 'A long suspension bridge twisting in strong wind over a grey strait in 1940, seen from a distant hillside' },
  { channelId: 'human-odyssey', prompt: 'A Roman legionary at dawn cooking porridge over a small fire inside a wooden fort, close-up on hands and bronze pot' },
  { channelId: 'human-odyssey', prompt: 'A crowded medieval village street at midday, peasants carrying baskets of bread and turnips, timber houses, mud road' }
];

const OUT = path.resolve('output', 'image-compare');

async function save(result: string, file: string): Promise<void> {
  if (/^https?:\/\//i.test(result)) {
    const response = await axios.get<ArrayBuffer>(result, { responseType: 'arraybuffer', timeout: 60_000 });
    await writeFile(file, Buffer.from(response.data));
  } else {
    await copyFile(result, file);
  }
}

async function main() {
  const providers: Array<{ name: string; generator: ImageGenerator }> = [];
  if (process.env.HF_TOKEN) providers.push({ name: 'hf', generator: new HfImageGenerator() });
  if (process.env.KIE_API_KEY) providers.push({ name: 'kie', generator: new KieImageGenerator() });
  if (process.env.FAL_KEY) providers.push({ name: 'fal', generator: new FalImageGenerator() });
  if (providers.length < 2) {
    console.error('❌ Need at least two providers in .env: HF_TOKEN plus KIE_API_KEY and/or FAL_KEY.');
    process.exit(1);
  }

  await mkdir(OUT, { recursive: true });
  const rows: Array<{ sample: number; provider: string; model: string; seconds: number; file?: string; error?: string }> = [];

  for (const [i, sample] of SAMPLES.entries()) {
    const prompt = `${sample.prompt}, ${channels[sample.channelId].aiImageStyle}`;
    for (const { name, generator } of providers) {
      const started = Date.now();
      try {
        const result = await generator.generate(prompt);
        const file = `${i + 1}-${sample.channelId}-${name}${path.extname(result.split('?')[0]) || '.jpg'}`;
        await save(result, path.join(OUT, file));
        rows.push({ sample: i + 1, provider: name, model: generator.model, seconds: (Date.now() - started) / 1000, file });
        console.log(`✅ ${i + 1}/${SAMPLES.length} ${name}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
      } catch (error) {
        rows.push({ sample: i + 1, provider: name, model: generator.model, seconds: (Date.now() - started) / 1000, error: (error as Error).message });
        console.log(`❌ ${i + 1}/${SAMPLES.length} ${name}: ${(error as Error).message}`);
      }
    }
  }

  const summary = providers.map(({ name, generator }) => {
    const mine = rows.filter(r => r.provider === name);
    const ok = mine.filter(r => r.file);
    const avg = ok.length ? ok.reduce((s, r) => s + r.seconds, 0) / ok.length : 0;
    return `| ${name} | ${generator.model} | ${ok.length}/${mine.length} | ${avg.toFixed(1)} s |`;
  });

  const report = [
    '# Comparaison des fournisseurs d\'images',
    '',
    '| Fournisseur | Modèle | Réussies | Temps moyen |',
    '|---|---|---|---|',
    ...summary,
    '',
    'Coût réel : comparer la consommation sur huggingface.co/settings/billing et sur le tableau de bord kie.ai / fal.ai.',
    '',
    ...SAMPLES.flatMap((sample, i) => [
      `## ${i + 1}. ${sample.channelId}`,
      '',
      `> ${sample.prompt}`,
      '',
      ...rows
        .filter(r => r.sample === i + 1)
        .map(r => (r.file ? `**${r.provider}** (${r.seconds.toFixed(1)} s)\n\n![${r.provider}](${r.file})\n` : `**${r.provider}** : échec — ${r.error}\n`)),
      ''
    ])
  ].join('\n');
  await writeFile(path.join(OUT, 'report.md'), report);

  const html = `<!doctype html><meta charset="utf-8"><title>Comparaison images</title>
<style>body{font:14px system-ui;margin:16px;background:#111;color:#eee}.row{display:grid;grid-template-columns:repeat(${providers.length},1fr);gap:8px;margin-bottom:24px}img{width:100%;border-radius:4px}p{margin:4px 0}</style>
${SAMPLES.map((sample, i) => `<h3>${i + 1}. ${sample.channelId}</h3><p>${sample.prompt}</p><div class="row">${providers
    .map(({ name }) => {
      const r = rows.find(x => x.sample === i + 1 && x.provider === name);
      return `<div><p><b>${name}</b> ${r ? `${r.seconds.toFixed(1)} s` : ''}</p>${r?.file ? `<img src="${r.file}">` : `<p>échec</p>`}</div>`;
    })
    .join('')}</div>`).join('\n')}`;
  await writeFile(path.join(OUT, 'index.html'), html);

  console.log(`\n📁 Résultats : ${OUT}\\index.html (ouvre-le dans ton navigateur) et report.md`);
}

main().catch(error => {
  console.error('❌', error);
  process.exit(1);
});
