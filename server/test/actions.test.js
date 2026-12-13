import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Keypair, Transaction, SystemProgram, SystemInstruction } from '@solana/web3.js';
import { createApp } from '../src/app.js';
import { MockMarket } from '../src/market.js';
import { OrderStore } from '../src/orders.js';
import { MEMO_PROGRAM_ID } from '../src/tx.js';
import { checkPayment, settle } from '../src/worker.js';

const INS = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90i0';
const TAPROOT = 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0';
const treasury = Keypair.generate().publicKey.toBase58();
const config = { baseUrl: 'http://x.test', treasury, quoteSecret: 't', quoteTtlSec: 180, platformFeeBps: 200n, referralBps: 50n,
  deliveryVbytes: 320n, chainId: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', actionVersion: '2.4' };
// offline: a fixed blockhash instead of an RPC call
const getBlockhash = async () => ({ blockhash: Keypair.generate().publicKey.toBase58(), lastValidBlockHeight: 1000 });

async function withServer(fn) {
  const market = new MockMarket(); const orders = new OrderStore();
  const srv = http.createServer(createApp({ config, market, orders, getBlockhash }));
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try { await fn({ base, market, orders }); } finally { srv.close(); }
}
const post = (u, body) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('actions.json and CORS preflight', () => withServer(async ({ base }) => {
  const r = await fetch(`${base}/actions.json`);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.equal(r.headers.get('x-blockchain-ids'), config.chainId);
  assert.ok((await r.json()).rules.length >= 1);
  const o = await fetch(`${base}/api/actions/buy/inscription/${INS}`, { method: 'OPTIONS' });
  assert.equal(o.status, 204);
  assert.match(o.headers.get('access-control-allow-headers'), /X-Accept-Action-Version/);
}));

test('GET returns a valid action card for an inscription', () => withServer(async ({ base }) => {
  const r = await fetch(`${base}/api/actions/buy/inscription/${INS}?ref=abc`);
  const a = await r.json();
  assert.equal(a.type, 'action');
  assert.equal(a.label, 'Buy with SOL');
  assert.ok(a.icon.startsWith('http'));
  const act = a.links.actions[0];
  assert.equal(act.type, 'transaction');
  assert.match(act.href, /btc=\{btc\}/);
  assert.match(act.href, /ref=abc/);
  assert.equal(act.parameters[0].name, 'btc');
  assert.match(act.label, /0\.1175 SOL/);
}));

test('GET for a rune offers fixed and custom amounts', () => withServer(async ({ base }) => {
  const a = await (await fetch(`${base}/api/actions/buy/rune/${encodeURIComponent('DEMO•RUNE•COIN')}`)).json();
  assert.equal(a.links.actions.length, 2);
  assert.deepEqual(a.links.actions[1].parameters.map((p) => p.name), ['amount', 'btc']);
}));

test('POST returns an unsigned tx: buyer pays escrow the quoted lamports, tagged with reference + memo', () => withServer(async ({ base, orders }) => {
  const buyer = Keypair.generate();
  const r = await post(`${base}/api/actions/buy/inscription/${INS}?btc=${TAPROOT}`, { account: buyer.publicKey.toBase58() });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.type, 'transaction');
  const tx = Transaction.from(Buffer.from(body.transaction, 'base64'));
  assert.equal(tx.feePayer.toBase58(), buyer.publicKey.toBase58());
  assert.equal(tx.signatures.every((s) => s.signature === null), true, 'server must not sign');
  const [t, memo] = tx.instructions;
  assert.ok(t.programId.equals(SystemProgram.programId));
  const d = SystemInstruction.decodeTransfer(t);
  assert.equal(d.toPubkey.toBase58(), treasury);
  assert.equal(d.lamports, 117_485_715n);
  const order = [...orders.byId.values()][0];
  assert.equal(t.keys[2].pubkey.toBase58(), order.reference);
  assert.equal(t.keys[2].isWritable, false);
  assert.ok(memo.programId.equals(MEMO_PROGRAM_ID));
  assert.equal(memo.data.toString(), `satblink:${order.id}`);
  assert.equal(order.deliverTo, TAPROOT);
  assert.match(body.links.next.href, new RegExp(`order=${order.id}`));
  // buyer can sign it as-is
  tx.sign(buyer); assert.ok(tx.verifySignatures());
  // the callback returns a completed card
  const done = await (await post(body.links.next.href.replace(config.baseUrl, base), { account: buyer.publicKey.toBase58(), signature: 'x' })).json();
  assert.equal(done.type, 'completed');
}));

test('POST rune order prices by amount and records referral', () => withServer(async ({ base, orders }) => {
  const buyer = Keypair.generate().publicKey.toBase58(); const ref = Keypair.generate().publicKey.toBase58();
  const r = await post(`${base}/api/actions/buy/rune/${encodeURIComponent('DEMO•RUNE•COIN')}?amount=5000&btc=${TAPROOT}&ref=${ref}`, { account: buyer });
  assert.equal(r.status, 200);
  const o = [...orders.byId.values()][0];
  assert.equal(o.amount, '5000');
  assert.equal(o.referrer, ref);
  assert.ok(BigInt(o.referralLamports) > 0n);
  // self-referral is ignored
  await post(`${base}/api/actions/buy/rune/${encodeURIComponent('DEMO•RUNE•COIN')}?amount=5000&btc=${TAPROOT}&ref=${buyer}`, { account: buyer });
  assert.equal([...orders.byId.values()][1].referrer, null);
}));

test('POST rejects bad input with a message', () => withServer(async ({ base }) => {
  const account = Keypair.generate().publicKey.toBase58();
  const cases = [
    [`/api/actions/buy/inscription/${INS}?btc=bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4`, { account }, 400, /taproot/],
    [`/api/actions/buy/inscription/${INS}?btc=bc1nope`, { account }, 400, /Bitcoin address/],
    [`/api/actions/buy/inscription/${INS}?btc=${TAPROOT}`, { account: 'not-a-key' }, 400, /account/],
    [`/api/actions/buy/inscription/deadbeefi0?btc=${TAPROOT}`, { account }, 404, /not found/],
    [`/api/actions/buy/rune/${encodeURIComponent('DEMO•RUNE•COIN')}?amount=5&btc=${TAPROOT}`, { account }, 400, /between/],
    [`/api/actions/buy/rune/${encodeURIComponent('DEMO•RUNE•COIN')}?amount=1e9&btc=${TAPROOT}`, { account }, 400, /whole number/],
  ];
  for (const [p, b, status, msg] of cases) {
    const r = await post(base + p, b);
    assert.equal(r.status, status, p);
    assert.match((await r.json()).message, msg);
  }
}));

// --- settlement worker, with a fake RPC connection ---
function fakeTx({ source, lamports, memo, blockTime, err = null }) {
  return { meta: { err }, blockTime, transaction: { message: { instructions: [
    { program: 'system', parsed: { type: 'transfer', info: { source, lamports: Number(lamports) } } },
    { programId: MEMO_PROGRAM_ID, parsed: memo },
  ] } } };
}

test('worker: pays -> buys on Bitcoin; underpaid or late -> refund', async () => {
  const orders = new OrderStore(); const market = new MockMarket(); const refunds = [];
  const mk = (buyer) => orders.create({ kind: 'inscription', listingId: INS, buyer, deliverTo: TAPROOT, totalLamports: '1000', expiresAt: 5_000_000 });
  const good = mk('A'), under = mk('B'), late = mk('C'), none = mk('D');
  const txs = {
    [good.reference]: fakeTx({ source: 'A', lamports: 1000, memo: `satblink:${good.id}`, blockTime: 4000 }),
    [under.reference]: fakeTx({ source: 'B', lamports: 999, memo: `satblink:${under.id}`, blockTime: 4000 }),
    [late.reference]: fakeTx({ source: 'C', lamports: 1000, memo: `satblink:${late.id}`, blockTime: 6000 }),
  };
  const connection = {
    getSignaturesForAddress: async (ref) => (txs[ref] ? [{ signature: `sig-${ref}` }] : []),
    getParsedTransaction: async (sig) => txs[sig.slice(4)],
  };
  await settle({ connection, orders, market, refund: async (o, amt) => { refunds.push([o.id, amt]); return `refund-${o.id}`; }, now: () => 5_100_000 });
  assert.equal(orders.get(good.id).state, 'bought');
  assert.equal(market.bought[0].deliverTo, TAPROOT);
  assert.equal(orders.get(under.id).state, 'refunded');
  assert.equal(orders.get(under.id).reason, 'Underpaid');
  assert.equal(orders.get(late.id).state, 'refunded');
  assert.equal(orders.get(none.id).state, 'quoted');
  assert.equal(refunds.length, 2);
  assert.throws(() => orders.move(good.id, 'quoted'));
});

test('checkPayment rejects wrong payer and memo', () => {
  const order = { id: 'x', buyer: 'A', totalLamports: '10' };
  assert.equal(checkPayment(fakeTx({ source: 'Z', lamports: 10, memo: 'satblink:x' }), order).reason, 'Paid from another wallet');
  assert.equal(checkPayment(fakeTx({ source: 'A', lamports: 10, memo: 'satblink:y' }), order).reason, 'Memo mismatch');
  assert.equal(checkPayment(fakeTx({ source: 'A', lamports: 10, memo: 'satblink:x', err: {} }), order).ok, false);
  assert.equal(checkPayment(fakeTx({ source: 'A', lamports: 10, memo: 'satblink:x' }), order).ok, true);
});

test('icon route serves an SVG with the listing name escaped', () => withServer(async ({ base }) => {
  const r = await fetch(`${base}/icon/rune/${encodeURIComponent('<b>X</b>')}.svg`);
  assert.equal(r.headers.get('content-type'), 'image/svg+xml');
  const t = await r.text();
  assert.match(t, /&lt;b&gt;X/);
  assert.doesNotMatch(t, /<b>X/);
}));
