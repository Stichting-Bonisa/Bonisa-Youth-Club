// Where the ticket system (Supabase) can be reached. Set these in the
// Cloudflare build settings, under Settings -> Build -> Build variables and
// secrets (docs/ticketsysteem.md):
//   FUNCTIES_URL                 https://<project-ref>.supabase.co/functions/v1
//   SUPABASE_PUBLIEKE_SLEUTEL    the "publishable" key (sb_publishable_...);
//                                public by design: it only allows logging in
// Without them, the local test environment is used (npm run db:start).
// On Cloudflare (Workers Builds sets WORKERS_CI) the build stops with a clear
// message when FUNCTIES_URL or SUPABASE_PUBLIEKE_SLEUTEL is missing, instead of
// quietly building a site that tries to log in on 127.0.0.1 (the local test
// Supabase) and fails with "Controleer je internetverbinding".
function verplicht(naam) {
  if (process.env.WORKERS_CI && !(process.env[naam] || "").trim()) {
    // Names that look alike, to spot a typo or a space in the name (values are never shown).
    const lijkend = Object.keys(process.env).filter((k) => /FUNCTIES|SUPABASE|SLEUTEL/i.test(k));
    throw new Error(`${naam} ontbreekt in de bouwvariabelen van Cloudflare (Settings → Build → Build variables and secrets, docs/ticketsysteem.md §5). ` +
      `Wel gevonden: ${lijkend.length ? lijkend.map((k) => JSON.stringify(k)).join(", ") : "geen variabelen met FUNCTIES, SUPABASE of SLEUTEL in de naam"}.`);
  }
}

export default function () {
  verplicht("FUNCTIES_URL");
  verplicht("SUPABASE_PUBLIEKE_SLEUTEL");
  let functiesUrl = (process.env.FUNCTIES_URL || "http://127.0.0.1:54321/functions/v1").trim().replace(/[\/.\s]+$/, "");
  // Accept the address without "https://" (easy to forget when pasting).
  if (!/^https?:\/\//i.test(functiesUrl)) functiesUrl = `https://${functiesUrl}`;
  const herkomst = new URL(functiesUrl).origin;
  return {
    functiesUrl,
    herkomst,
    authUrl: `${herkomst}/auth/v1`,
    // Local default key of every Supabase CLI install (not a secret).
    publiekeSleutel: (process.env.SUPABASE_PUBLIEKE_SLEUTEL || "").trim() || "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",
    evenement: process.env.EVENEMENT || "jongerenzang-2027",
  };
}
