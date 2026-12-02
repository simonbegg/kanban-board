// Applies neon/migrations/*.sql in order to DATABASE_URL_UNPOOLED (or DATABASE_URL).
// Usage: node scripts/neon-migrate.mjs [file ...]
import { Pool } from '@neondatabase/serverless';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL_UNPOOLED / DATABASE_URL not set');

const dir = 'neon/migrations';
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => join(dir, f));

const pool = new Pool({ connectionString: url });
const client = await pool.connect();
try {
  for (const file of files) {
    const sql = readFileSync(file, 'utf8');
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query('commit');
      console.log(`applied ${file}`);
    } catch (err) {
      await client.query('rollback');
      console.error(`FAILED ${file}: ${err.message}`);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  client.release();
  await pool.end();
}
