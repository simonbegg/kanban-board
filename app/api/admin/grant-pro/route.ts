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
      insert into entitlements (user_id, plan, updated_at)
      values (${userId}::uuid, 'pro', now())
      on conflict (user_id) do update set plan = 'pro', updated_at = now()`
  } catch (error) {
    console.error('grant-pro error:', error)
    return NextResponse.json({ error: 'Failed to grant Pro' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
