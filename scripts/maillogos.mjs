// Makes the logos for the ticket mail: PNG on a white background (mail
// programs do not show SVG), as base64 in supabase/functions/_shared/maillogos.ts.
// Run again after a logo changes: node scripts/maillogos.mjs
import sharp from "sharp";
import { writeFileSync } from "node:fs";

// Shown at this height in the mail; made 3x as large for sharp phone screens.
const logos = [
  { naam: "byc", bestand: "site/assets/img/byc-logo.svg", hoogte: 56, alt: "Bonisa Youth Club" },
  { naam: "bonisa", bestand: "site/assets/img/bonisa-logo.svg", hoogte: 36, alt: "Stichting Bonisa" },
];

const regels = [];
for (const l of logos) {
  const png = await sharp(l.bestand, { density: 600 })
    .resize({ height: l.hoogte * 3 })
    .flatten({ background: "#ffffff" })
    .png({ palette: true, compressionLevel: 9 })
    .toBuffer();
  const { width, height } = await sharp(png).metadata();
  const breedte = Math.round((width / height) * l.hoogte);
  regels.push(`  { id: "logo-${l.naam}", alt: ${JSON.stringify(l.alt)}, breedte: ${breedte}, hoogte: ${l.hoogte}, png: "${png.toString("base64")}" },`);
  console.log(`${l.naam}: ${width}x${height}, ${png.length} bytes`);
}

writeFileSync("supabase/functions/_shared/maillogos.ts", `// Made by scripts/maillogos.mjs from site/assets/img/. Do not edit by hand.
// Logos at the top of the ticket mail, sent along as inline images (cid:).
export const maillogos = [
${regels.join("\n")}
];
`);
