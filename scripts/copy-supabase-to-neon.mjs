// One-off: copies ThreeLanes data from Supabase (service role, REST) into Neon,
// keeping ids. Idempotent (ON CONFLICT DO NOTHING). Prints counts only.
import { Pool } from '@neondatabase/serverless';
import { existsSync } from 'node:fs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DB_URL = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!SB_URL || !SB_KEY || !DB_URL) throw new Error('missing env (supabase url/service key or DATABASE_URL)');

const TABLES = ['profiles', 'boards', 'columns', 'tasks', 'categories', 'entitlements', 'notifications_log'];

async function fetchAll(table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${SB_URL}/rest/v1/${table}?select=*`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, Range: `${from}-${from + 999}` },
    });
    if (!res.ok) throw new Error(`supabase ${table}: ${res.status} ${await res.text()}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

const pool = new Pool({ connectionString: DB_URL });
const client = await pool.connect();
try {
  await client.query('begin');
  for (const table of TABLES) {
    const rows = await fetchAll(table);
    const { rows: cols } = await client.query(
      `select column_name from information_schema.columns where table_schema='public' and table_name=$1`, [table]);
    const neonCols = cols.map((c) => c.column_name);
    const srcCols = new Set(rows.flatMap((r) => Object.keys(r)));
    const use = neonCols.filter((c) => srcCols.has(c));
    const list = use.map((c) => `"${c}"`).join(', ');
    let inserted = 0;
    if (rows.length) {
      const r = await client.query(
        `insert into public.${table} (${list}) select ${list} from jsonb_populate_recordset(null::public.${table}, $1::jsonb) on conflict do nothing`,
        [JSON.stringify(rows)]);
      inserted = r.rowCount;
    }
    const skipped = [...srcCols].filter((c) => !neonCols.includes(c));
    console.log(`${table}: source ${rows.length}, inserted ${inserted}${skipped.length ? `, dropped cols [${skipped.join(', ')}]` : ''}`);
  }
  await client.query('commit');
} catch (err) {
  await client.query('rollback');
  console.error('ROLLED BACK:', err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
