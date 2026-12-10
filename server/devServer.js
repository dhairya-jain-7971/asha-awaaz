// One command for development without installing MongoDB: starts a local MongoDB (downloaded once by
// mongodb-memory-server), keeps its data in .data/mongo, creates the demo accounts and runs the API.
//   npm run dev:server        then, in another terminal:  npm run dev
import { mkdirSync } from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connect } from './db.js';
import { createApp } from './app.js';
import { seedUsers, DEMO } from './seedUsers.js';

mkdirSync('.data/mongo', { recursive: true });
const mongod = await MongoMemoryServer.create({ instance: { dbPath: '.data/mongo', storageEngine: 'wiredTiger' } });
const { db } = await connect(mongod.getUri(), 'asha_awaaz');
await seedUsers(db);
const port = Number(process.env.PORT || 4000);
const secret = process.env.SESSION_SECRET || 'dev-only-secret-change-me-please';
createApp({ db, secret, demoAccounts: [DEMO.asha, DEMO.anm], gnaniKey: process.env.GNANI_API_KEY || '' }).listen(port, () => {
  console.log(`API on http://localhost:${port}   ANM dashboard: http://localhost:${port}/anm/`);
  console.log(`  ASHA  ${DEMO.asha.phone}  PIN ${DEMO.asha.pin}\n  ANM   ${DEMO.anm.phone}  PIN ${DEMO.anm.pin}`);
});
const stop = async () => { await mongod.stop(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
