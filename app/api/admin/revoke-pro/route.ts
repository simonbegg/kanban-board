import { NextRequest, NextResponse } from 'next/server'
import { getAdminUser } from '@/lib/auth/server'
import { sql } from '@/lib/db-server'

export async function POST(request: NextRequest) {
  if (!(await getAdminUser())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { userId } = await request.json()
  if (!userId || typeof userId !== 'string') {
    return NextResponse.json({ error: 'userId is required' }, { status: 400 })
  }

  try {
    await sql`
      insert into entitlements (user_id, plan, paddle_subscription_id, updated_at)
      values (${userId}::uuid, 'free', null, now())
      on conflict (user_id) do update set plan = 'free', paddle_subscription_id = null, updated_at = now()`
  } catch (error) {
    console.error('revoke-pro error:', error)
    return NextResponse.json({ error: 'Failed to revoke Pro' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
