import http from 'node:http';
import { Connection } from '@solana/web3.js';
import { config } from './config.js';
import { createApp } from './app.js';
import { MockMarket } from './market.js';
import { OrderStore } from './orders.js';

const connection = new Connection(process.env.RPC_URL || 'https://api.mainnet-beta.solana.com', 'confirmed');
const app = createApp({ config, market: new MockMarket(), orders: new OrderStore(), getBlockhash: () => connection.getLatestBlockhash('finalized') });
http.createServer(app).listen(config.port, () => console.log(`Satblink actions on ${config.baseUrl}`));
