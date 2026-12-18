import { useEffect, useState } from 'react'
import { fileRepository } from '../data/repository'
import { StatusBadge } from '../components/ui/StatusBadge'
import { describeMoveError } from '../lib/moveErrors'
import type { OrganizationOperation } from '../types'

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

const ITEM_BADGES: Record<string, { tone: 'sage' | 'blush' | 'beige' | 'danger' | 'warn' | 'muted'; label: string }> = {
  completed: { tone: 'sage', label: 'moved' },
  undone: { tone: 'blush', label: 'undone' },
  failed: { tone: 'danger', label: 'failed' },
  pending: { tone: 'warn', label: 'pending' },
}

function itemBadge(status: string) {
  return ITEM_BADGES[status] ?? { tone: 'muted' as const, label: status }
}

export function History() {
  const [operations, setOperations] = useState<OrganizationOperation[]>([])
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [error, setError] = useState('')
  const [undoingId, setUndoingId] = useState<number | null>(null)

  const load = async () => {
    try {
      setOperations(await fileRepository.getOrganizationOperations())
    } catch (err) {
      setError(`Could not load operation history: ${String(err)}`)
    }
  }

  useEffect(() => { void load() }, [])

  const undo = async (id: number) => {
    setError('')
    setUndoingId(id)
    try {
      await fileRepository.undoOrganization(id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setUndoingId(null)
    }
  }

  return (
    <div className="space-y-4">
      {error && <div className="rounded-xl border border-danger/30 bg-danger-bg p-3 text-danger">{error}</div>}
      {operations.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-12 text-center text-muted shadow-card">No organization operations yet</div>
      ) : operations.map(operation => (
        <section key={operation.id} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <button
            type="button"
            aria-expanded={expanded.has(operation.id)}
            onClick={() => setExpanded(previous => {
              const next = new Set(previous)
              next.has(operation.id) ? next.delete(operation.id) : next.add(operation.id)
              return next
            })}
            className="flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-sage-light/30"
          >
            <div>
              <p className="font-semibold text-ink">Organization #{operation.id}</p>
              <p className="text-sm text-muted">{formatDate(operation.created_at)} • {operation.total_files} affected file(s)</p>
            </div>
            <StatusBadge tone={operation.status.includes('fail') ? 'danger' : operation.status.includes('complet') ? 'sage' : 'warn'}>
              {operation.status.replace('_', ' ')}
            </StatusBadge>
          </button>
          {expanded.has(operation.id) && (
            <div className="border-t border-line p-4">
              <div className="mb-3 flex items-center justify-between">
                {(() => {
                  const count = (status: string) => operation.file_operations.filter(item => item.status === status).length
                  const undone = count('undone')
                  const parts = undone > 0
                    ? [
                        `${undone} undone`,
                        count('completed') > 0 ? `${count('completed')} still moved` : '',
                        count('failed') > 0 ? `${count('failed')} failed` : '',
                        count('pending') > 0 ? `${count('pending')} pending` : '',
                      ].filter(Boolean)
                    : [`${operation.successful_files} successful`, `${operation.failed_files} failed`]
                  return <p className="text-sm text-muted">{parts.join(' • ')}</p>
                })()}
                {operation.file_operations.some(item => item.status === 'completed') && (
                  <button
                    type="button"
                    disabled={undoingId === operation.id}
                    onClick={() => undo(operation.id)}
                    className="rounded-lg bg-sage px-3 py-1.5 text-sm font-semibold text-ink transition-colors hover:bg-sage-deep hover:text-surface disabled:cursor-wait disabled:opacity-50"
                  >
                    {undoingId === operation.id ? 'Undoing...' : 'Undo'}
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {operation.file_operations.map(item => (
                  <div key={`${item.file_id}-${item.original_path}`} className="rounded-xl border border-line bg-page p-3 text-sm">
                    <p className="mb-1"><StatusBadge tone={itemBadge(item.status).tone}>{itemBadge(item.status).label}</StatusBadge></p>
                    <p className="break-all text-muted">From: {item.original_path}</p>
                    <p className="break-all text-ink">To: {item.destination_path}</p>
                    {item.error && (
                      <p className="mt-1 text-danger" title={item.error}>{describeMoveError(item.error)}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  )
}
