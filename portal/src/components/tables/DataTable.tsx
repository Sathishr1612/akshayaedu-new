import type { ReactNode } from 'react';
import { EmptyState } from '@/components/common/States';

export interface Column<T> { header: string; cell: (row: T) => ReactNode; primary?: boolean }

/** Table on wide screens, stacked cards on phones (no horizontal scrolling). */
export function DataTable<T extends { id: string }>({ columns, rows, empty }: { columns: Column<T>[]; rows: T[]; empty: string }) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-navy text-white"><tr>{columns.map((c) => <th key={c.header} className="px-4 py-3 font-semibold">{c.header}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t border-line align-top">{columns.map((c) => <td key={c.header} className="px-4 py-3">{c.cell(r)}</td>)}</tr>))}</tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="rounded-2xl border border-line bg-white p-4 text-sm">
            {columns.map((c) => (
              <div key={c.header} className={c.primary ? 'mb-2 font-head text-base font-bold text-navy' : 'flex justify-between gap-3 py-0.5'}>
                {!c.primary && <span className="text-muted">{c.header}</span>}<span className={c.primary ? '' : 'text-right'}>{c.cell(r)}</span>
              </div>))}
          </li>))}
      </ul>
    </>
  );
}
