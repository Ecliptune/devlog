// public/og.png(1200x630) — 공유 카드 기본 이미지. 로고나 색이 바뀌면 다시 실행한다.
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const WIDTH = 1200;
const HEIGHT = 630;

const background = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <defs>
    <radialGradient id="blue" cx="0.8" cy="-0.1" r="0.9">
      <stop offset="0" stop-color="#40549e" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#40549e" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="violet" cx="0.08" cy="0.35" r="0.7">
      <stop offset="0" stop-color="#674e9e" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#674e9e" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="#070a12"/>
  <rect width="100%" height="100%" fill="url(#blue)"/>
  <rect width="100%" height="100%" fill="url(#violet)"/>
</svg>`);

const label = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="80">
  <line x1="${WIDTH / 2 - 28}" y1="8" x2="${WIDTH / 2 + 28}" y2="8" stroke="#d9b36c" stroke-opacity="0.6" stroke-width="2"/>
  <text x="50%" y="58" text-anchor="middle" fill="#d9b36c"
        font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" letter-spacing="12">DEVLOG</text>
</svg>`);

const logo = await sharp(await readFile("public/brand/ecliptune-logo-white.svg"), { density: 300 })
  .resize({ width: 640 })
  .png()
  .toBuffer();
const { height: logoHeight = 128 } = await sharp(logo).metadata();
const logoTop = Math.round(HEIGHT / 2 - logoHeight / 2 - 40);

await sharp(background)
  .composite([
    { input: logo, top: logoTop, left: (WIDTH - 640) / 2 },
    { input: label, top: logoTop + logoHeight + 24, left: 0 },
  ])
  .png()
  .toFile("public/og.png");

console.log(`public/og.png generated (${WIDTH}x${HEIGHT})`);
