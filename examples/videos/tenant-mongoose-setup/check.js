// check.js — try to break the isolation
import './db.js';
import { tenant } from './tenant.js';
import { User } from './models.js';

// 1. No tenant at all
try {
  await User.find();
} catch (err) {
  console.log('1.', err.message.slice(0, 54));
}

await tenant.runAsTenant('acme', async () => {
  // 2. Count only Acme's users
  console.log('2.', await User.countDocuments());

  // 3. Try to move Acme's users to another tenant
  try {
    await User.updateMany({}, { $set: { tenantId: 'globex-id' } });
  } catch (err) {
    console.log('3.', err.message.slice(0, 54));
  }
});
process.exit(0);
