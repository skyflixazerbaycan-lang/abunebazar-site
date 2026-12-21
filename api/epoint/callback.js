// Epoint ödəniş nəticəsini bura göndərir (result_url). İmza yoxlanmadan heç nə edilmir.
import { verify, decode, creditIfPaid, sbMarkFailed, sbRpc, SUPA_URL, sbHeaders, readBody, configured } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("method");
  if (!configured()) return res.status(503).send("not_configured");
  const { data, signature } = readBody(req);
  if (!verify(data, signature)) return res.status(400).send("bad signature");
  let d;
  try { d = decode(data); } catch { return res.status(400).send("bad data"); }
  const orderId = String(d.order_id || "");
  if (!orderId) return res.status(400).send("no order");
  try {
    const isRenew = orderId.startsWith("RNW");
    if (d.status === "success") {
      if (isRenew) {
        await sbRpc("epoint_renew_apply", { p_order_id: orderId, p_amount: Number(d.amount), p_transaction: String(d.transaction || ""), p_card_mask: String(d.card_mask || ""), p_raw: d });
      } else {
        await creditIfPaid(orderId, d);
      }
    } else if (["failed", "error", "server_error"].includes(d.status)) {
      if (isRenew) {
        await fetch(`${SUPA_URL}/rest/v1/renewal_payments?order_id=eq.${encodeURIComponent(orderId)}&status=eq.new`, { method: "PATCH", headers: sbHeaders({ Prefer: "return=minimal" }), body: JSON.stringify({ status: "failed", raw: d }) });
      } else {
        await sbMarkFailed(orderId, d);
      }
    }
  } catch (e) {
    // 500 qaytarırıq ki, Epoint yenidən göndərsin
    return res.status(500).send("retry");
  }
  return res.status(200).send("OK");
}
