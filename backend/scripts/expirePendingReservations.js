/**
 * Manual / cron entry for pending stock reservation expiry.
 *
 *   node scripts/expirePendingReservations.js
 *
 * Uses MONGO_URI from backend/.env (same as the API). Prefer running against
 * non-production when testing. Does not print secrets.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import { expirePendingReservations, getReservationTimeoutMs } from '../jobs/expirePendingReservations.js';

dotenv.config();

async function main() {
  console.log(
    `[stock-expiry] timeout=${getReservationTimeoutMs() / 60000}m connecting…`
  );
  await connectDB();
  // connectDB does not throw on failure in this project — wait briefly for mongoose
  await new Promise((r) => setTimeout(r, 500));
  if (mongoose.connection.readyState !== 1) {
    console.error('[stock-expiry] MongoDB not connected — aborting.');
    process.exit(1);
  }
  const summary = await expirePendingReservations();
  console.log('[stock-expiry] done', summary);
  await mongoose.disconnect();
  process.exit(summary.errors ? 1 : 0);
}

main().catch((err) => {
  console.error('[stock-expiry]', err.message);
  process.exit(1);
});
