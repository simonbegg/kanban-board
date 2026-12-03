// CSV helpers for /api/export.

export type TaskRow = {
  board: string
  lane: string
  title: string
  description: string | null
  category: string
  archived: boolean
  created_at: string | Date | null
  archived_at: string | Date | null
}

const CSV_COLUMNS: (keyof TaskRow)[] = ['board', 'lane', 'title', 'description', 'category', 'archived', 'created_at', 'archived_at']

/** One CSV cell: quoted when needed, and neutralised against spreadsheet formula injection. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  let s = value instanceof Date ? value.toISOString() : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: TaskRow[]): string {
  const lines = [CSV_COLUMNS.join(',')]
  for (const row of rows) lines.push(CSV_COLUMNS.map(c => csvCell(row[c])).join(','))
  return lines.join('\r\n') + '\r\n'
}
