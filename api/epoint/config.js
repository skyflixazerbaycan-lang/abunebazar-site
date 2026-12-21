import { configured, getFees } from "./_lib.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const fees = await getFees();
  res.status(200).json({ enabled: configured(), fee_card: fees.card, fee_wallet: fees.wallet });
}
