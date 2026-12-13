// Solana Actions endpoints (the API behind a Blink).
//   GET  /actions.json                          domain rules: which paths are actions
//   GET  /api/actions/buy/:kind/:id             card metadata + live quote
//   POST /api/actions/buy/:kind/:id?btc=&amount=&ref=   {account} -> unsigned tx
//   POST /api/actions/paid?order=               callback after signing -> "completed" card
//   GET  /api/orders/:id                        order status for the tracker page
import { PublicKey } from '@solana/web3.js';
import { parseBtcAddress } from './btc.js';
import { priceQuote, signQuote, formatSol } from './quote.js';
import { buildPaymentTx } from './tx.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'Access-Control-Expose-Headers': 'X-Action-Version, X-Blockchain-Ids, Content-Type',
};

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

const isPubkey = (s) => { try { new PublicKey(s); return true; } catch { return false; } };

export function createApp({ config, market, orders, getBlockhash, now = () => Date.now() }) {
  const headers = { 'Content-Type': 'application/json', ...CORS, 'X-Action-Version': config.actionVersion, 'X-Blockchain-Ids': config.chainId };

  async function quoteFor(kind, id, amount) {
    const listing = await market.getListing(kind, id);
    if (!listing) throw new HttpError(404, 'Listing not found or already sold');
    let listingSats = listing.priceSats;
    if (kind === 'rune') {
      if (amount == null) amount = listing.minAmount;
      if (!/^\d+$/.test(String(amount))) throw new HttpError(400, 'Amount must be a whole number');
      amount = BigInt(amount);
      if (amount < listing.minAmount || amount > listing.maxAmount) throw new HttpError(400, `Amount must be between ${listing.minAmount} and ${listing.maxAmount}`);
      listingSats = listing.unitPriceSats * amount;
    }
    const { satsPerSol, feeRate } = await market.rates();
    const q = priceQuote({ listingSats, satsPerSol, feeRate, vbytes: config.deliveryVbytes, platformFeeBps: config.platformFeeBps });
    return { listing, amount, q, satsPerSol, feeRate };
  }

  function actionPath(kind, id) { return `/api/actions/buy/${kind}/${encodeURIComponent(id)}`; }

  async function getAction(kind, id, url) {
    const { listing, q } = await quoteFor(kind, id);
    const ref = url.searchParams.get('ref');
    const refQs = ref ? `&ref=${encodeURIComponent(ref)}` : '';
    const btcParam = { name: 'btc', label: 'Your Bitcoin taproot address (bc1p…)', required: true, pattern: '^(bc1|BC1)[a-zA-Z0-9]{38,87}$', patternDescription: 'A bc1p taproot address from Xverse, UniSat, Magic Eden or Leather' };
    const base = `${config.baseUrl}${actionPath(kind, id)}`;
    const actions = kind === 'rune'
      ? [
          { type: 'transaction', label: `Buy ${listing.minAmount}`, href: `${base}?amount=${listing.minAmount}&btc={btc}${refQs}`, parameters: [btcParam] },
          { type: 'transaction', label: 'Buy amount', href: `${base}?amount={amount}&btc={btc}${refQs}`, parameters: [
            { name: 'amount', type: 'number', label: `Amount (${listing.minAmount}–${listing.maxAmount})`, required: true, min: Number(listing.minAmount), max: Number(listing.maxAmount) }, btcParam] },
        ]
      : [{ type: 'transaction', label: `Buy for ~${formatSol(q.totalLamports)} SOL`, href: `${base}?btc={btc}${refQs}`, parameters: [btcParam] }];
    const priceLine = kind === 'rune'
      ? `${listing.unitPriceSats} sats per ${listing.symbol}, from ${listing.minAmount} units.`
      : `${q.listingSats.toLocaleString('en-US')} sats (~${formatSol(q.listingLamports)} SOL) plus 2% fee and Bitcoin network fee.`;
    return {
      type: 'action',
      icon: `${config.baseUrl}/icon/${kind}/${encodeURIComponent(id)}.svg`,
      title: listing.title,
      description: `${priceLine} Pay in SOL, receive it on Bitcoin. Quote holds for ${config.quoteTtlSec}s; if we can't buy it, you get your SOL back.`,
      label: 'Buy with SOL',
      links: { actions },
    };
  }

  async function postAction(kind, id, url, body) {
    const account = body?.account;
    if (!account || !isPubkey(account)) throw new HttpError(400, 'Invalid "account": expected a Solana public key');
    const btc = parseBtcAddress(url.searchParams.get('btc'));
    if (!btc.ok) throw new HttpError(400, `Bitcoin address: ${btc.reason}`);
    if (btc.type !== 'taproot') throw new HttpError(400, 'Use a taproot address (bc1p…) so the inscription or runes land in an ordinals-aware wallet');
    const { listing, amount, q, satsPerSol } = await quoteFor(kind, id, url.searchParams.get('amount'));
    let referrer = url.searchParams.get('ref');
    if (referrer && (!isPubkey(referrer) || referrer === account)) referrer = null;
    const expiresAt = now() + config.quoteTtlSec * 1000;
    const order = orders.create({ kind, listingId: listing.id, amount: amount?.toString() ?? null, buyer: account, deliverTo: btc.address, referrer,
      totalLamports: q.totalLamports.toString(), totalSats: q.totalSats.toString(), expiresAt });
    order.quote = signQuote({ o: order.id, k: kind, i: listing.id, a: order.amount, l: q.totalLamports, r: satsPerSol, to: btc.address, exp: expiresAt }, config.quoteSecret);
    order.referralLamports = referrer ? ((q.totalLamports * config.referralBps) / 10_000n).toString() : '0';
    const { blockhash, lastValidBlockHeight } = await getBlockhash();
    const transaction = buildPaymentTx({ buyer: account, escrow: config.treasury, lamports: q.totalLamports, orderId: order.id, reference: order.reference, blockhash, lastValidBlockHeight });
    const what = kind === 'rune' ? `${amount} ${listing.title}` : listing.title;
    return {
      type: 'transaction',
      transaction,
      message: `Order ${order.id}: ${formatSol(q.totalLamports)} SOL for ${what}, delivered to ${btc.address.slice(0, 8)}…${btc.address.slice(-6)}. Quote valid ${config.quoteTtlSec}s.`,
      links: { next: { type: 'post', href: `${config.baseUrl}/api/actions/paid?order=${order.id}` } },
    };
  }

  function paidCallback(url) {
    const order = orders.get(url.searchParams.get('order'));
    if (!order) throw new HttpError(404, 'Unknown order');
    return {
      type: 'completed',
      icon: `${config.baseUrl}/icon/done.svg`,
      title: 'Payment sent: buying on Bitcoin',
      description: `Order ${order.id}. We confirm your SOL, buy the item and send it to your taproot address after 1 Bitcoin confirmation. Track it at ${config.baseUrl}/o/${order.id}`,
      label: 'Order placed',
    };
  }

  return async function handle(req, res) {
    const url = new URL(req.url, config.baseUrl);
    const send = (status, obj) => { res.writeHead(status, headers); res.end(JSON.stringify(obj, (_, v) => (typeof v === 'bigint' ? v.toString() : v))); };
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204, headers); return res.end(); }
      if (url.pathname.startsWith('/icon/') && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600', ...CORS });
        return res.end(iconSvg(decodeURIComponent(url.pathname.slice(6)).replace(/\.svg$/, '')));
      }
      if (url.pathname === '/actions.json' && req.method === 'GET')
        return send(200, { rules: [{ pathPattern: '/buy/**', apiPath: '/api/actions/buy/**' }, { pathPattern: '/api/actions/**', apiPath: '/api/actions/**' }] });
      const m = url.pathname.match(/^\/api\/actions\/buy\/(inscription|rune)\/([^/]+)$/);
      if (m) {
        const kind = m[1]; const id = decodeURIComponent(m[2]);
        if (req.method === 'GET') return send(200, await getAction(kind, id, url));
        if (req.method === 'POST') return send(200, await postAction(kind, id, url, await readJson(req)));
      }
      if (url.pathname === '/api/actions/paid' && req.method === 'POST') return send(200, paidCallback(url));
      const o = url.pathname.match(/^\/api\/orders\/([0-9a-f]{16})$/);
      if (o && req.method === 'GET') {
        const order = orders.get(o[1]);
        if (!order) throw new HttpError(404, 'Unknown order');
        const { id, state, kind, listingId, amount, totalLamports, deliverTo, history, btcTxid, refundSig } = order;
        return send(200, { id, state, kind, listingId, amount, totalLamports, deliverTo, history, btcTxid, refundSig });
      }
      throw new HttpError(404, 'Not found');
    } catch (e) {
      const status = e.status ?? 500;
      if (status === 500) console.error(e);
      send(status, { message: status === 500 ? 'Internal error' : e.message });
    }
  };
}

async function readJson(req, limit = 8192) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new HttpError(413, 'Body too large'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { throw new HttpError(400, 'Body must be JSON'); }
}

const esc = (t) => t.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
// Square card art for the Blink. Real listings would proxy the inscription's own image.
export function iconSvg(path) {
  const [kind, ...rest] = path.split('/');
  const name = rest.join('/') || 'Order placed';
  const label = kind === 'rune' ? name : kind === 'inscription' ? `Inscription ${name.slice(0, 6)}…${name.slice(-4)}` : 'Buying on Bitcoin';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
<defs><radialGradient id="g" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#3a2410"/><stop offset="1" stop-color="#0f0c09"/></radialGradient></defs>
<rect width="1080" height="1080" fill="url(#g)"/>
<g fill="none" stroke="#f7931a" stroke-width="10" opacity=".9"><rect x="340" y="250" width="400" height="400" rx="40"/><path d="M340 380h400M340 520h400M470 250v400M610 250v400" opacity=".35"/></g>
<circle cx="540" cy="450" r="92" fill="#f7931a"/><text x="540" y="486" font-family="Arial Black,Arial" font-size="110" text-anchor="middle" fill="#0f0c09">₿</text>
<text x="540" y="800" font-family="Arial,Helvetica" font-weight="700" font-size="60" text-anchor="middle" fill="#fff">${esc(label.slice(0, 26))}</text>
<text x="540" y="880" font-family="Arial,Helvetica" font-size="40" text-anchor="middle" fill="#7ad8c8">Pay SOL · get it on Bitcoin</text></svg>`;
}
