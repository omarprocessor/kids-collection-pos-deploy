import ReceiptPrinterEncoder from '@point-of-sale/receipt-printer-encoder';

/** Build encoder options; omit codepageMapping when unknown so the library defaults to epson. */
function encoderOptions(printerDevice, { width } = {}) {
  const opts = {
    language: printerDevice?.language || 'esc-pos',
  };
  if (width != null) opts.width = width;
  if (printerDevice?.codepageMapping) {
    opts.codepageMapping = printerDevice.codepageMapping;
  }
  return opts;
}

function formatDate(iso) {
  if (!iso) return new Date().toLocaleString('en-KE');
  return new Date(iso).toLocaleString('en-KE', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

function formatAmount(amount) {
  return Number(amount).toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/** Center text with spaces — works even when ESC/POS align is ignored by the printer. */
function padCenter(text, width) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  const s = raw.length > width ? raw.slice(0, width) : raw;
  const pad = Math.max(0, width - s.length);
  const left = Math.floor(pad / 2);
  return `${' '.repeat(left)}${s}`;
}

/** ESC/POS: ESC a n — 0=left, 1=center, 2=right */
const ESC_ALIGN_CENTER = [0x1b, 0x61, 0x01];
const ESC_ALIGN_LEFT = [0x1b, 0x61, 0x00];

/**
 * Encode product barcode labels for thermal printers.
 * Prints `count` labels, each with the product code as a Code128 barcode.
 */
export function encodeProductLabels({
  code,
  description = '',
  count = 1,
  stockLabel = null,
  printerDevice = null,
  paperWidth = 32,
}) {
  const encoder = new ReceiptPrinterEncoder(encoderOptions(printerDevice, { width: paperWidth }));

  const labelCount = Math.max(0, Math.min(count, 500));
  const desc = (description || '').replace(/\s+/g, ' ').trim().slice(0, paperWidth);
  const barcodeValue = String(code).replace(/\s+/g, '');

  encoder.initialize().raw(ESC_ALIGN_CENTER).align('center');

  for (let i = 0; i < labelCount; i += 1) {
    if (desc) {
      encoder.bold(true).line(padCenter(desc, paperWidth)).bold(false);
    }
    encoder.barcode(barcodeValue, 'code128', { height: 48, width: 2, text: true });
    if (stockLabel != null) {
      encoder.line(padCenter(`Stock:${stockLabel}`, paperWidth));
    }
    encoder.cut();
  }

  return encoder.encode();
}

/**
 * Encode a sale receipt as ESC/POS bytes for thermal printers.
 */
export function encodeReceipt({
  sale,
  items = [],
  settings = {},
  staffName = 'Staff',
  loyaltyPoints = 0,
  printerDevice = null,
  paperWidth = 32,
}) {
  const encoder = new ReceiptPrinterEncoder(encoderOptions(printerDevice, { width: paperWidth }));

  const storeName = settings.store_name || 'Kids Collection';
  const location = settings.store_location || 'Nairobi, Kenya';
  const phone = settings.store_phone || '';
  const footer = settings.receipt_footer || 'Thank you for shopping!';

  // Header centered via raw ESC a + space padding (belt-and-suspenders for picky printers)
  encoder
    .initialize()
    .raw(ESC_ALIGN_CENTER)
    .align('center')
    .bold(true)
    .line(padCenter(storeName, paperWidth))
    .bold(false)
    .line(padCenter(location, paperWidth));

  if (phone) {
    encoder.line(padCenter(phone, paperWidth));
  }

  encoder
    .newline()
    .raw(ESC_ALIGN_LEFT)
    .align('left')
    .rule({ style: 'single', width: paperWidth });

  const metaRows = [
    ['Order #', sale.receipt_no],
    ['Date', formatDate(sale.created_at)],
    ['Cashier', staffName],
  ];
  if (sale.mpesa_code) metaRows.push(['M-Pesa', sale.mpesa_code]);

  encoder.table(
    [
      { width: Math.floor(paperWidth * 0.4), align: 'left' },
      { width: paperWidth - Math.floor(paperWidth * 0.4), align: 'right' },
    ],
    metaRows,
  );

  encoder
    .rule({ style: 'single', width: paperWidth })
    .newline();

  const itemRows = items.map((item) => [
    `${item.name}\n${item.quantity} x ${formatAmount(item.unit_price)}`,
    formatAmount(item.unit_price * item.quantity),
  ]);

  if (itemRows.length) {
    encoder.table(
      [
        { width: Math.floor(paperWidth * 0.65), align: 'left' },
        { width: paperWidth - Math.floor(paperWidth * 0.65), align: 'right' },
      ],
      itemRows,
    );
  }

  encoder.rule({ style: 'single', width: paperWidth }).newline();

  const totalsRows = [
    ['Subtotal', formatAmount(sale.subtotal)],
    ['VAT (16%)', formatAmount(sale.tax)],
  ];
  if (Number(sale.delivery) > 0) {
    totalsRows.push(['Delivery', formatAmount(sale.delivery)]);
  }

  encoder.table(
    [
      { width: Math.floor(paperWidth * 0.5), align: 'left' },
      { width: paperWidth - Math.floor(paperWidth * 0.5), align: 'right' },
    ],
    totalsRows,
  );

  if (loyaltyPoints > 0) {
    encoder.table(
      [
        { width: Math.floor(paperWidth * 0.6), align: 'left' },
        { width: paperWidth - Math.floor(paperWidth * 0.6), align: 'right' },
      ],
      [['Loyalty Points', `${loyaltyPoints} pts`]],
    );
  }

  encoder
    .newline()
    .bold(true)
    .table(
      [
        { width: Math.floor(paperWidth * 0.4), align: 'left' },
        { width: paperWidth - Math.floor(paperWidth * 0.4), align: 'right' },
      ],
      [['TOTAL', `KES ${formatAmount(sale.total)}`]],
    )
    .bold(false)
    .newline();

  encoder.table(
    [
      { width: Math.floor(paperWidth * 0.45), align: 'left' },
      { width: paperWidth - Math.floor(paperWidth * 0.45), align: 'right' },
    ],
    [['Payment', sale.payment_method]],
  );

  encoder
    .newline()
    .rule({ style: 'single', width: paperWidth })
    .raw(ESC_ALIGN_CENTER)
    .align('center')
    .line(padCenter(footer, paperWidth))
    .newline()
    .line(padCenter(sale.receipt_no.replace(/-/g, ''), paperWidth))
    .newline(2)
    .cut();

  return encoder.encode();
}

/**
 * Clear the printer receive buffer / pending queue (ESC/POS).
 * CAN (0x18) flushes buffered data; ESC @ re-initializes the printer.
 */
export function encodeClearQueue(printerDevice = null) {
  const encoder = new ReceiptPrinterEncoder(encoderOptions(printerDevice));

  return encoder
    .raw([0x18, 0x18, 0x18, 0x18])
    .initialize()
    .encode();
}

/**
 * Encode a simple test receipt to verify printer connectivity.
 */
export function encodeTestReceipt(printerDevice = null, paperWidth = 32) {
  const encoder = new ReceiptPrinterEncoder(encoderOptions(printerDevice, { width: paperWidth }));

  return encoder
    .initialize()
    .raw(ESC_ALIGN_CENTER)
    .align('center')
    .bold(true)
    .line(padCenter('Kids Collection POS', paperWidth))
    .bold(false)
    .newline()
    .line(padCenter('Printer test successful!', paperWidth))
    .line(padCenter(new Date().toLocaleString('en-KE'), paperWidth))
    .newline(2)
    .cut()
    .encode();
}
