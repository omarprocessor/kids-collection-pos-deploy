/**
 * Spreadsheet columns matching the client Week 1 ledger:
 * Day · Date · Mpesa Code · Total Amount Paid · Delivery · Item · Age · Gender · Quantity · Initial Cost · Selling Cost
 */

function formatDay(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-KE', { weekday: 'long' });
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const day = d.getDate();
  const suffix = (day % 10 === 1 && day !== 11) ? 'st'
    : (day % 10 === 2 && day !== 12) ? 'nd'
      : (day % 10 === 3 && day !== 13) ? 'rd'
        : 'th';
  const month = d.toLocaleDateString('en-KE', { month: 'long' });
  return `${month} ${day}${suffix}`;
}

function joinField(items, pick) {
  return items.map(pick).filter((v) => v !== '' && v != null).join(', ') || '';
}

function csvEscape(value) {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

/**
 * Build one spreadsheet row per sale (multi-item fields comma-joined), matching the client's sheet.
 */
export function salesToSpreadsheetRows(salesRows = []) {
  return salesRows.map((row) => {
    const sale = row.sale || {};
    const items = row.items || [];
    return {
      Day: formatDay(sale.created_at),
      Date: formatDate(sale.created_at),
      'Mpesa Code': sale.mpesa_code || '',
      'Total Amount Paid': Number(sale.total) || 0,
      Delivery: Number(sale.delivery) || 0,
      Item: joinField(items, (i) => i.name || ''),
      Age: joinField(items, (i) => i.years || ''),
      Gender: joinField(items, (i) => i.gender || ''),
      Quantity: joinField(items, (i) => String(i.quantity ?? '')),
      'Initial Cost': joinField(items, (i) => String(Number(i.unit_cost) || 0)),
      'Selling Cost': joinField(items, (i) => String(Number(i.unit_price) || 0)),
    };
  });
}

const HEADERS = [
  'Day',
  'Date',
  'Mpesa Code',
  'Total Amount Paid',
  'Delivery',
  'Item',
  'Age',
  'Gender',
  'Quantity',
  'Initial Cost',
  'Selling Cost',
];

export function salesToCsv(salesRows = []) {
  const rows = salesToSpreadsheetRows(salesRows);
  const lines = [
    HEADERS.join(','),
    ...rows.map((row) => HEADERS.map((h) => csvEscape(row[h])).join(',')),
  ];
  return `\uFEFF${lines.join('\n')}`;
}

export function downloadSalesSpreadsheet(salesRows, filename) {
  const csv = salesToCsv(salesRows);
  const stamp = new Date().toISOString().slice(0, 10);
  const name = filename || `sales-ledger-${stamp}.csv`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
