// Uso: node scripts/brand/make-logo.mjs <entrada.png> <pasta-de-saida>
// Remove o fundo branco ("color to alpha") e gera o logo completo e o símbolo.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const [input, outDir] = process.argv.slice(2);
if (!input || !outDir) {
  console.error(
    "Uso: node scripts/brand/make-logo.mjs <entrada.png> <pasta-de-saida>",
  );
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const { data, info } = await sharp(input)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const WHITE_FLOOR = 150;
for (let i = 0; i < data.length; i += 4) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  const whiteness = Math.min(r, g, b);
  const alpha = Math.max(
    0,
    Math.min(1, (255 - whiteness) / (255 - WHITE_FLOOR)),
  );
  if (alpha === 0) {
    data[i + 3] = 0;
    continue;
  }
  const unblend = (c) =>
    Math.round(Math.max(0, Math.min(255, (c - 255 * (1 - alpha)) / alpha)));
  data[i] = unblend(r);
  data[i + 1] = unblend(g);
  data[i + 2] = unblend(b);
  data[i + 3] = Math.round(alpha * data[i + 3]);
}

const transparent = sharp(data, {
  raw: { width: info.width, height: info.height, channels: 4 },
});
await transparent.clone().png().trim().toFile(join(outDir, "eletra-logo.png"));
// O corte de 0.55 foi calibrado para este original (500x455): o símbolo termina na linha ~249 e o texto começa na ~255.
const markHeight = Math.round(info.height * 0.55);
// extract e trim em etapas separadas: no sharp, os dois na mesma cadeia falham ("bad extract area").
const topPart = await sharp(await transparent.clone().png().toBuffer())
  .extract({ left: 0, top: 0, width: info.width, height: markHeight })
  .png()
  .toBuffer();
await sharp(topPart).trim().png().toFile(join(outDir, "eletra-mark.png"));
console.log("Logos gerados em", outDir);
