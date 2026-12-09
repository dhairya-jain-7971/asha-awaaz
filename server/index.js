import { connect } from './db.js';
import { createApp } from './app.js';

const { MONGODB_URI = 'mongodb://127.0.0.1:27017', MONGODB_DB = 'asha_awaaz', SESSION_SECRET, PORT = 4000 } = process.env;
if (!SESSION_SECRET) { console.error('Set SESSION_SECRET (at least 16 characters) in your environment or .env file.'); process.exit(1); }

const { db } = await connect(MONGODB_URI, MONGODB_DB);
createApp({ db, secret: SESSION_SECRET }).listen(PORT, () => console.log(`Asha-Awaaz API on http://localhost:${PORT}  (ANM dashboard: /anm/)`));
