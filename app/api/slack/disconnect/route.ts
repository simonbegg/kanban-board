import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/server'
import { disconnectSlack } from '@/lib/slack'

export async function POST() {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  }
  try {
    await disconnectSlack(user.id)
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('Error disconnecting Slack:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
