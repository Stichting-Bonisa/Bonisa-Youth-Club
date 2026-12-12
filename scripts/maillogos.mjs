// Makes the logos for the ticket mail as transparent PNG (mail programs do not
// show SVG), as base64 in supabase/functions/_shared/maillogos.ts.
// Two versions of each logo: in colour for a light background, and white for
// mail programs in dark mode (ticketmail.ts swaps them).
// Run again after a logo changes: node scripts/maillogos.mjs
import sharp from "sharp";
import { writeFileSync } from "node:fs";

// Shown at this height in the mail; made 3x as large for sharp phone screens.
const logos = [
  { naam: "byc", licht: "site/assets/img/byc-logo.svg", donker: "site/assets/img/byc-logo-wit.svg", hoogte: 56, alt: "Bonisa Youth Club" },
  { naam: "bonisa", licht: "site/assets/img/bonisa-logo.svg", donker: "site/assets/img/bonisa-logo-wit.svg", hoogte: 36, alt: "Stichting Bonisa" },
];

const png = async (bestand, hoogte) => {
  const buffer = await sharp(bestand, { density: 600 }).resize({ height: hoogte * 3 })
    .png({ palette: true, compressionLevel: 9 }).toBuffer();
  const { width, height } = await sharp(buffer).metadata();
  return { base64: buffer.toString("base64"), breedte: Math.round((width / height) * hoogte), bytes: buffer.length };
};

const regels = [];
for (const l of logos) {
  const licht = await png(l.licht, l.hoogte);
  const donker = await png(l.donker, l.hoogte);
  regels.push(`  {
    id: "logo-${l.naam}", alt: ${JSON.stringify(l.alt)}, breedte: ${licht.breedte}, hoogte: ${l.hoogte},
    licht: "${licht.base64}",
    donker: "${donker.base64}",
  },`);
  console.log(`${l.naam}: ${licht.bytes} + ${donker.bytes} bytes`);
}

writeFileSync("supabase/functions/_shared/maillogos.ts", `// Made by scripts/maillogos.mjs from site/assets/img/. Do not edit by hand.
// Logos at the top of the ticket mail, sent along as inline images (cid:).
// licht: in colour, for a light background; donker: white, for dark mode.
export const maillogos = [
${regels.join("\n")}
];
`);
