// Gera os ícones PNG do PWA a partir do SVG da logomarca.
// Executado no CI/Vercel apenas quando necessário: `npm run icons`.
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const mark = (pad = 0, bg = null) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${48 + pad * 2} ${48 + pad * 2}">
  <defs><linearGradient id="g" x1="6" y1="4" x2="42" y2="46" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#FF7337"/><stop offset="1" stop-color="#EE4D2D"/></linearGradient></defs>
  ${bg ? `<rect x="${-pad}" y="${-pad}" width="${48 + pad * 2}" height="${48 + pad * 2}" fill="url(#g)"/>` : ""}
  <rect width="48" height="48" rx="${bg ? 0 : 13}" fill="url(#g)"/>
  <path d="M27 9.5h8a6.5 6.5 0 0 1 6.5 6.5v8a6.5 6.5 0 0 1-6.5 6.5h-.5v4.2l-4.9-4.2H27a6.5 6.5 0 0 1-6.5-6.5v-8A6.5 6.5 0 0 1 27 9.5Z" fill="#fff" fill-opacity=".32"/>
  <path d="M13 15h17a6.5 6.5 0 0 1 6.5 6.5V30a6.5 6.5 0 0 1-6.5 6.5H19.6l-6.1 4.9v-4.95A6.5 6.5 0 0 1 6.5 30v-8.5A6.5 6.5 0 0 1 13 15Z" fill="#fff"/>
  <path d="M14.2 21.6h13.6" stroke="#EE4D2D" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M21 22v8.6" stroke="#EE4D2D" stroke-width="3.4" stroke-linecap="round"/>
  <circle cx="14.2" cy="21.6" r="2.3" fill="#FF7337"/><circle cx="27.8" cy="21.6" r="2.3" fill="#FF7337"/>
</svg>`;

await mkdir("public/icons", { recursive: true });
await writeFile("public/icons/logo.svg", mark().trim());
await writeFile("src/app/icon.svg", mark().trim());
for (const s of [192, 512]) {
  await sharp(Buffer.from(mark())).resize(s, s).png().toFile(`public/icons/icon-${s}.png`);
}
await sharp(Buffer.from(mark(10, true))).resize(512, 512).png().toFile("public/icons/maskable-512.png");
await sharp(Buffer.from(mark(4, true))).resize(180, 180).png().toFile("src/app/apple-icon.png");
console.log("ícones gerados");
