# Satblink

Buy Bitcoin inscriptions and runes straight from a post, paying in SOL.

A Satblink link posted on X shows up as a **Blink**: a card with a Buy button, drawn by
wallet extensions such as Phantom, Backpack and Solflare. The buyer pastes a Bitcoin taproot
address and signs one SOL payment. Satblink buys the item on a Bitcoin market and sends it
to that address, or refunds the SOL if it can't.

**Live site:** https://satblink.vercel.app

## What's in this repo

| Folder | What it is |
|---|---|
| `site/` | The website. Static HTML and JavaScript, no build step. Deployed to Vercel. |
| `server/` | The Solana Actions server behind the Blinks, with 14 offline tests. See [server/README.md](server/README.md). |
| `media/` | `satblink-film.mp4`, the 30-second explainer film (1280×720). |

## Run it

The site needs no build. Open `site/index.html` in a browser, or serve the folder:

    npx serve site

The server needs Node 20 or newer:

    cd server
    npm install
    npm test     # 14 tests, no network needed
    npm start    # serves the Actions API on http://localhost:8787

## Status

This is a working prototype, not a live product. The site is a demo: no wallet connects
and no funds move. The server builds real Solana transactions, but its Bitcoin market and
price feeds are stand-ins. Going live needs:

1. A Bitcoin marketplace API key (Magic Eden, UniSat or Satflow) and a Bitcoin wallet that pays for purchases.
2. Live SOL/BTC prices (for example Pyth) and Bitcoin fee rates (for example mempool.space).
3. An audited escrow program on Solana that lets buyers claim their own refund if an order stalls.
4. Approval of the domain in Dialect's Blinks registry, so the Buy button shows on X.
5. Legal advice on holding customer funds (money transmission in the US, MiCA in the EU), plus sanctions screening and order limits.

The full launch notes are in [server/README.md](server/README.md).
