import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../contexts/CartContext';
import { usePrinter } from '../contexts/PrinterContext';
import { useToast } from '../contexts/ToastContext';
import { formatKES } from '../utils/helpers';
import Icon from '../components/Icon';

function formatDate(iso) {
  if (!iso) return new Date().toLocaleString('en-KE');
  return new Date(iso).toLocaleString('en-KE', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

export default function Receipt() {
  const { staff } = useAuth();
  const { lastSale } = useCart();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const {
    isReady, printing, printSaleReceipt, error: printerError,
    isMobileClient, connectionMode, refreshService, setAutoPrint,
  } = usePrinter();
  const [settings, setSettings] = useState(null);
  const [printError, setPrintError] = useState('');
  const printedRef = useRef(false);
  const returningRef = useRef(false);

  // Checkout always wants auto-print — force the setting on
  useEffect(() => {
    if (location.state?.autoPrint) setAutoPrint(true);
  }, [location.state?.autoPrint, setAutoPrint]);

  useEffect(() => {
    api.getSettings()
      .then((res) => setSettings(res.settings || {}))
      .catch(() => setSettings({}));
  }, []);

  const returnToPos = () => {
    if (returningRef.current) return;
    returningRef.current = true;
    navigate('/pos', { replace: true, state: { focusScan: true } });
  };

  const runPrint = async ({ auto = false } = {}) => {
    if (!lastSale?.sale) return false;
    setPrintError('');
    try {
      // Refresh OPS briefly so mobile proxy / USB is current
      if (auto) {
        try { await refreshService(false); } catch { /* ignore */ }
      }
      await printSaleReceipt({
        sale: lastSale.sale,
        items: lastSale.items || [],
        settings: settings || {},
        staffName: staff?.name || 'Staff',
        loyaltyPoints: lastSale.loyalty_points_earned || 0,
      });
      toast.success(isMobileClient || connectionMode === 'proxy'
        ? 'Receipt sent to shop printer'
        : 'Receipt printed');
      if (auto) setTimeout(returnToPos, 500);
      return true;
    } catch (err) {
      const msg = err.message || 'Print failed';
      setPrintError(msg);
      toast.error(msg);
      if (auto) setTimeout(returnToPos, 1600);
      return false;
    }
  };

  // Auto-print after checkout — do NOT gate on config.autoPrint (checkout always prints)
  useEffect(() => {
    if (!lastSale?.sale) return;
    if (location.state?.alreadyPrinted) {
      // Printed during checkout — return to POS and focus scan
      if (!returningRef.current) {
        printedRef.current = true;
        const t = setTimeout(returnToPos, 700);
        return () => clearTimeout(t);
      }
      return;
    }
    if (!location.state?.autoPrint) return;
    if (printedRef.current) return;
    if (settings === null) return; // wait for settings fetch (may be {})

    let cancelled = false;
    let attempts = 0;

    const tryPrint = async () => {
      if (cancelled || printedRef.current) return;
      attempts += 1;

      // Wait for printer readiness (mobile via server proxy may take a moment)
      if (!isReady && attempts < 12) {
        setTimeout(tryPrint, 400);
        return;
      }

      printedRef.current = true;
      if (!isReady) {
        toast.error(isMobileClient
          ? 'Shop printer unavailable — check OPS on the POS computer'
          : 'Printer not ready — check Settings → Printer');
        setTimeout(returnToPos, 1400);
        return;
      }
      await runPrint({ auto: true });
    };

    const timer = setTimeout(tryPrint, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastSale, location.state?.autoPrint, location.state?.alreadyPrinted, settings, isReady]);

  const handlePrint = async () => {
    await runPrint({ auto: false });
  };

  if (!lastSale?.sale) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
        <Icon name="receipt_long" className="text-6xl text-outline mb-4" />
        <p className="text-on-surface-variant mb-6">No recent sale to display</p>
        <Link to="/pos" state={{ focusScan: true }} className="px-6 py-3 bg-primary text-white rounded-xl font-bold min-h-[48px] flex items-center">
          Start New Sale
        </Link>
      </div>
    );
  }

  const { sale, items = [], loyalty_points_earned = 0, customer = null } = lastSale;
  const storeName = settings?.store_name || 'Kids Collection';
  const storeLocation = settings?.store_location || 'Nairobi, Kenya';
  const storePhone = settings?.store_phone || '+254 700 000 000';
  const footer = settings?.receipt_footer || 'Thank you for shopping!';

  return (
    <div className="min-h-screen bg-background pb-24 lg:pb-8">
      <div className="no-print p-4 flex flex-col gap-3 max-w-lg mx-auto w-full">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={returnToPos}
            className="flex items-center gap-2 text-primary font-bold text-sm min-h-[44px]"
          >
            <Icon name="arrow_back" /> New Sale
          </button>
          <div className="flex gap-2 flex-wrap justify-end">
            <button
              type="button"
              onClick={handlePrint}
              disabled={printing || !isReady}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold disabled:opacity-50 min-h-[44px]"
            >
              <Icon name="print" size={18} />
              {printing ? 'Printing...' : 'Print'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-2 px-4 py-2 border border-outline-variant rounded-xl text-sm font-bold min-h-[44px]"
            >
              <Icon name="description" size={18} /> Browser
            </button>
          </div>
        </div>
        {customer?.name && (
          <p className="text-sm text-on-surface-variant text-center">
            Client: <span className="font-bold text-on-surface">{customer.name}</span>
            {(customer.phone || customer.email) ? ` · ${[customer.phone, customer.email].filter(Boolean).join(' · ')}` : ''}
          </p>
        )}
        {isMobileClient && (
          <p className="text-xs text-on-surface-variant text-center bg-surface-container-low rounded-lg px-3 py-2">
            Mobile checkout prints via the shop computer printer
            {connectionMode === 'proxy' ? ' (server)' : ''}.
          </p>
        )}
        {printing && (
          <p className="text-sm text-center font-bold text-primary animate-pulse">Printing receipt…</p>
        )}
      </div>

      {(printError || printerError) && (
        <p className="no-print text-error text-sm text-center px-4 mb-2">{printError || printerError}</p>
      )}

      {!isReady && (
        <p className="no-print text-on-surface-variant text-xs text-center px-4 mb-2">
          {isMobileClient
            ? 'Shop printer offline — ensure OPS Device Service is running on the POS computer.'
            : (
              <>
                Install OPS Device Service on this PC and select a printer in{' '}
                <Link to="/settings" className="text-primary font-bold">Settings → Printer</Link>.
              </>
            )}
        </p>
      )}

      {/* On-screen receipt — header forced centered */}
      <div className="max-w-[320px] mx-auto bg-white border border-outline-variant rounded-xl p-6 shadow-sm thermal-receipt w-[calc(100%-2rem)] sm:w-auto">
        <div
          className="receipt-header border-b border-dashed border-outline-variant pb-4 mb-4"
          style={{ textAlign: 'center' }}
        >
          <h2
            className="font-headline-sm font-bold"
            style={{ textAlign: 'center', margin: '0 auto', display: 'block', width: '100%' }}
          >
            {storeName}
          </h2>
          <p
            className="text-on-surface-variant mt-1 text-label-sm"
            style={{ textAlign: 'center', margin: '4px auto 0', display: 'block', width: '100%' }}
          >
            {storeLocation}
          </p>
          <p
            className="text-on-surface-variant text-label-sm"
            style={{ textAlign: 'center', margin: '0 auto', display: 'block', width: '100%' }}
          >
            {storePhone}
          </p>
        </div>

        <div className="w-full font-label-sm space-y-1 mb-4">
          <div className="flex justify-between gap-2"><span className="text-on-surface-variant">Order #</span><span className="font-semibold text-right">{sale.receipt_no}</span></div>
          <div className="flex justify-between gap-2"><span className="text-on-surface-variant">Date</span><span className="text-right">{formatDate(sale.created_at)}</span></div>
          <div className="flex justify-between gap-2"><span className="text-on-surface-variant">Cashier</span><span className="text-right">{staff?.name || 'Staff'}</span></div>
          {sale.mpesa_code && (
            <div className="flex justify-between gap-2"><span className="text-on-surface-variant">M-Pesa Code</span><span className="font-mono font-semibold text-right">{sale.mpesa_code}</span></div>
          )}
        </div>

        <div className="w-full space-y-3 border-t border-dashed border-outline-variant pt-4 mb-4">
          {items.map((item) => (
            <div key={item.product_id || item.name} className="flex flex-col">
              <div className="flex justify-between items-start gap-2">
                <span className="font-body-md font-medium max-w-[180px]">{item.name}</span>
                <span className="font-body-md shrink-0">{Number(item.unit_price * item.quantity).toLocaleString()}</span>
              </div>
              <span className="font-label-sm text-on-surface-variant">{item.quantity} x {Number(item.unit_price).toLocaleString()}</span>
            </div>
          ))}
        </div>

        <div className="w-full space-y-1 border-t border-dashed border-outline-variant pt-4">
          <div className="flex justify-between font-label-sm"><span className="text-on-surface-variant">Subtotal</span><span>{formatKES(sale.subtotal)}</span></div>
          <div className="flex justify-between font-label-sm"><span className="text-on-surface-variant">VAT (16%)</span><span>{formatKES(sale.tax)}</span></div>
          {Number(sale.delivery) > 0 && (
            <div className="flex justify-between font-label-sm"><span className="text-on-surface-variant">Delivery</span><span>{formatKES(sale.delivery)}</span></div>
          )}
          {loyalty_points_earned > 0 && (
            <div className="flex justify-between font-label-sm text-tertiary mt-2 bg-tertiary/5 px-2 py-1 rounded">
              <span>Loyalty Points Earned</span><span className="font-bold">{loyalty_points_earned} pts</span>
            </div>
          )}
          <div className="flex justify-between font-headline-sm mt-3 border-t border-outline-variant pt-2 gap-2">
            <span className="font-bold">TOTAL</span>
            <span className="font-bold text-primary shrink-0">{formatKES(sale.total)}</span>
          </div>
        </div>

        <div className="w-full flex justify-between font-label-sm mt-4 mb-4 gap-2">
          <span className="text-on-surface-variant">Payment Mode:</span>
          <span className="font-semibold">{sale.payment_method}</span>
        </div>

        <div style={{ textAlign: 'center' }} className="border-t border-dashed border-outline-variant pt-4">
          <p className="text-label-sm text-on-surface-variant whitespace-pre-line" style={{ textAlign: 'center' }}>{footer}</p>
          <p className="tracking-[0.2em] font-label-sm text-on-surface-variant mt-4" style={{ textAlign: 'center' }}>{sale.receipt_no.replace(/-/g, '')}</p>
        </div>
      </div>
    </div>
  );
}
