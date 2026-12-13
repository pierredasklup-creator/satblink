// Order book kept in memory for the demo. Swap for Postgres in production.
// Lifecycle: quoted -> paid -> bought -> delivered, or quoted/paid -> refunded.
import { Keypair } from '@solana/web3.js';
import { randomBytes } from 'node:crypto';

const NEXT = { quoted: ['paid', 'refunded', 'expired'], paid: ['bought', 'refunded'], bought: ['delivered'], delivered: [], refunded: [], expired: [] };

export class OrderStore {
  constructor() { this.byId = new Map(); this.byRef = new Map(); }
  create(fields) {
    const id = randomBytes(8).toString('hex');
    const reference = Keypair.generate().publicKey.toBase58();
    const order = { id, reference, state: 'quoted', createdAt: Date.now(), history: [['quoted', Date.now()]], ...fields };
    this.byId.set(id, order); this.byRef.set(reference, order);
    return order;
  }
  get(id) { return this.byId.get(id) ?? null; }
  byReference(ref) { return this.byRef.get(ref) ?? null; }
  move(id, state, extra = {}) {
    const o = this.get(id);
    if (!o) throw new Error('No such order');
    if (!NEXT[o.state].includes(state)) throw new Error(`Cannot move ${o.state} -> ${state}`);
    Object.assign(o, extra, { state });
    o.history.push([state, Date.now()]);
    return o;
  }
}
