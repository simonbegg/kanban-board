import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/server'
import { sql } from '@/lib/db-server'

// Called by AuthProvider after sign-in. Creates the user's profile, or claims
// a profile migrated from Supabase when the Neon Auth email is verified
// (see neon/migrations/0002_account_bootstrap.sql).
export async function POST() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const [row] = await sql<{ status: string }>`select public.bootstrap_account(${user.id}::uuid) as status`
  return NextResponse.json({ status: row?.status ?? 'no_user' })
}
