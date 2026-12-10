import { connect } from './db.js';
import { createApp } from './app.js';
import { DEMO, seedUsers } from './seedUsers.js';

const { MONGODB_URI = 'mongodb://127.0.0.1:27017', MONGODB_DB = 'asha_awaaz', SESSION_SECRET, PORT = 4000 } = process.env;
if (!SESSION_SECRET) { console.error('Set SESSION_SECRET (at least 16 characters) in your environment or .env file.'); process.exit(1); }

const { db } = await connect(MONGODB_URI, MONGODB_DB);
if (process.env.SEED_DEMO_USERS === '1') await seedUsers(db); // creates/refreshes the demo ASHA + ANM (for hosts with no shell, e.g. Render)
const demoAccounts = process.env.SHOW_DEMO_LOGIN === '0' ? [] : [DEMO.asha, DEMO.anm]; // demo PINs are public: turn this off for real use
createApp({ db, secret: SESSION_SECRET, demoAccounts, gnaniKey: process.env.GNANI_API_KEY || '' }).listen(PORT, () => console.log(`Asha-Awaaz API on http://localhost:${PORT}  (ANM dashboard: /anm/)`));
