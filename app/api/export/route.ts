import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth/server'
import { sql } from '@/lib/db-server'
import { isRateLimited } from '@/lib/rate-limit'
import { toCsv, type TaskRow } from '@/lib/export'

// GET /api/export?format=csv[&boardId=<uuid>]  → tasks as CSV (all boards, or one)
// GET /api/export?format=json                  → whole account as JSON
//
// Server SQL runs as the owner role (no RLS), so every query below is scoped to
// the signed-in user's id.

const EXPORT_LIMIT = { maxRequests: 10, windowMs: 60_000 }
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function attachment(body: string, contentType: string, filename: string) {
  return new NextResponse(body, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  if (isRateLimited(`export:${user.id}`, EXPORT_LIMIT)) {
    return NextResponse.json({ error: 'Too many exports. Please wait a minute and try again.' }, { status: 429 })
  }

  const format = request.nextUrl.searchParams.get('format')
  const boardId = request.nextUrl.searchParams.get('boardId')
  const date = new Date().toISOString().slice(0, 10)

  try {
    if (format === 'csv') {
      if (boardId && !UUID_RE.test(boardId)) {
        return NextResponse.json({ error: 'Invalid board id' }, { status: 400 })
      }
      const rows = boardId
        ? await sql<TaskRow>`
            select b.title as board, c.title as lane, t.title, t.description, t.category,
                   t.archived, t.created_at, t.archived_at
              from tasks t
              join boards b on b.id = t.board_id
              join columns c on c.id = t.column_id
             where b.user_id = ${user.id}::uuid and b.id = ${boardId}::uuid
             order by c.position, t.archived, t.position`
        : await sql<TaskRow>`
            select b.title as board, c.title as lane, t.title, t.description, t.category,
                   t.archived, t.created_at, t.archived_at
              from tasks t
              join boards b on b.id = t.board_id
              join columns c on c.id = t.column_id
             where b.user_id = ${user.id}::uuid
             order by b.created_at, c.position, t.archived, t.position`

      if (boardId && rows.length === 0) {
        // Either an empty board or not theirs: only confirm the board exists for its owner.
        const owned = await sql`select 1 from boards where id = ${boardId}::uuid and user_id = ${user.id}::uuid`
        if (owned.length === 0) return NextResponse.json({ error: 'Board not found' }, { status: 404 })
      }

      return attachment(toCsv(rows), 'text/csv; charset=utf-8', `threelanes-tasks-${date}.csv`)
    }

    if (format === 'json') {
      const [profiles, entitlements, boards, columns, tasks, categories] = await Promise.all([
        sql`select email, full_name, created_at, email_notifications_enabled, notification_email, notification_frequency
              from profiles where id = ${user.id}::uuid`,
        sql`select plan, subscription_status, current_period_end, cancel_at_period_end
              from entitlements where user_id = ${user.id}::uuid`,
        sql`select id, title, description, created_at, updated_at
              from boards where user_id = ${user.id}::uuid order by created_at`,
        sql`select c.id, c.board_id, c.title, c.position
              from columns c join boards b on b.id = c.board_id
             where b.user_id = ${user.id}::uuid order by c.board_id, c.position`,
        sql`select t.id, t.board_id, t.column_id, t.title, t.description, t.category, t.position,
                   t.archived, t.archived_at, t.created_at, t.updated_at
              from tasks t join boards b on b.id = t.board_id
             where b.user_id = ${user.id}::uuid order by t.board_id, t.column_id, t.position`,
        sql`select name, color, created_at from categories where user_id = ${user.id}::uuid order by name`,
      ])

      const data = {
        exported_at: new Date().toISOString(),
        account: { id: user.id, ...(profiles[0] ?? { email: user.email }) },
        plan: entitlements[0] ?? { plan: 'free' },
        categories,
        boards: boards.map(b => ({
          ...b,
          columns: columns
            .filter(c => c.board_id === b.id)
            .map(c => ({
              id: c.id,
              title: c.title,
              position: c.position,
              tasks: tasks.filter(t => t.column_id === c.id).map(({ board_id: _b, column_id: _c, ...t }) => t),
            })),
        })),
      }

      return attachment(JSON.stringify(data, null, 2), 'application/json; charset=utf-8', `threelanes-account-${date}.json`)
    }

    return NextResponse.json({ error: "format must be 'csv' or 'json'" }, { status: 400 })
  } catch (err) {
    console.error('Export failed:', err)
    return NextResponse.json({ error: 'Export failed. Please try again.' }, { status: 500 })
  }
}
