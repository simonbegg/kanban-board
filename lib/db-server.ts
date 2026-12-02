import { neon } from '@neondatabase/serverless'

// Server-side Postgres over HTTP, connected as the database owner: RLS does
// NOT apply. Every route using this must authorise the caller itself.
let _sql: ReturnType<typeof neon> | null = null

export function getSql() {
  if (!_sql) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL is not set')
    _sql = neon(url)
  }
  return _sql
}

/** Tagged-template query returning typed rows. */
export async function sql<T = Record<string, any>>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<T[]> {
  return (await getSql()(strings, ...values)) as T[]
}
