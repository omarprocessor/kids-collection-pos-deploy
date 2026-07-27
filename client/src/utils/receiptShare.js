import { formatKES } from './helpers';

function formatDate(iso) {
  if (!iso) return new Date().toLocaleString('en-KE');
  return new Date(iso).toLocaleString('en-KE', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function storeLabel(settings = {}) {
  return settings.store_name || 'Kids Collection';
}

/** Plain-text receipt for SMS / mailto / WhatsApp body. */
export function buildReceiptText({ sale, items = [], settings = {}, staffName = 'Staff', loyaltyPoints = 0 }) {
  const store = storeLabel(settings);
  const lines = [
    store,
    settings.store_location || '',
    settings.store_phone || '',
    '----------------',
    `Receipt: ${sale.receipt_no}`,
    `Date: ${formatDate(sale.created_at)}`,
    `Cashier: ${staffName}`,
  ];
  if (sale.mpesa_code) lines.push(`M-Pesa: ${sale.mpesa_code}`);
  lines.push('----------------');
  for (const item of items) {
    const name = item.name || item.description || 'Item';
    const qty = item.quantity || 1;
    const unit = Number(item.unit_price || 0);
    lines.push(`${name}`);
    lines.push(`  ${qty} x ${unit.toLocaleString()} = ${(qty * unit).toLocaleString()}`);
  }
  lines.push('----------------');
  lines.push(`Subtotal: ${formatKES(sale.subtotal)}`);
  lines.push(`VAT: ${formatKES(sale.tax)}`);
  if (Number(sale.delivery) > 0) lines.push(`Delivery: ${formatKES(sale.delivery)}`);
  if (loyaltyPoints > 0) lines.push(`Loyalty: +${loyaltyPoints} pts`);
  lines.push(`TOTAL PAID: ${formatKES(sale.total)}`);
  lines.push(`Payment: ${sale.payment_method || '—'}`);
  lines.push('----------------');
  lines.push(settings.receipt_footer || 'Thank you for shopping!');
  return lines.filter((l) => l !== undefined && l !== null).join('\n');
}

/** Generate a PDF Blob for the receipt (thermal-style layout). */
export async function buildReceiptPdfBlob({ sale, items = [], settings = {}, staffName = 'Staff', loyaltyPoints = 0 }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: [80, 200] });
  const store = storeLabel(settings);
  let y = 10;
  const left = 6;
  const width = 68;

  const line = (text, opts = {}) => {
    const size = opts.size || 9;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const wrapped = doc.splitTextToSize(String(text ?? ''), width);
    doc.text(wrapped, opts.center ? 40 : left, y, opts.center ? { align: 'center' } : undefined);
    y += wrapped.length * (size * 0.4) + (opts.gap || 2);
    if (y > 190) {
      doc.addPage([80, 200]);
      y = 10;
    }
  };

  const row = (label, value) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(String(label), left, y);
    doc.text(String(value), left + width, y, { align: 'right' });
    y += 4;
  };

  line(store, { size: 11, bold: true, center: true, gap: 1 });
  if (settings.store_location) line(settings.store_location, { size: 7, center: true, gap: 1 });
  if (settings.store_phone) line(settings.store_phone, { size: 7, center: true, gap: 3 });
  doc.setDrawColor(180);
  doc.line(left, y, left + width, y);
  y += 4;

  row('Order #', sale.receipt_no);
  row('Date', formatDate(sale.created_at));
  row('Cashier', staffName);
  if (sale.mpesa_code) row('M-Pesa', sale.mpesa_code);
  y += 1;
  doc.line(left, y, left + width, y);
  y += 5;

  for (const item of items) {
    const name = item.name || item.description || 'Item';
    const qty = item.quantity || 1;
    const unit = Number(item.unit_price || 0);
    line(name, { size: 9, bold: true, gap: 1 });
    row(`${qty} x ${unit.toLocaleString()}`, (qty * unit).toLocaleString());
    y += 1;
  }

  doc.line(left, y, left + width, y);
  y += 5;
  row('Subtotal', formatKES(sale.subtotal));
  row('VAT', formatKES(sale.tax));
  if (Number(sale.delivery) > 0) row('Delivery', formatKES(sale.delivery));
  if (loyaltyPoints > 0) row('Loyalty', `+${loyaltyPoints} pts`);
  y += 1;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL PAID', left, y);
  doc.text(formatKES(sale.total), left + width, y, { align: 'right' });
  y += 6;
  row('Payment', sale.payment_method || '—');
  y += 2;
  doc.line(left, y, left + width, y);
  y += 5;
  line(settings.receipt_footer || 'Thank you for shopping!', { size: 7, center: true });
  line(String(sale.receipt_no || '').replace(/-/g, ''), { size: 7, center: true });

  return doc.output('blob');
}

function pdfFilename(sale) {
  return `receipt-${(sale.receipt_no || 'sale').replace(/[^\w-]+/g, '_')}.pdf`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function toFile(blob, filename) {
  try {
    return new File([blob], filename, { type: 'application/pdf' });
  } catch {
    return null;
  }
}

function normalizePhone(phone) {
  if (!phone) return '';
  return String(phone).replace(/[^\d+]/g, '');
}

async function tryNativeShare({ title, text, file }) {
  if (!navigator.share) return false;
  const payload = { title, text };
  if (file && navigator.canShare) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ ...payload, files: [file] });
        return true;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return true;
    }
  }
  try {
    await navigator.share(payload);
    return true;
  } catch (err) {
    if (err?.name === 'AbortError') return true;
    return false;
  }
}

/**
 * Email receipt as PDF via client methods (no API):
 * tries Web Share with PDF; otherwise downloads PDF and opens mailto:.
 */
export async function sendReceiptEmail({
  sale, items, settings, staffName, loyaltyPoints, email = '',
}) {
  const text = buildReceiptText({ sale, items, settings, staffName, loyaltyPoints });
  const blob = await buildReceiptPdfBlob({ sale, items, settings, staffName, loyaltyPoints });
  const filename = pdfFilename(sale);
  const file = toFile(blob, filename);
  const title = `${storeLabel(settings)} Receipt ${sale.receipt_no}`;

  const shared = await tryNativeShare({ title, text, file });
  if (shared) return { method: 'share' };

  downloadBlob(blob, filename);
  const body = `${text}\n\n(PDF receipt downloaded as ${filename} — attach it to this email.)`;
  const href = `mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  window.location.href = href;
  return { method: 'mailto', downloaded: filename };
}

/**
 * WhatsApp receipt as PDF via client methods:
 * tries Web Share with PDF; otherwise downloads PDF and opens wa.me with text.
 */
export async function sendReceiptWhatsApp({
  sale, items, settings, staffName, loyaltyPoints, phone = '',
}) {
  const text = buildReceiptText({ sale, items, settings, staffName, loyaltyPoints });
  const blob = await buildReceiptPdfBlob({ sale, items, settings, staffName, loyaltyPoints });
  const filename = pdfFilename(sale);
  const file = toFile(blob, filename);
  const title = `${storeLabel(settings)} Receipt ${sale.receipt_no}`;

  const shared = await tryNativeShare({ title, text, file });
  if (shared) return { method: 'share' };

  downloadBlob(blob, filename);
  const waText = `${text}\n\n(PDF saved as ${filename} — attach it in WhatsApp.)`;
  const digits = normalizePhone(phone).replace(/^\+/, '');
  const url = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(waText)}`
    : `https://wa.me/?text=${encodeURIComponent(waText)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  return { method: 'whatsapp', downloaded: filename };
}

/** SMS receipt as plain text via sms: link (no API). */
export function sendReceiptSms({
  sale, items, settings, staffName, loyaltyPoints, phone = '',
}) {
  const text = buildReceiptText({ sale, items, settings, staffName, loyaltyPoints });
  const target = normalizePhone(phone);
  const href = target
    ? `sms:${target}?body=${encodeURIComponent(text)}`
    : `sms:?body=${encodeURIComponent(text)}`;
  window.location.href = href;
  return { method: 'sms' };
}
