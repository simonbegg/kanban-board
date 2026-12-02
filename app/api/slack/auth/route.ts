import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/server'
import { getSlackAuthUrl } from '@/lib/slack'

export async function GET() {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  }
  return NextResponse.redirect(getSlackAuthUrl(user.id))
}
