// Settlement worker. Runs on a loop next to the server:
//  1. find the payment for each quoted order by its reference key
//  2. check amount, payer and memo; late or wrong payments are refunded
//  3. buy on the Bitcoin market and send to the buyer's taproot address
//  4. mark delivered after 1 confirmation (or refund if the buy fails)
import { MEMO_PROGRAM_ID } from './tx.js';

export async function settle({ connection, orders, market, refund, now = () => Date.now() }) {
  const results = [];
  for (const order of orders.byId.values()) {
    if (order.state !== 'quoted') continue;
    const sigs = await connection.getSignaturesForAddress(order.reference, { limit: 5 });
    if (!sigs.length) {
      if (now() > order.expiresAt + 10 * 60_000) { orders.move(order.id, 'expired'); results.push([order.id, 'expired']); }
      continue;
    }
    const sig = sigs[sigs.length - 1].signature;
    const tx = await connection.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' });
    const check = checkPayment(tx, order);
    if (!check.ok) { const r = await refund(order, check.paid); orders.move(order.id, 'refunded', { paySig: sig, refundSig: r, reason: check.reason }); results.push([order.id, 'refunded', check.reason]); continue; }
    const paidAt = (tx.blockTime ?? 0) * 1000;
    if (paidAt > order.expiresAt) { const r = await refund(order, check.paid); orders.move(order.id, 'refunded', { paySig: sig, refundSig: r, reason: 'Paid after quote expired' }); results.push([order.id, 'refunded', 'late']); continue; }
    orders.move(order.id, 'paid', { paySig: sig });
    try {
      const listing = await market.getListing(order.kind, order.listingId);
      if (!listing) throw new Error('Listing gone');
      const { txid } = await market.buy(listing, { deliverTo: order.deliverTo, orderId: order.id, amount: order.amount });
      orders.move(order.id, 'bought', { btcTxid: txid });
      results.push([order.id, 'bought', txid]);
    } catch (e) {
      const r = await refund(order, BigInt(order.totalLamports));
      orders.move(order.id, 'refunded', { refundSig: r, reason: e.message });
      results.push([order.id, 'refunded', e.message]);
    }
  }
  return results;
}

export function checkPayment(tx, order) {
  if (!tx || tx.meta?.err) return { ok: false, paid: 0n, reason: 'Transaction failed' };
  const ixs = tx.transaction.message.instructions;
  const transfer = ixs.find((i) => i.program === 'system' && i.parsed?.type === 'transfer');
  const memo = ixs.find((i) => i.programId?.toString() === MEMO_PROGRAM_ID.toString());
  const paid = BigInt(transfer?.parsed?.info?.lamports ?? 0);
  if (!transfer) return { ok: false, paid, reason: 'No transfer found' };
  if (transfer.parsed.info.source !== order.buyer) return { ok: false, paid, reason: 'Paid from another wallet' };
  if (paid < BigInt(order.totalLamports)) return { ok: false, paid, reason: 'Underpaid' };
  if (memo && memo.parsed !== `satblink:${order.id}`) return { ok: false, paid, reason: 'Memo mismatch' };
  return { ok: true, paid };
}
