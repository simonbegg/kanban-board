import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  sql: vi.fn(),
  isRateLimited: vi.fn(() => false),
}))

vi.mock('@/lib/auth/server', () => ({ getSessionUser: mocks.getSessionUser }))
vi.mock('@/lib/db-server', () => ({ sql: mocks.sql }))
vi.mock('@/lib/rate-limit', () => ({ isRateLimited: mocks.isRateLimited }))

import { GET } from './route'

const USER = { id: '11111111-1111-1111-1111-111111111111', email: 'a@example.com', name: null, image: null, emailVerified: true }
const BOARD = '22222222-2222-2222-2222-222222222222'

const req = (query: string) => new NextRequest(`http://localhost/api/export?${query}`)
const queryText = (call: unknown[]) => (call[0] as TemplateStringsArray).join('?')

describe('GET /api/export', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.isRateLimited.mockReturnValue(false)
    mocks.getSessionUser.mockResolvedValue(USER)
  })

  it('returns 401 when signed out', async () => {
    mocks.getSessionUser.mockResolvedValue(null)
    const res = await GET(req('format=csv'))
    expect(res.status).toBe(401)
    expect(mocks.sql).not.toHaveBeenCalled()
  })

  it('returns 429 when rate limited', async () => {
    mocks.isRateLimited.mockReturnValue(true)
    const res = await GET(req('format=csv'))
    expect(res.status).toBe(429)
  })

  it('rejects an unknown format', async () => {
    const res = await GET(req('format=xml'))
    expect(res.status).toBe(400)
  })

  it('exports all tasks as CSV, scoped to the user', async () => {
    mocks.sql.mockResolvedValueOnce([
      { board: 'Home', lane: 'To Do', title: 'Say "hi"', description: 'a, b', category: 'Home', archived: false, created_at: new Date('2026-01-02T03:04:05Z'), archived_at: null },
    ])
    const res = await GET(req('format=csv'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('text/csv')
    expect(res.headers.get('Content-Disposition')).toMatch(/attachment; filename="threelanes-tasks-\d{4}-\d{2}-\d{2}\.csv"/)

    const body = await res.text()
    expect(body).toBe(
      'board,lane,title,description,category,archived,created_at,archived_at\r\n' +
      'Home,To Do,"Say ""hi""","a, b",Home,false,2026-01-02T03:04:05.000Z,\r\n',
    )
    const call = mocks.sql.mock.calls[0]
    expect(queryText(call)).toContain('where b.user_id = ?::uuid')
    expect(call.slice(1)).toEqual([USER.id])
  })

  it('exports one board when boardId is given', async () => {
    mocks.sql.mockResolvedValueOnce([])
    mocks.sql.mockResolvedValueOnce([{ '?column?': 1 }]) // board exists for this user
    const res = await GET(req(`format=csv&boardId=${BOARD}`))
    expect(res.status).toBe(200)
    expect(mocks.sql.mock.calls[0].slice(1)).toEqual([USER.id, BOARD])
  })

  it("returns 404 for a board that isn't the user's", async () => {
    mocks.sql.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    const res = await GET(req(`format=csv&boardId=${BOARD}`))
    expect(res.status).toBe(404)
  })

  it('rejects a malformed boardId without querying', async () => {
    const res = await GET(req('format=csv&boardId=not-a-uuid'))
    expect(res.status).toBe(400)
    expect(mocks.sql).not.toHaveBeenCalled()
  })

  it('exports the account as nested JSON without secrets', async () => {
    mocks.sql
      .mockResolvedValueOnce([{ email: USER.email, full_name: 'A' }]) // profiles
      .mockResolvedValueOnce([{ plan: 'pro' }]) // entitlements
      .mockResolvedValueOnce([{ id: BOARD, title: 'Home' }]) // boards
      .mockResolvedValueOnce([{ id: 'c1', board_id: BOARD, title: 'To Do', position: 0 }]) // columns
      .mockResolvedValueOnce([{ id: 't1', board_id: BOARD, column_id: 'c1', title: 'Task', position: 0 }]) // tasks
      .mockResolvedValueOnce([{ name: 'Home', color: '#3b82f6' }]) // categories

    const res = await GET(req('format=json'))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.account).toEqual({ id: USER.id, email: USER.email, full_name: 'A' })
    expect(data.plan).toEqual({ plan: 'pro' })
    expect(data.boards[0].columns[0].tasks).toEqual([{ id: 't1', title: 'Task', position: 0 }])
    expect(data.categories).toHaveLength(1)

    // Every query is scoped to the user, and the profile query never selects Slack tokens.
    for (const call of mocks.sql.mock.calls) expect(call.slice(1)).toEqual([USER.id])
    expect(queryText(mocks.sql.mock.calls[0])).not.toContain('slack')
  })

  it('returns 500 with a generic message when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.sql.mockRejectedValueOnce(new Error('connection refused'))
    const res = await GET(req('format=csv'))
    expect(res.status).toBe(500)
    expect((await res.json()).error).not.toContain('connection')
  })
})
