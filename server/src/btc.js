// Bitcoin address checks for delivery addresses.
// Accepts native segwit (bc1q, BIP-173) and taproot (bc1p, BIP-350).
// Taproot is recommended: inscriptions and runes are safest in ordinals-aware taproot wallets.
import { bech32, bech32m } from 'bech32';

export function parseBtcAddress(address, hrp = 'bc') {
  if (typeof address !== 'string') return { ok: false, reason: 'Missing address' };
  const a = address.trim();
  if (a !== a.toLowerCase() && a !== a.toUpperCase()) return { ok: false, reason: 'Mixed case address' };
  const lower = a.toLowerCase();
  if (!lower.startsWith(hrp + '1')) return { ok: false, reason: 'Use a native segwit or taproot address (bc1q or bc1p)' };
  let dec, enc;
  try { dec = bech32m.decode(lower); enc = 'bech32m'; } catch {
    try { dec = bech32.decode(lower); enc = 'bech32'; } catch { return { ok: false, reason: 'Checksum does not match' }; }
  }
  if (dec.prefix !== hrp) return { ok: false, reason: 'Wrong network' };
  const version = dec.words[0];
  if (version > 16) return { ok: false, reason: 'Bad witness version' };
  let program;
  try { program = Uint8Array.from((enc === 'bech32' ? bech32 : bech32m).fromWords(dec.words.slice(1))); } catch { return { ok: false, reason: 'Bad witness program' }; }
  if (version === 0 && enc !== 'bech32') return { ok: false, reason: 'Version 0 must use bech32' };
  if (version !== 0 && enc !== 'bech32m') return { ok: false, reason: 'Version 1+ must use bech32m' };
  if (version === 0 && program.length !== 20 && program.length !== 32) return { ok: false, reason: 'Bad v0 program length' };
  if (version === 1 && program.length !== 32) return { ok: false, reason: 'Taproot program must be 32 bytes' };
  if (version > 1) return { ok: false, reason: 'Unsupported witness version' };
  return { ok: true, address: lower, type: version === 1 ? 'taproot' : program.length === 20 ? 'p2wpkh' : 'p2wsh' };
}
