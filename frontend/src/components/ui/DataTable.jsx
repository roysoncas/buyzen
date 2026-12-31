import { Card } from './Card'
import { EmptyState, ErrorState, Skeleton } from './FeedbackStates'

export function DataTable({
  columns,
  rows,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription = 'Records will appear here once created in the database.',
  emptyAction,
  keyField = 'id',
}) {
  if (error) {
    return <ErrorState title="Could not load records" description={error} onRetry={onRetry} />
  }

  if (loading) {
    return (
      <Card className="p-5">
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </Card>
    )
  }

  if (!rows || rows.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }

  return (
    <Card spotlight={false} className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse text-left text-sm">
          <thead>
            <tr className="font-mono-tech border-b border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] text-[10px] font-semibold tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-5 py-3.5 ${col.align === 'right' ? 'text-right' : ''}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="buyzen-stagger divide-y divide-[var(--color-border)]">
            {rows.map((row, idx) => (
              <tr
                key={row[keyField] ?? idx}
                className="transition-colors duration-150 hover:bg-[var(--color-brand-soft)]"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`tabular-nums px-5 py-3.5 align-middle text-[var(--color-text-primary)] ${
                      col.align === 'right' ? 'text-right' : ''
                    }`}
                  >
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
