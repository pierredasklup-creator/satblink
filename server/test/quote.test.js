import test from 'node:test';
import assert from 'node:assert/strict';
import { priceQuote, signQuote, verifyQuote } from '../src/quote.js';

test('quote math is exact integer math, rounded up in our favour by at most 1 lamport', () => {
  const q = priceQuote({ listingSats: 240_000n, satsPerSol: 2_100_000n, feeRate: 6n, vbytes: 320n, platformFeeBps: 200n });
  assert.equal(q.platformFeeSats, 4_800n);
  assert.equal(q.networkFeeSats, 1_920n);
  assert.equal(q.totalSats, 246_720n);
  // 246720 / 2100000 SOL = 0.117485714... SOL -> 117485715 lamports (ceil)
  assert.equal(q.totalLamports, 117_485_715n);
});

test('fee waiver and validation', () => {
  const q = priceQuote({ listingSats: 10_000n, satsPerSol: 2_000_000n, feeRate: 0n, vbytes: 0n, platformFeeBps: 200n, feeWaived: true });
  assert.equal(q.platformFeeSats, 0n);
  assert.throws(() => priceQuote({ listingSats: 1, satsPerSol: 1n, feeRate: 0n, vbytes: 0n, platformFeeBps: 0n }), TypeError);
  assert.throws(() => priceQuote({ listingSats: 1n, satsPerSol: 0n, feeRate: 0n, vbytes: 0n, platformFeeBps: 0n }), RangeError);
});

test('signed quotes: valid, tampered, expired', () => {
  const tok = signQuote({ o: 'abc', l: 5n, exp: 1000 }, 's3cret');
  assert.equal(verifyQuote(tok, 's3cret', 999).ok, true);
  assert.equal(verifyQuote(tok, 's3cret', 999).payload.l, '5');
  assert.equal(verifyQuote(tok, 'other', 999).ok, false);
  assert.equal(verifyQuote(tok, 's3cret', 1001).reason, 'Quote expired');
  const [body, sig] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ o: 'abc', l: '1', exp: 1000 })).toString('base64url');
  assert.equal(verifyQuote(`${forged}.${sig}`, 's3cret', 999).ok, false);
});
