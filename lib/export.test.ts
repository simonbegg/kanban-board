import { describe, it, expect } from 'vitest'
import { csvCell } from './export'

describe('csvCell', () => {
  it('leaves plain values alone', () => {
    expect(csvCell('Buy milk')).toBe('Buy milk')
    expect(csvCell(false)).toBe('false')
  })

  it('renders null and undefined as empty', () => {
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
  })

  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a, b')).toBe('"a, b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('line 1\nline 2')).toBe('"line 1\nline 2"')
  })

  it('formats dates as ISO strings', () => {
    expect(csvCell(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z')
  })

  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+44 123')).toBe("'+44 123")
    expect(csvCell('-5')).toBe("'-5")
    expect(csvCell('@sum')).toBe("'@sum")
  })
})
