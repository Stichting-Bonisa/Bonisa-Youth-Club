// Checks that no keys or passwords are in the repository (CLAUDE.md: "Geen
// geheimen in de repository"). Looks at every file git tracks.
// Explanation in Dutch: docs/controles.md
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const patronen = [
  [/\b(?:live|test)_[A-Za-z0-9]{30}\b/, "Mollie-sleutel"],
  [/\b(?:access|org)_[A-Za-z0-9]{40}\b/, "Mollie-toegangssleutel"],
  [/\bsb_secret_[A-Za-z0-9_-]{20,}/, "geheime Supabase-sleutel"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, "sleutel of token (JWT), bijvoorbeeld van Supabase of MailerLite"],
  [/\bmlsn\.[A-Za-z0-9]{40,}/, "MailerSend-sleutel"],
  [/\bsbp_[a-f0-9]{40}\b/, "Supabase-toegangstoken"],
  [/\bgh[pousr]_[A-Za-z0-9]{36,}/, "GitHub-token"],
  [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, "privésleutel"],
];

const bestanden = execSync("git ls-files -z", { encoding: "utf8" }).split("\0").filter(Boolean);
const fouten = [];

for (const b of bestanden) {
  // Real .env files never belong in git (.env.example is fine).
  if (/(^|\/)\.env(\.[^/]*)?$/.test(b) && !b.endsWith(".env.example")) fouten.push(`${b}: .env-bestand hoort niet in de repository`);
  let tekst;
  try { tekst = readFileSync(b, "utf8"); } catch { continue; }
  if (tekst.includes("\0")) continue; // binary file (photo, font, pdf)
  tekst.split("\n").forEach((regel, i) => {
    for (const [patroon, wat] of patronen) {
      if (patroon.test(regel)) fouten.push(`${b}:${i + 1}: lijkt op een ${wat}`);
    }
  });
}

if (fouten.length) {
  console.error("\nMogelijke geheimen in de repository:\n");
  for (const f of fouten) console.error(`  ✗ ${f}`);
  console.error("\nHaal de sleutel weg, zet hem in Supabase (Edge Functions → Secrets) en vervang hem bij de dienst zelf door een nieuwe: wat ooit in git stond, is niet meer geheim. Uitleg: docs/controles.md\n");
  process.exit(1);
}
console.log(`✓ ${bestanden.length} bestanden gecontroleerd: geen sleutels gevonden.`);
