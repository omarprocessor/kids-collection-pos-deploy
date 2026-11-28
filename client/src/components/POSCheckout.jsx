import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../contexts/CartContext';
import { usePrinter } from '../contexts/PrinterContext';
import { useToast } from '../contexts/ToastContext';
import { formatKES, productImageUrl } from '../utils/helpers';
import BarcodeScanner from './BarcodeScanner';
import ProductCard from './ProductCard';
import ProductForm from './ProductForm';
import Modal from './Modal';
import Icon from './Icon';
import CustomerPicker from './CustomerPicker';

export default function POSCheckout() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { staff } = useAuth();
  const { isReady, printSaleReceipt, config: printerConfig } = usePrinter();
  const {
    cart, paymentMethod, mpesaCode, delivery, selectedCustomer, totals, taxRate,
    setPaymentMethod, setMpesaCode, setDelivery, setSelectedCustomer, setTaxRate,
    addToCart, updateQty, removeItem, clearCart, saveLastSale,
  } = useCart();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(['All Items']);
  const [activeCategory, setActiveCategory] = useState('All Items');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [error, setError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanFeedback, setScanFeedback] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addInitial, setAddInitial] = useState(null);
  const [adding, setAdding] = useState(false);

  const searchRef = useRef(null);
  const mpesaRef = useRef(null);
  const feedbackTimer = useRef(null);

  const focusScanField = useCallback(() => {
    requestAnimationFrame(() => {
      searchRef.current?.focus({ preventScroll: true });
      searchRef.current?.select?.();
    });
  }, []);

  useEffect(() => {
    Promise.all([api.getProducts(), api.getSettings()])
      .then(([productsRes, settingsRes]) => {
        const list = productsRes.products || [];
        setProducts(list);
        setTaxRate(parseFloat(settingsRes.settings?.tax_rate || '16') / 100);
        const cats = [...new Set(list.map((p) => p.gender).filter(Boolean))];
        setCategories(['All Items', ...cats]);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [setTaxRate]);

  // Focus scan field on mount and after checkout return
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(focusScanField, 100);
    return () => clearTimeout(t);
  }, [loading, focusScanField]);

  useEffect(() => {
    if (!location.state?.focusScan) return;
    const t = setTimeout(() => {
      focusScanField();
      // Second attempt — some browsers steal focus during route transition
      setTimeout(focusScanField, 300);
    }, 50);
    navigate(location.pathname, { replace: true, state: {} });
    return () => clearTimeout(t);
  }, [location.state, location.pathname, navigate, focusScanField]);

  const filtered = useMemo(() => products.filter((p) => {
    const matchCat = activeCategory === 'All Items' || p.gender === activeCategory;
    const q = searchQuery.toLowerCase();
    return matchCat && (!q || p.description.toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q));
  }), [products, activeCategory, searchQuery]);

  const productsByCode = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      if (p.code) map.set(p.code.replace(/\s+/g, '').toLowerCase(), p);
    }
    return map;
  }, [products]);

  const showScanFeedback = useCallback((type, message) => {
    setScanFeedback({ type, message });
    if (type === 'success') toast.success(message);
    else toast.error(message);
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setScanFeedback(null), 2500);
  }, [toast]);

  const openAddProduct = useCallback((code = '') => {
    setScannerOpen(false);
    setAddInitial({
      code: code || '',
      description: '',
      years: '',
      gender: 'Unisex',
      price: '',
      shipping_price: '0',
      sell_price: '',
      stock: '1',
    });
    setAddOpen(true);
  }, []);

  const addProductByBarcode = useCallback((rawCode) => {
    const code = rawCode.trim().replace(/\s+/g, '');
    if (!code) return;

    const product = productsByCode.get(code.toLowerCase());
    if (product) {
      if (product.stock <= 0) {
        showScanFeedback('error', `${product.description} is out of stock`);
        return;
      }
      addToCart(product, 1);
      setSearchQuery('');
      showScanFeedback('success', `Added ${product.description}`);
      searchRef.current?.focus();
      return;
    }

    // Unknown barcode → add-product modal with code prefilled (mobile camera or USB scan)
    setSearchQuery('');
    openAddProduct(code);
    showScanFeedback('success', `New barcode ${code} — add product details`);
  }, [productsByCode, addToCart, showScanFeedback, openAddProduct]);

  const handleCreateProduct = async (data) => {
    setAdding(true);
    setError('');
    try {
      const res = await api.createProduct(data);
      const created = res.product;
      setProducts((prev) => {
        const next = [...prev, created];
        const cats = [...new Set(next.map((p) => p.gender).filter(Boolean))];
        setCategories(['All Items', ...cats]);
        return next;
      });
      setAddOpen(false);
      setAddInitial(null);
      if (created.stock > 0) {
        addToCart(created, 1);
        showScanFeedback('success', `Added ${created.description} to cart`);
      } else {
        showScanFeedback('success', `${created.description} saved (out of stock)`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    addProductByBarcode(searchQuery);
  };

  useEffect(() => () => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
  }, []);

  const handleCheckout = async () => {
    if (!cart.length) return;
    if (paymentMethod === 'M-Pesa' && !mpesaCode.trim()) {
      const msg = 'Enter the M-Pesa confirmation code to complete checkout';
      setCheckoutError(msg);
      setError(msg);
      toast.error(msg);
      setCartOpen(true);
      requestAnimationFrame(() => mpesaRef.current?.focus());
      return;
    }
    setCheckoutLoading(true);
    setCheckoutError('');
    setError('');
    try {
      const result = await api.checkout({
        items: cart.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
        payment_method: paymentMethod,
        customer_id: selectedCustomer?.id,
        mpesa_code: paymentMethod === 'M-Pesa' ? mpesaCode.trim() : mpesaCode.trim() || undefined,
        delivery: parseFloat(delivery) || 0,
      });
      const salePayload = {
        ...result,
        customer: result.customer || (selectedCustomer
          ? {
            id: selectedCustomer.id,
            name: selectedCustomer.name,
            phone: selectedCustomer.phone,
            email: selectedCustomer.email,
          }
          : null),
      };
      saveLastSale(salePayload);
      clearCart();
      setCartOpen(false);

      // Printing is optional — only when Settings → Auto-print is on and a printer is ready
      const wantPrint = !!printerConfig?.autoPrint;
      let printed = false;
      if (wantPrint && isReady) {
        try {
          const settingsRes = await api.getSettings().catch(() => ({ settings: {} }));
          await printSaleReceipt({
            sale: result.sale,
            items: result.items || [],
            settings: settingsRes.settings || {},
            staffName: staff?.name || 'Staff',
            loyaltyPoints: result.loyalty_points_earned || 0,
          });
          printed = true;
          toast.success('Sale completed — receipt printed');
        } catch (printErr) {
          toast.error(printErr.message || 'Sale saved — print failed (you can reprint)');
        }
      } else {
        toast.success('Sale completed');
      }

      navigate('/receipt', {
        state: {
          autoPrint: wantPrint && !printed,
          alreadyPrinted: printed,
        },
      });
    } catch (err) {
      setCheckoutError(err.message);
      setError(err.message);
      toast.error(err.message || 'Checkout failed');
      setCartOpen(true);
    } finally {
      setCheckoutLoading(false);
    }
  };

  const cartPanel = (
    <div className="flex flex-col h-full lg:h-screen min-h-0">
      <div className="px-4 pt-4 pb-3 border-b border-outline-variant shrink-0">
        <div className="flex justify-between items-center gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-headline-sm text-[18px] truncate">Current Order</h2>
            <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0">
              {totals.itemCount}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={() => setCartOpen(false)} className="p-2 lg:hidden" aria-label="Close cart">
              <Icon name="close" />
            </button>
            {cart.length > 0 && (
              <button type="button" onClick={clearCart} className="text-error text-sm font-bold px-2 py-2 min-h-[40px]">
                Clear
              </button>
            )}
          </div>
        </div>
        {selectedCustomer ? (
          <div className="mt-2 px-3 py-2 bg-primary/5 border border-primary/20 rounded-lg flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-primary truncate">{selectedCustomer.name}</span>
            <button type="button" onClick={() => setSelectedCustomer(null)} className="text-xs text-on-surface-variant hover:text-error shrink-0">
              Remove
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="mt-2 w-full py-2 px-3 border border-dashed border-outline-variant rounded-lg flex items-center justify-center gap-2 hover:bg-surface-container text-sm text-on-surface-variant min-h-[40px]"
          >
            <Icon name="person_add" size={18} />
            Attach client
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto thin-scrollbar px-4 py-3 space-y-3 min-h-0">
        {cart.length === 0 ? (
          <p className="text-center text-on-surface-variant py-8 text-sm">Cart is empty — add products to start a sale</p>
        ) : (
          cart.map((item) => {
            const atMax = item.quantity >= (item.stock || 0);
            return (
              <div key={item.product_id} className="flex gap-3">
                <div className="w-12 h-14 rounded-lg border border-outline-variant flex-shrink-0 overflow-hidden bg-surface-container-low">
                  <img
                    src={productImageUrl(item.image_url)}
                    alt={item.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start gap-2">
                    <h4 className="font-bold text-sm leading-tight truncate">{item.name}</h4>
                    <button type="button" onClick={() => removeItem(item.product_id)} className="text-on-surface-variant hover:text-error p-0.5 shrink-0">
                      <Icon name="delete" size={18} />
                    </button>
                  </div>
                  <p className="text-on-surface-variant text-[11px] truncate">
                    {item.years || '—'}{item.gender ? ` · ${item.gender}` : ''}
                  </p>
                  <div className="flex justify-between items-center mt-1.5">
                    <div className="flex items-center border border-outline-variant rounded-lg overflow-hidden">
                      <button type="button" onClick={() => updateQty(item.product_id, -1)} className="w-8 h-8 flex items-center justify-center hover:bg-surface-container">
                        <Icon name="remove" size={16} />
                      </button>
                      <span className="w-7 text-center font-bold text-sm">{item.quantity}</span>
                      <button type="button" disabled={atMax} onClick={() => updateQty(item.product_id, 1)} className={`w-8 h-8 flex items-center justify-center hover:bg-surface-container ${atMax ? 'opacity-30' : ''}`}>
                        <Icon name="add" size={16} />
                      </button>
                    </div>
                    <span className="font-bold text-primary text-sm">{formatKES(item.price * item.quantity)}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="shrink-0 border-t border-outline-variant bg-white px-4 pt-3 pb-4 space-y-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.04)]">
        <div className="flex justify-between items-baseline text-sm">
          <span className="text-on-surface-variant">
            Subtotal + VAT ({Math.round(taxRate * 100)}%)
          </span>
          <span className="font-bold text-lg text-primary">{formatKES(totals.total)}</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {['Cash', 'Card', 'M-Pesa'].map((method) => (
            <button
              key={method}
              type="button"
              onClick={() => {
                setPaymentMethod(method);
                setCheckoutError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 border rounded-lg text-xs font-bold uppercase min-h-[40px] transition-colors ${
                paymentMethod === method
                  ? 'bg-primary text-white border-primary'
                  : 'border-outline-variant text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <Icon
                name={method === 'Cash' ? 'payments' : method === 'Card' ? 'credit_card' : 'phone_android'}
                size={16}
              />
              {method}
            </button>
          ))}
        </div>

        <div className={`grid gap-2 ${paymentMethod === 'M-Pesa' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
          {paymentMethod === 'M-Pesa' && (
            <div>
              <label className="block text-[11px] font-bold text-on-surface-variant mb-1 uppercase tracking-wide">
                M-Pesa code <span className="text-error">*</span>
              </label>
              <input
                ref={mpesaRef}
                value={mpesaCode}
                onChange={(e) => {
                  setMpesaCode(e.target.value.toUpperCase());
                  if (checkoutError) setCheckoutError('');
                }}
                placeholder="UP98075XUI"
                autoComplete="off"
                className={`w-full bg-surface-container-low border rounded-lg px-3 py-2 text-sm font-mono uppercase min-h-[40px] ${
                  checkoutError && !mpesaCode.trim()
                    ? 'border-error ring-2 ring-error/30'
                    : 'border-outline-variant'
                }`}
              />
            </div>
          )}
          <div>
            <label className="block text-[11px] font-bold text-on-surface-variant mb-1 uppercase tracking-wide">
              Delivery (KES)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={delivery}
              onChange={(e) => setDelivery(e.target.value)}
              placeholder="0"
              className="w-full bg-surface-container-low border border-outline-variant rounded-lg px-3 py-2 text-sm min-h-[40px]"
            />
          </div>
        </div>

        {checkoutError && (
          <p className="text-error text-xs font-medium bg-error-container/30 border border-error/20 rounded-lg px-3 py-2">
            {checkoutError}
          </p>
        )}

        <button
          type="button"
          disabled={!cart.length || checkoutLoading}
          onClick={handleCheckout}
          className="w-full py-3.5 bg-primary text-white font-bold rounded-xl flex items-center justify-center gap-2 hover:opacity-95 transition-all active:scale-[0.98] disabled:opacity-50 min-h-[48px]"
        >
          {checkoutLoading ? (
            <span className="animate-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full" />
          ) : (
            <Icon name="check_circle" fill size={20} />
          )}
          {checkoutLoading ? 'Processing…' : `Checkout · ${formatKES(totals.total)}`}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {sidebarOpen && <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <CustomerPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onSelect={setSelectedCustomer} />
      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={addProductByBarcode}
      />
      <Modal
        open={addOpen}
        onClose={() => { setAddOpen(false); setAddInitial(null); }}
        title="Add Product"
      >
        <ProductForm
          key={addInitial?.code || 'new'}
          initialValues={addInitial}
          onSubmit={handleCreateProduct}
          onCancel={() => { setAddOpen(false); setAddInitial(null); }}
          loading={adding}
        />
      </Modal>

      <section className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-surface border-b border-outline-variant px-3 sm:px-gutter py-3 sm:py-4 flex items-center gap-2 sm:gap-4">
          <button type="button" onClick={() => setSidebarOpen(true)} className="p-2 lg:hidden min-h-[44px] min-w-[44px]" aria-label="Menu">
            <Icon name="menu" />
          </button>
          <div className="flex-1 relative min-w-0">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              ref={searchRef}
              type="search"
              enterKeyHint="done"
              autoFocus
              autoComplete="off"
              placeholder="Scan barcode or search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              className="w-full pl-10 pr-12 py-3 bg-surface-container-low border border-outline-variant rounded-xl text-sm focus:ring-primary focus:border-primary min-h-[48px]"
            />
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg hover:bg-surface-container text-primary"
              title="Scan with camera"
            >
              <Icon name="barcode_scanner" />
            </button>
          </div>
          <span className="text-on-surface-variant text-label-sm hidden sm:block">{filtered.length} items</span>
        </header>

        {scanFeedback && (
          <div className={`mx-gutter mt-3 px-4 py-3 rounded-xl text-sm font-bold flex items-center gap-2 ${
            scanFeedback.type === 'success'
              ? 'bg-tertiary-fixed/30 text-tertiary border border-tertiary/30'
              : 'bg-error-container/30 text-error border border-error/30'
          }`}>
            <Icon name={scanFeedback.type === 'success' ? 'check_circle' : 'error'} size={20} />
            {scanFeedback.message}
          </div>
        )}

        <div className="px-gutter py-4 flex gap-2 overflow-x-auto hide-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-5 py-2.5 rounded-full font-label-lg transition-all min-h-[44px] whitespace-nowrap ${
                cat === activeCategory ? 'bg-primary text-on-primary' : 'bg-surface-container-highest text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="px-gutter pb-24 lg:pb-6">
          {error && <p className="text-error text-center py-4">{error}</p>}
          {loading ? (
            <p className="text-center text-on-surface-variant py-8">Loading products...</p>
          ) : (
            <div className="grid gap-gutter grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {filtered.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onAdd={(product) => addToCart(product, 1)}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="hidden lg:flex w-[420px] bg-surface border-l border-outline-variant flex-col sticky top-0 h-screen min-h-0 overflow-hidden">
        {cartPanel}
      </section>

      <div className="lg:hidden">
        {cartOpen && (
          <div className="fixed inset-0 bg-black/40 z-[65]" onClick={() => setCartOpen(false)} aria-hidden="true" />
        )}
        <div className={`fixed inset-y-0 right-0 w-full max-w-md sm:max-w-md bg-surface border-l border-outline-variant z-[70] transition-transform shadow-2xl ${cartOpen ? 'translate-x-0' : 'translate-x-full'}`}>
          {cartPanel}
        </div>
        {/* Sit above MobileNav only — do not extend into the nav (that blocked Settings taps). */}
        <div className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 w-full px-4 pt-2 pb-2 z-[60] pointer-events-none">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="pointer-events-auto w-full bg-on-surface text-surface py-4 px-6 rounded-2xl flex items-center justify-between shadow-xl active:scale-[0.98] transition-transform min-h-[56px]"
          >
            <div className="flex items-center gap-3">
              <div className="relative">
                <Icon name="shopping_cart" />
                <span className="absolute -top-1 -right-1 bg-primary text-white text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-bold">{totals.itemCount}</span>
              </div>
              <span className="font-bold">View Cart</span>
            </div>
            <span className="font-bold text-[16px]">{formatKES(totals.total)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
