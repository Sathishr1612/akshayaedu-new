/** Prevents spreadsheet formula injection: cells starting with = + - @ tab or CR are prefixed with an apostrophe. */
export function safeCell(v: unknown): string | number | boolean | Date | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' || typeof v === 'boolean' || v instanceof Date) return v;
  const s = String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export async function exportToExcel(filename: string, columns: { header: string; key: string; width?: number }[], rows: Record<string, unknown>[]) {
  const ExcelJS = (await import('exceljs')).default;   // loaded only when exporting
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Report');
  ws.columns = columns.map((c) => ({ ...c, width: c.width ?? 20 }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF12324A' } };
  for (const r of rows) ws.addRow(Object.fromEntries(columns.map((c) => [c.key, safeCell(r[c.key])])));
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename.endsWith('.xlsx') ? filename : `${filename}.xlsx` });
  a.click(); URL.revokeObjectURL(url);
}
