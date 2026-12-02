import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db-server'
import { sendSlackMessage, formatTaskNotification } from '@/lib/slack'

// Cron-style route (not scheduled in vercel.json). Protected by CRON_SECRET.
const CRON_SECRET = process.env.CRON_SECRET

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const profiles = await sql<{ id: string; slack_access_token: string; slack_channel_id: string | null }>`
      select id, slack_access_token, slack_channel_id from profiles where slack_access_token is not null`

    if (profiles.length === 0) {
      return NextResponse.json({ message: 'No users with Slack connected' })
    }

    let notificationsSent = 0
    const errors: string[] = []

    for (const profile of profiles) {
      try {
        // Active tasks older than 5 days with no old_card notification in the last 24h.
        const tasks = await sql<{
          id: string
          title: string
          description: string | null
          category: string
          board_title: string
          age_in_days: number
        }>`
          select t.id, t.title, t.description, t.category, b.title as board_title,
                 floor(extract(epoch from now() - t.created_at) / 86400)::int as age_in_days
            from tasks t join boards b on b.id = t.board_id
           where b.user_id = ${profile.id}::uuid
             and not t.archived
             and t.created_at < now() - interval '6 days'
             and not exists (
               select 1 from notifications_log n
                where n.user_id = b.user_id and n.task_id = t.id
                  and n.notification_type = 'old_card'
                  and n.sent_at >= now() - interval '24 hours')`

        for (const task of tasks) {
          const { text, blocks } = formatTaskNotification({
            title: task.title,
            description: task.description ?? undefined,
            category: task.category,
            ageInDays: task.age_in_days,
            boardTitle: task.board_title,
          })
          await sendSlackMessage(profile.slack_access_token, profile.slack_channel_id!, text, blocks)
          await sql`
            insert into notifications_log (user_id, task_id, notification_type, metadata)
            values (${profile.id}::uuid, ${task.id}::uuid, 'old_card', ${JSON.stringify({ age_in_days: task.age_in_days })}::jsonb)`
          notificationsSent++
        }
      } catch (userError) {
        console.error(`Error processing user ${profile.id}:`, userError)
        errors.push(`User ${profile.id}: ${(userError as Error).message}`)
      }
    }

    return NextResponse.json({
      success: true,
      notificationsSent,
      usersProcessed: profiles.length,
      errors: errors.length > 0 ? errors : undefined,
    })
  } catch (err) {
    console.error('Error checking old cards:', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
