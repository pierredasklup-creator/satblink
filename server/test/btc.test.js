import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBtcAddress } from '../src/btc.js';

test('BIP-350 valid mainnet vectors', () => {
  assert.deepEqual(parseBtcAddress('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0').type, 'taproot');
  assert.equal(parseBtcAddress('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4').type, 'p2wpkh');
  assert.equal(parseBtcAddress('bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3').type, 'p2wsh');
});

test('BIP-350 invalid vectors are rejected', () => {
  for (const a of [
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd', // v1 with bech32 checksum
    'BC1S0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQ54WELL', // v16, unsupported
    'bc1zw508d6qejxtdg4y5r3zarvaryvaxxpcs', // v2
    'tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq47zagq', // testnet
    'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5', // bad checksum
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vQzk5jj0', // mixed case
    '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2', // legacy
    '', null,
  ]) assert.equal(parseBtcAddress(a).ok, false, String(a));
});
