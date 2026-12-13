// Market adapters. A market answers two questions:
//   getListing(kind, id) -> what is for sale and at what price (in sats)
//   buy(listing, { deliverTo }) -> purchase it and send it on to the buyer's taproot address
// MockMarket serves fixed listings so the server and tests run with no network.
// Real adapters (Satflow, Magic Eden, UniSat marketplace) need partner API keys; their
// shape is below so they can be dropped in without changing the server.

const FIXTURES = {
  inscription: {
    'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90i0': {
      kind: 'inscription', id: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90i0',
      title: 'Inscription #71,204,118', collection: 'Demo Collection', priceSats: 240_000n,
      contentType: 'image/png', postage: 546n,
    },
  },
  rune: {
    'DEMO•RUNE•COIN': {
      kind: 'rune', id: 'DEMO•RUNE•COIN', title: 'DEMO•RUNE•COIN', symbol: 'ᛞ',
      // price per whole unit in sats, multiplied by the amount the buyer asks for
      unitPriceSats: 12n, minAmount: 1000n, maxAmount: 2_000_000n, divisibility: 0,
    },
  },
};

export class MockMarket {
  constructor({ satsPerSol = 2_100_000n, feeRate = 6n } = {}) {
    this.satsPerSol = satsPerSol; // 1 SOL ≈ 0.021 BTC in the demo
    this.feeRate = feeRate;
    this.bought = [];
  }
  async getListing(kind, id) { return FIXTURES[kind]?.[id] ?? null; }
  async rates() { return { satsPerSol: this.satsPerSol, feeRate: this.feeRate }; }
  async buy(listing, { deliverTo, orderId }) {
    const txid = Buffer.from(`${orderId}:${listing.id}:${deliverTo}`).toString('hex').slice(0, 64).padEnd(64, '0');
    this.bought.push({ orderId, id: listing.id, deliverTo, txid });
    return { txid };
  }
}

/** Shape for a real adapter. Each method maps onto the market's REST API. */
export class HttpMarket {
  constructor({ name, apiKey }) {
    if (!apiKey) throw new Error(`${name}: API key required`);
    this.name = name; this.apiKey = apiKey;
  }
  async getListing() { throw new Error(`${this.name}: wire to the listings endpoint`); }
  async rates() { throw new Error(`${this.name}: wire to price + mempool fee feeds`); }
  async buy() { throw new Error(`${this.name}: wire to the PSBT buy flow, signed by the hot wallet`); }
}
