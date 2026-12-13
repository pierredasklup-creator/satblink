# Satblink: buy Bitcoin inscriptions and runes from a post, paying SOL

Satblink is a Solana Actions server. Each listing gets a link. When that link is posted
on X, wallet extensions (Phantom, Backpack, Solflare) unfurl it as a **Blink**: a card with a
"Buy with SOL" button. The buyer pastes their taproot address and signs one SOL
transfer. Satblink then buys the item on a Bitcoin market and sends it to that address.

## Run it

    npm install
    npm test            # 14 tests, fully offline (blockhash injected, fake RPC)
    RPC_URL=https://... TREASURY=<escrow pubkey> QUOTE_SECRET=<random> BASE_URL=https://satblink.xyz npm start

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/actions.json` | Tells Blink clients which paths are actions |
| GET | `/api/actions/buy/inscription/:id` | Card: title, price in SOL, taproot address field |
| GET | `/api/actions/buy/rune/:name` | Card with a fixed-amount button and a custom amount |
| POST | same, `?btc=bc1p…&amount=&ref=` with `{account}` | Unsigned tx: buyer → escrow, reference key + memo |
| POST | `/api/actions/paid?order=` | Chained "completed" card shown after signing |
| GET | `/api/orders/:id` | Order state for the tracker page |

Share link: `https://dial.to/?action=solana-action:https://satblink.xyz/api/actions/buy/rune/DEMO%E2%80%A2RUNE%E2%80%A2COIN?ref=<your wallet>`

## How money moves

1. **Quote**: listing sats + 2% fee + Bitcoin network fee (vbytes × sat/vB), converted to
   lamports with integer math, rounded up. Valid 180 s, HMAC-signed.
2. **Pay**: the wallet signs a single SystemProgram transfer to escrow. It carries a unique
   read-only *reference* key and a memo `satblink:<order>`, so the worker finds it with
   `getSignaturesForAddress(reference)`.
3. **Settle** (`src/worker.js`): checks payer, amount, memo and time. Wrong or late payment →
   refund. Good payment → market buy → deliver to taproot → `bought` → `delivered` after 1 conf.
   If the buy fails, refund in full.
4. **Referrals**: `?ref=<wallet>` earns 0.5% of the order, paid from the platform fee in
   weekly batches (batched because a tiny transfer to a fresh wallet fails Solana's rent minimum).

## What is mocked and what you need for launch

- `MockMarket` serves fixed listings. Real buying needs a market API key and a PSBT buy
  flow signed by a Bitcoin hot wallet (Satflow, Magic Eden, UniSat marketplace or Ordinals Wallet).
- Prices: a SOL/BTC feed (Pyth) and a fee feed (mempool.space).
- Escrow: in this version payments go to a wallet. For launch, move it to an Anchor escrow
  program (open_order / settle / refund with a timeout the buyer can call), like OrdiLink.
- Blinks only unfurl on X after the domain is registered in the Dialect Actions Registry.
- Custody and legal: you hold buyer SOL and Bitcoin assets for minutes. Get advice on
  money-transmission / CASP (MiCA) rules for your jurisdictions, run sanctions screening on
  both addresses, publish reserve addresses, and cap order sizes at launch.
