import { NextRequest, NextResponse } from 'next/server'
import { exchangeSlackCode, saveSlackCredentials } from '@/lib/slack'
import { getSessionUser } from '@/lib/auth/server'

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const code = searchParams.get('code')
  const state = searchParams.get('state') // user id set by /api/slack/auth
  const error = searchParams.get('error')

  if (error) {
    return NextResponse.redirect(new URL(`/board?slack_error=${encodeURIComponent(error)}`, request.url))
  }
  if (!code || !state) {
    return NextResponse.redirect(new URL('/board?slack_error=missing_params', request.url))
  }

  // The callback must land in the same signed-in session that started it.
  const user = await getSessionUser()
  if (!user || user.id !== state) {
    return NextResponse.redirect(new URL('/board?slack_error=session_mismatch', request.url))
  }

  try {
    const slackProfile = await exchangeSlackCode(code)
    // With chat:write scope, DMs go straight to the Slack user id.
    slackProfile.channel_id = slackProfile.user_id
    await saveSlackCredentials(user.id, slackProfile)
    return NextResponse.redirect(new URL('/board?slack_connected=true', request.url))
  } catch (err) {
    console.error('Slack OAuth error:', err)
    return NextResponse.redirect(
      new URL(`/board?slack_error=${encodeURIComponent((err as Error).message)}`, request.url)
    )
  }
}
