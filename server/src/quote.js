// Quotes are built on the server with integer math only (sats and lamports as BigInt).
// A quote is signed with HMAC so the POST step can trust what the GET step showed.
import { createHmac, timingSafeEqual } from 'node:crypto';

const LAMPORTS_PER_SOL = 1_000_000_000n;
const ceilDiv = (a, b) => (a + b - 1n) / b;

/**
 * @param {object} p
 * @param {bigint} p.listingSats   seller's price in sats
 * @param {bigint} p.satsPerSol    live rate: how many sats one SOL buys
 * @param {bigint} p.feeRate       Bitcoin fee rate, sats per vbyte
 * @param {bigint} p.vbytes        estimated size of the purchase transaction
 * @param {bigint} p.platformFeeBps
 * @param {boolean} [p.feeWaived]  holder discount
 */
export function priceQuote({ listingSats, satsPerSol, feeRate, vbytes, platformFeeBps, feeWaived = false }) {
  for (const [k, v] of Object.entries({ listingSats, satsPerSol, feeRate, vbytes, platformFeeBps }))
    if (typeof v !== 'bigint' || v < 0n) throw new TypeError(`${k} must be a non-negative bigint`);
  if (satsPerSol === 0n) throw new RangeError('satsPerSol must be > 0');
  const platformFeeSats = feeWaived ? 0n : ceilDiv(listingSats * platformFeeBps, 10_000n);
  const networkFeeSats = feeRate * vbytes;
  const totalSats = listingSats + platformFeeSats + networkFeeSats;
  const toLamports = (s) => ceilDiv(s * LAMPORTS_PER_SOL, satsPerSol);
  return {
    listingSats, platformFeeSats, networkFeeSats, totalSats,
    listingLamports: toLamports(listingSats),
    totalLamports: toLamports(totalSats),
  };
}

const b64u = (b) => Buffer.from(b).toString('base64url');

export function signQuote(payload, secret) {
  const body = b64u(JSON.stringify(payload, (_, v) => (typeof v === 'bigint' ? v.toString() : v)));
  const sig = b64u(createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyQuote(token, secret, now = Date.now()) {
  const [body, sig] = String(token).split('.');
  if (!body || !sig) return { ok: false, reason: 'Malformed quote' };
  const want = createHmac('sha256', secret).update(body).digest();
  const got = Buffer.from(sig, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, reason: 'Quote signature does not match' };
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (now > payload.exp) return { ok: false, reason: 'Quote expired' };
  return { ok: true, payload };
}

export const formatSol = (lamports) => {
  const s = (Number(lamports) / 1e9).toFixed(4);
  return s.replace(/\.?0+$/, '');
};
