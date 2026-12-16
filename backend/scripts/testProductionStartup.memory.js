/**
 * Production startup credential guard (subprocess / env simulation).
 */
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const snippet = `
import { assertProductionAdminConfig, isStrongAdminPassword } from './utils/adminCredentials.js';
import { getAdminTokenSecret } from './utils/adminToken.js';

process.env.NODE_ENV = 'production';
delete process.env.ADMIN_TOKEN_SECRET;

let failed = false;
try {
  assertProductionAdminConfig();
  failed = true;
  console.error('FAIL expected assertProductionAdminConfig to throw without ADMIN_TOKEN_SECRET');
} catch (e) {
  console.log('PASS production rejects missing ADMIN_TOKEN_SECRET');
}

process.env.ADMIN_TOKEN_SECRET = 'short';
try {
  assertProductionAdminConfig();
  failed = true;
  console.error('FAIL expected reject short ADMIN_TOKEN_SECRET');
} catch (e) {
  console.log('PASS production rejects short ADMIN_TOKEN_SECRET');
}

process.env.ADMIN_TOKEN_SECRET = 'this-is-a-long-enough-production-secret!!';
assertProductionAdminConfig();
const secret = getAdminTokenSecret();
if (!secret || secret.length < 32) {
  failed = true;
  console.error('FAIL getAdminTokenSecret in production');
} else {
  console.log('PASS getAdminTokenSecret works when set');
}

if (isStrongAdminPassword('Aura@123')) {
  failed = true;
  console.error('FAIL Aura@123 must not be strong');
} else {
  console.log('PASS Aura@123 is not strong');
}

process.exit(failed ? 1 : 0);
`;

const result = spawnSync(process.execPath, ['--input-type=module', '-e', snippet], {
  cwd: path.join(__dirname, '..'),
  encoding: 'utf8',
  env: { ...process.env, NODE_ENV: 'production' },
});

process.stdout.write(result.stdout || '');
process.stderr.write(result.stderr || '');
process.exit(result.status === 0 ? 0 : 1);
