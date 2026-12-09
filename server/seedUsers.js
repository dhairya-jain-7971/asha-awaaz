// Creates (or resets) the demo accounts. Run: npm run server:seed
import { connect } from './db.js';
import { hashPin, normPhone, validPin } from './auth.js';

export const DEMO = {
  anm: { _id: 'anm_sangeeta', role: 'anm', name: 'Sangeeta Mishra', phone: '+910000000108', pin: process.env.DEMO_ANM_PIN || '4321' },
  asha: { _id: 'asha_kamla', role: 'asha', name: 'Kamla', phone: '+910000000101', pin: process.env.DEMO_ASHA_PIN || '1234', village: 'Rampur', anmId: 'anm_sangeeta' },
};

export async function seedUsers(db, accounts = Object.values(DEMO)) {
  for (const { pin, ...u } of accounts) {
    if (!validPin(pin)) throw new Error(`PIN for ${u.name} must be 4-6 digits`);
    await db.collection('users').updateOne(
      { _id: u._id },
      { $set: { ...u, phone: normPhone(u.phone), pinHash: await hashPin(pin), failed: 0, lockedUntil: 0 } },
      { upsert: true },
    );
  }
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('seedUsers.js')) {
  const { MONGODB_URI = 'mongodb://127.0.0.1:27017', MONGODB_DB = 'asha_awaaz' } = process.env;
  const { client, db } = await connect(MONGODB_URI, MONGODB_DB);
  await seedUsers(db);
  console.log(`Demo accounts ready.\n  ASHA  ${DEMO.asha.phone}  PIN ${DEMO.asha.pin}\n  ANM   ${DEMO.anm.phone}  PIN ${DEMO.anm.pin}`);
  await client.close();
}
