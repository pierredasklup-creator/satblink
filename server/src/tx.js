// Builds the unsigned payment transaction the wallet signs.
// One transfer to the escrow, tagged two ways so the worker can find it:
//  - a reference key (Solana Pay pattern), unique per order, added read-only to the transfer
//  - a memo "satblink:<orderId>"
import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';

export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

export function buildPaymentTx({ buyer, escrow, lamports, orderId, reference, blockhash, lastValidBlockHeight }) {
  const payer = new PublicKey(buyer);
  const transfer = SystemProgram.transfer({ fromPubkey: payer, toPubkey: new PublicKey(escrow), lamports: BigInt(lamports) });
  transfer.keys.push({ pubkey: new PublicKey(reference), isSigner: false, isWritable: false });
  const memo = new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(`satblink:${orderId}`, 'utf8') });
  const tx = new Transaction({ feePayer: payer, blockhash, lastValidBlockHeight }).add(transfer, memo);
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');
}
