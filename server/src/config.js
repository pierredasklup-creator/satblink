// Runtime settings. Every value can be set through the environment.
const env = process.env;

export const config = {
  port: Number(env.PORT || 8787),
  baseUrl: env.BASE_URL || 'http://localhost:8787',
  // Solana wallet that receives payments. In production this becomes the escrow
  // program's order account (see README, "Escrow"), not a plain wallet.
  treasury: env.TREASURY || '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM',
  quoteSecret: env.QUOTE_SECRET || 'dev-only-secret-change-me',
  quoteTtlSec: Number(env.QUOTE_TTL_SEC || 180),
  platformFeeBps: BigInt(env.PLATFORM_FEE_BPS || 200), // 2%
  referralBps: BigInt(env.REFERRAL_BPS || 50),          // 0.5%, paid out of the platform fee
  deliveryVbytes: BigInt(env.DELIVERY_VBYTES || 320),   // size estimate of the purchase transaction
  // CAIP-2 id of Solana mainnet, sent in X-Blockchain-Ids
  chainId: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  actionVersion: '2.4',
};
