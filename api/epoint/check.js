// Müştəri Epoint-dən qayıdanda ödənişin vəziyyətini yoxlayır.
// Callback gecikibsə, Epoint get-status ilə özü təsdiqləyib balansa yazır.
import { configured, getUser, readBody, sbSelectPayment, epointPost, creditIfPaid, sbMarkFailed } from "./_lib.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!configured()) return res.status(503).json({ error: "not_configured" });
  const user = await getUser(req);
  if (!user) return res.status(401).json({ error: "auth" });
  const { order_id } = readBody(req);
  const p = order_id ? await sbSelectPayment(String(order_id)) : null;
  if (!p || p.user_id !== user.id) return res.status(404).json({ error: "notfound" });

  if (p.status === "new") {
    try {
      const s = await epointPost("/get-status", { order_id: p.order_id });
      if (s && s.status === "success") {
        await creditIfPaid(p.order_id, { ...s, amount: s.amount != null ? s.amount : p.amount });
      } else if (s && ["failed", "error"].includes(s.status)) {
        await sbMarkFailed(p.order_id, s);
      }
    } catch (e) { /* sonra yenidən yoxlanacaq */ }
  }
  const q = await sbSelectPayment(p.order_id);
  return res.status(200).json({
    status: q ? q.status : p.status,
    amount: Number(p.amount),
    cashback: Number(p.cashback || 0),
  });
}
