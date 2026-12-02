import { NextResponse } from 'next/server'
import { getAdminUser } from '@/lib/auth/server'
import { sql } from '@/lib/db-server'

export async function GET() {
  if (!(await getAdminUser())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    const rows = await sql<{
      id: string
      email: string
      joined: string
      plan: string | null
      paddle_subscription_id: string | null
      boards: number
      active_tasks: number
    }>`
      select p.id, p.email, p.created_at as joined,
             coalesce(e.plan, 'free') as plan, e.paddle_subscription_id,
             (select count(*)::int from boards b where b.user_id = p.id) as boards,
             (select count(*)::int from tasks t join boards b on b.id = t.board_id
               where b.user_id = p.id and not t.archived) as active_tasks
        from profiles p
        left join entitlements e on e.user_id = p.id
       order by p.created_at desc`
    return NextResponse.json({ users: rows })
  } catch (error) {
    console.error('admin users error:', error)
    return NextResponse.json({ error: 'Failed to fetch profiles' }, { status: 500 })
  }
}
