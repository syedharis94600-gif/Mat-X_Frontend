import { Fragment, type ReactNode } from 'react';
import { useAppState } from '@/src/hooks';
import { safeDisplayValue } from '@/src/utils/formatters';
import { EmptyState } from './StatusStates';

export interface DataTableColumn<T> {
  label: string;
  key?: keyof T & string;
  mono?: boolean;
  render?: (row: T, index: number) => ReactNode;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowId?: (row: T, index: number) => string | number;
  selectedId?: string | number | null;
  onRowClick?: (row: T, index: number) => void;
  compact?: boolean;
  emptyTitle?: string;
  emptyText?: string;
  isExpanded?: (row: T, index: number) => boolean;
  renderExpandedRow?: (row: T, index: number) => ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowId,
  selectedId,
  onRowClick,
  compact,
  emptyTitle,
  emptyText,
  isExpanded,
  renderExpandedRow,
}: DataTableProps<T>) {
  const { settings } = useAppState();
  const useCompact = compact ?? settings.compactTables;

  if (!rows || !rows.length) {
    return (
      <EmptyState
        title={emptyTitle || 'No records returned'}
        description={
          emptyText || 'The backend returned an empty dataset for the active query.'
        }
      />
    );
  }

  return (
    <div className={useCompact ? 'table-wrap is-compact' : 'table-wrap'}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col, idx) => (
              <th key={`${col.label}-${idx}`}>{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const id = rowId ? rowId(row, idx) : idx;
            const isSelected =
              selectedId !== null &&
              selectedId !== undefined &&
              String(selectedId) === String(id);
            const clickable = typeof onRowClick === 'function';
            const expanded = isExpanded ? isExpanded(row, idx) : false;
            const rowClasses = [
              clickable ? 'is-clickable' : '',
              isSelected ? 'is-selected' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <Fragment key={String(id)}>
                <tr
                  className={rowClasses || undefined}
                  onClick={clickable ? () => onRowClick(row, idx) : undefined}
                >
                  {columns.map((col, cIdx) => {
                    let content: ReactNode;
                    if (col.render) {
                      content = col.render(row, idx);
                    } else if (col.key) {
                      const rawCell = (row as Record<string, unknown>)[col.key];
                      if (
                        rawCell === null ||
                        rawCell === undefined ||
                        rawCell === ''
                      ) {
                        content = (
                          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                            N/A
                          </span>
                        );
                      } else if (Array.isArray(rawCell)) {
                        content = rawCell.length ? (
                          safeDisplayValue(rawCell)
                        ) : (
                          <span className="mono" style={{ color: 'var(--ink-muted)' }}>
                            None
                          </span>
                        );
                      } else if (typeof rawCell === 'object') {
                        content = (
                          <pre
                            className="mono"
                            style={{
                              margin: 0,
                              whiteSpace: 'pre-wrap',
                              fontSize: '11px',
                            }}
                          >
                            {safeDisplayValue(rawCell)}
                          </pre>
                        );
                      } else {
                        content = String(rawCell);
                      }
                    } else {
                      content = null;
                    }

                    return (
                      <td
                        key={`${col.label}-${cIdx}`}
                        className={col.mono ? 'mono tabular' : undefined}
                      >
                        {content}
                      </td>
                    );
                  })}
                </tr>
                {expanded && renderExpandedRow ? (
                  <tr className="expanded-detail-row">
                    <td
                      colSpan={columns.length}
                      style={{
                        background: 'var(--surface-recessed)',
                        padding: '12px 16px',
                      }}
                    >
                      {renderExpandedRow(row, idx)}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
