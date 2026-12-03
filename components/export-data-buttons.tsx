'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Download, FileText, FileJson, Loader2, AlertTriangle } from 'lucide-react'

type ExportFormat = 'csv' | 'json'

interface ExportDataButtonsProps {
  /** When set, the CSV covers only this board; otherwise all boards. */
  boardId?: string
  boardTitle?: string
  variant?: 'dropdown' | 'buttons'
}

function filenameFrom(response: Response, fallback: string) {
  const match = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)
  return match?.[1] ?? fallback
}

export function ExportDataButtons({ boardId, boardTitle, variant = 'dropdown' }: ExportDataButtonsProps) {
  const [loading, setLoading] = useState<ExportFormat | null>(null)
  const [error, setError] = useState<string | null>(null)

  const csvLabel = boardId ? 'Export board as CSV' : 'Export tasks as CSV'
  const csvHint = boardId ? boardTitle || 'Current board' : 'All boards, one row per task'

  const handleExport = async (format: ExportFormat) => {
    setLoading(format)
    setError(null)
    try {
      const params = new URLSearchParams({ format })
      if (format === 'csv' && boardId) params.set('boardId', boardId)

      const response = await fetch(`/api/export?${params}`, { cache: 'no-store' })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || 'Export failed. Please try again.')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filenameFrom(response, `threelanes-export.${format}`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(null)
    }
  }

  const status = error && (
    <Alert variant="destructive" className="mt-4">
      <AlertTriangle className="h-4 w-4" />
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  )

  const icon = (format: ExportFormat) => {
    if (loading === format) return <Loader2 className="h-4 w-4 animate-spin" />
    return format === 'csv' ? <FileText className="h-4 w-4" /> : <FileJson className="h-4 w-4" />
  }

  if (variant === 'dropdown') {
    return (
      <div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={loading !== null} className="gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {loading ? 'Exporting...' : 'Export data'}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Export options</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => handleExport('csv')} disabled={loading !== null}>
              <FileText className="mr-2 h-4 w-4" />
              <div className="flex flex-col">
                <span>{csvLabel}</span>
                <span className="text-xs text-muted-foreground">{csvHint}</span>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleExport('json')} disabled={loading !== null}>
              <FileJson className="mr-2 h-4 w-4" />
              <div className="flex flex-col">
                <span>Export full account</span>
                <span className="text-xs text-muted-foreground">All boards, tasks and categories (JSON)</span>
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {status}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2">
        <Button variant="outline" onClick={() => handleExport('csv')} disabled={loading !== null} className="justify-start gap-2">
          {icon('csv')}
          {csvLabel}
        </Button>
        <Button variant="outline" onClick={() => handleExport('json')} disabled={loading !== null} className="justify-start gap-2">
          {icon('json')}
          Export full account (JSON)
        </Button>
      </div>
      {status}
    </div>
  )
}
