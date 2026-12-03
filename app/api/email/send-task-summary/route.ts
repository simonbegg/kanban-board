import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db-server'
import { getTodoTasks, formatTaskSummaryEmail, sendEmail } from '@/lib/email'

// Called by Vercel cron (GET) or manually (POST). Protected by CRON_SECRET.
const CRON_SECRET = process.env.CRON_SECRET

const MIN_HOURS_BETWEEN = { daily: 24, weekly: 168 } as const
const SCHEDULE_SLACK_HOURS = 2

export async function GET(request: NextRequest) {
  return handleEmailSummary(request)
}

export async function POST(request: NextRequest) {
  return handleEmailSummary(request)
}

async function handleEmailSummary(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // Server connection bypasses RLS: every user with notifications enabled.
    const profiles = await sql<{
      id: string
      notification_email: string
      notification_frequency: string | null
      last_notification_sent: string | Date | null
    }>`
      select id, notification_email, notification_frequency, last_notification_sent
        from profiles
       where email_notifications_enabled and notification_email is not null`

    if (profiles.length === 0) {
      return NextResponse.json({ message: 'No users with email notifications enabled' })
    }

    let emailsSent = 0
    const errors: string[] = []
    // One timestamp per run, so every user's last_notification_sent lines up with the cron time.
    const now = new Date()

    for (const profile of profiles) {
      try {
        const lastSent = profile.last_notification_sent ? new Date(profile.last_notification_sent) : null
        const frequency = profile.notification_frequency === 'weekly' ? 'weekly' : 'daily'

        if (lastSent) {
          const hoursSinceLastSent = (now.getTime() - lastSent.getTime()) / (1000 * 60 * 60)
          // The cron runs once a day, so a run that starts a little earlier than yesterday's
          // must still count as "a day later". The slack stops daily users being skipped
          // every other day (and weekly users slipping to 8 days).
          if (hoursSinceLastSent < MIN_HOURS_BETWEEN[frequency] - SCHEDULE_SLACK_HOURS) continue
        }

        const tasks = await getTodoTasks(profile.id)
        if (tasks.length === 0) continue // Don't send empty emails

        const { subject, html, text } = formatTaskSummaryEmail(tasks, frequency)
        await sendEmail(profile.notification_email, subject, html, text)

        await sql`update profiles set last_notification_sent = ${now.toISOString()}::timestamptz where id = ${profile.id}::uuid`
        emailsSent++
      } catch (userError) {
        console.error(`Error processing email for user ${profile.id}:`, userError)
        errors.push(`User ${profile.id}: ${(userError as Error).message}`)
      }
    }

    return NextResponse.json({
      success: true,
      emailsSent,
      usersProcessed: profiles.length,
      errors: errors.length > 0 ? errors : undefined,
    })
  } catch (err) {
    console.error('Error sending task summary emails:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
