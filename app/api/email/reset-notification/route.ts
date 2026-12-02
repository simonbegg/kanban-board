import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/server'
import { sql } from '@/lib/db-server'

export async function POST() {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  }

  try {
    await sql`update profiles set last_notification_sent = null where id = ${user.id}::uuid`
    return NextResponse.json({
      success: true,
      message: 'Notification timestamp reset. You can now test email sending again.'
    })
  } catch (err) {
    console.error('Error resetting notification:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
