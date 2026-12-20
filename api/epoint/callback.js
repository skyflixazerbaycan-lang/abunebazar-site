// Epoint ödəniş nəticəsini bura göndərir (result_url). İmza yoxlanmadan heç nə edilmir.
import { verify, decode, creditIfPaid, sbMarkFailed, readBody, configured } from "./_lib.js";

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
    if (d.status === "success") {
      await creditIfPaid(orderId, d);
    } else if (["failed", "error", "server_error"].includes(d.status)) {
      await sbMarkFailed(orderId, d);
    }
  } catch (e) {
    // 500 qaytarırıq ki, Epoint yenidən göndərsin
    return res.status(500).send("retry");
  }
  return res.status(200).send("OK");
}
