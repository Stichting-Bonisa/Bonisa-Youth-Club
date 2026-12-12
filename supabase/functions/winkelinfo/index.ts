// winkelinfo: public, read-only status of a webshop order for the thank-you
// page. No personal data: only status, number, delivery and total.
//
//   GET ?bestelling=<order id>
//
// For an order that is still open it asks Mollie for the latest status first,
// so the thank-you page is right even if the webhook is late.
import { corsHeaders, json, log, rpc, tabel } from "../_shared/algemeen.ts";
import { verwerkWinkelBetaling } from "../_shared/winkel.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
  if (req.method !== "GET") return json(req, { fout: "methode" }, 405);

  const id = new URL(req.url).searchParams.get("bestelling") ?? "";
  if (!UUID.test(id)) return json(req, { fout: "ongeldige_vraag" }, 400);

  try {
    const status = await rpc<{ status: string } | null>("winkel_status", { p_bestelling_id: id });
    if (!status) return json(req, { fout: "onbekende_bestelling" }, 404);
    if (status.status === "open") {
      const rij = (await tabel(`winkelbestellingen?id=eq.${id}&select=mollie_payment_id`) as { mollie_payment_id: string | null }[])[0];
      if (rij?.mollie_payment_id) {
        try {
          await verwerkWinkelBetaling(rij.mollie_payment_id);
        } catch (e) {
          log("winkel_status_controle_fout", { bestelling_id: id, fout: String(e) });
        }
      }
    }
    return json(req, await rpc("winkel_status", { p_bestelling_id: id }));
  } catch (e) {
    log("winkelinfo_fout", { fout: String(e) });
    return json(req, { fout: "fout" }, 500);
  }
});
