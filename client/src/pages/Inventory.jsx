import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { formatKES, productImageUrl, productSellPrice } from '../utils/helpers';
import { usePrinter } from '../contexts/PrinterContext';
import { useToast } from '../contexts/ToastContext';
import Layout from '../components/Layout';
import Modal from '../components/Modal';
import ProductForm from '../components/ProductForm';
import ProductCard from '../components/ProductCard';
import ReceiveStockModal from '../components/ReceiveStockModal';
import Icon from '../components/Icon';

const STOCK_FILTERS = [
  { value: 'all', label: 'All Stock' },
  { value: 'low', label: 'Low Stock' },
  { value: 'out', label: 'Out of Stock' },
];

export default function Inventory() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [gender, setGender] = useState('All');
  const [stockFilter, setStockFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const { isReady, printProductLabels } = usePrinter();

  const load = useCallback(async (q = search) => {
    try {
      const res = await api.getProducts(q ? { q } : {});
      setProducts(res.products || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { load(); }, [load]);

  const lowCount = products.filter((p) => p.stock <= 10).length;
  const totalValue = products.reduce((s, p) => s + (p.price || 0) * p.stock, 0);

  const genders = useMemo(
    () => ['All', ...new Set(products.map((p) => p.gender).filter(Boolean))],
    [products],
  );

  const filtered = useMemo(() => products.filter((p) => {
    if (gender !== 'All' && p.gender !== gender) return false;
    if (stockFilter === 'low' && !(p.stock > 0 && p.stock <= 10)) return false;
    if (stockFilter === 'out' && p.stock > 0) return false;
    return true;
  }), [products, gender, stockFilter]);

  const filtersActive = gender !== 'All' || stockFilter !== 'all' || Boolean(search);

  const printBarcodes = async (product, count, stockLabel) => {
    if (!count || count <= 0 || !isReady) return;
    try {
      await printProductLabels({
        code: product.code,
        description: product.description,
        count,
        stockLabel,
      });
    } catch (err) {
      setError(err.message || 'Barcode print failed');
    }
  };

  const handleReceived = async (received) => {
    await load();
    if (!isReady) return;
    for (const entry of received) {
      const product = entry.product;
      if (product && entry.quantity > 0) {
        await printBarcodes(product, entry.quantity, entry.stock);
      }
    }
  };

  const handleAdd = async (data) => {
    setAdding(true);
    try {
      const res = await api.createProduct(data);
      setAddOpen(false);
      await load();
      if (res.product?.stock > 0) {
        await printBarcodes(res.product, res.product.stock, res.product.stock);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    await api.deleteProduct(deleteId);
    setDeleteId(null);
    await load();
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(products, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'inventory-export.json';
    a.click();
    toast.success('Inventory exported');
  };

  return (
    <Layout>
      <div className="p-gutter lg:px-container-margin-desktop lg:py-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-stack-lg">
          <div>
            <h1 className="font-headline-lg text-on-surface">Inventory</h1>
            <p className="text-on-surface-variant text-sm">Manage stock levels & products</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button type="button" onClick={handleExport} className="flex items-center gap-2 px-4 py-2 border border-outline-variant bg-surface rounded-xl font-label-lg min-h-[44px]">
              <Icon name="download" /> Export
            </button>
            <button type="button" onClick={() => setReceiveOpen(true)} className="flex items-center gap-2 px-4 py-2 border border-primary text-primary bg-primary/5 rounded-xl font-label-lg min-h-[44px]">
              <Icon name="inventory" /> Receive Stock
            </button>
            <button type="button" onClick={() => setAddOpen(true)} className="flex items-center gap-2 px-5 py-2 bg-primary text-on-primary rounded-xl font-label-lg min-h-[44px]">
              <Icon name="add" /> Add Product
            </button>
          </div>
        </div>

        {!isReady && (
          <div className="flex items-center gap-2 bg-surface-container-high border border-outline-variant p-3 rounded-xl mb-4 text-sm text-on-surface-variant">
            <Icon name="print" />
            Install OPS Device Service and configure a printer in Settings to auto-print barcode labels.
          </div>
        )}

        {lowCount > 0 && (
          <div className="flex items-center justify-between bg-error-container/30 border border-error/20 p-3 rounded-xl mb-4">
            <p className="text-sm"><span className="font-bold">{lowCount} items</span> are currently low on stock.</p>
            <Icon name="warning" className="text-error" />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter mb-stack-lg">
          {[
            { label: 'Stock Value', value: formatKES(totalValue) },
            { label: 'Low Stock Alert', value: `${lowCount} Items`, color: 'text-primary' },
            { label: 'Total Products', value: products.length },
          ].map((s) => (
            <div key={s.label} className="bg-white p-4 border border-outline-variant rounded-xl">
              <p className="text-label-sm text-on-surface-variant">{s.label}</p>
              <p className={`font-headline-md ${s.color || ''}`}>{s.value}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col lg:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="search"
              placeholder="Search by item or code..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); load(e.target.value.trim()); }}
              className="w-full pl-10 pr-4 py-3 bg-white border border-outline-variant rounded-xl text-sm min-h-[48px]"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="flex-1 lg:flex-none bg-white border border-outline-variant rounded-xl px-4 py-3 text-sm min-h-[48px]"
            >
              {genders.map((g) => (
                <option key={g} value={g}>{g === 'All' ? 'All Genders' : g}</option>
              ))}
            </select>
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="flex-1 lg:flex-none bg-white border border-outline-variant rounded-xl px-4 py-3 text-sm min-h-[48px]"
            >
              {STOCK_FILTERS.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
            {filtersActive && (
              <button
                type="button"
                onClick={() => { setSearch(''); setGender('All'); setStockFilter('all'); load(''); }}
                className="px-4 py-3 border border-outline-variant bg-surface rounded-xl text-sm font-label-lg min-h-[48px] flex items-center gap-1 whitespace-nowrap"
                title="Clear filters"
              >
                <Icon name="close" size={18} /> Clear
              </button>
            )}
          </div>
        </div>

        {error && <p className="text-error text-center py-4">{error}</p>}
        {loading ? <p className="text-center py-8 text-on-surface-variant">Loading...</p> : filtered.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white border border-outline-variant rounded-xl">
            <Icon name="inventory_2" size={40} className="text-on-surface-variant mx-auto mb-3" />
            <p className="font-bold text-on-surface mb-1">No products match</p>
            <p className="text-sm text-on-surface-variant">
              {filtersActive ? 'Try adjusting your search or filters.' : 'Add your first product to get started.'}
            </p>
          </div>
        ) : (
          <>
            <p className="text-label-sm text-on-surface-variant mb-3">
              Showing {filtered.length} of {products.length} product{products.length !== 1 ? 's' : ''}
            </p>
            <div className="hidden md:block bg-white border border-outline-variant rounded-xl overflow-hidden">
              <table className="w-full">
                <thead className="bg-surface-container-low text-label-lg text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3 text-left">Item</th>
                    <th className="px-4 py-3 text-left hidden lg:table-cell">Code</th>
                    <th className="px-4 py-3 text-left">Age</th>
                    <th className="px-4 py-3 text-left hidden xl:table-cell">Gender</th>
                    <th className="px-4 py-3 text-right">Selling Cost</th>
                    <th className="px-4 py-3 text-center">Quantity</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filtered.map((p) => (
                    <tr key={p.id} className="hover:bg-surface-container-low">
                      <td className="px-4 py-5">
                        <div className="flex items-center gap-3">
                          <img
                            src={productImageUrl(p)}
                            alt=""
                            className="w-12 h-14 rounded-lg object-cover border border-outline-variant flex-shrink-0"
                            loading="lazy"
                          />
                          <div>
                            <span className="font-label-lg text-on-surface">{p.description}</span>
                            {p.stock <= 0 && (
                              <span className="ml-2 inline-block bg-error-container text-error px-2 py-0.5 text-[10px] font-bold rounded uppercase">Out of stock</span>
                            )}
                            <br />
                            <span className="text-label-sm text-on-surface-variant">{formatKES(p.price)} initial cost</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-5 text-label-sm hidden lg:table-cell font-mono">{p.code}</td>
                      <td className="px-4 py-5 text-label-sm">{p.years || '—'}</td>
                      <td className="px-4 py-5 text-label-sm hidden xl:table-cell">{p.gender || '—'}</td>
                      <td className="px-4 py-5 text-right font-semibold">{formatKES(productSellPrice(p))}</td>
                      <td className="px-4 py-5 text-center">
                        <span className={`font-bold ${p.stock <= 10 ? 'text-error' : ''}`}>{p.stock}</span>
                      </td>
                      <td className="px-4 py-5 text-right">
                        <button type="button" onClick={() => setDeleteId(p.id)} className="text-error text-label-sm font-bold">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden grid grid-cols-1 gap-4">
              {filtered.map((p) => (
                <div key={p.id} className="relative">
                  <ProductCard product={p} showStock compact />
                  <button type="button" onClick={() => setDeleteId(p.id)} className="absolute top-3 right-3 text-error text-label-sm bg-white/90 px-2 py-1 rounded">Delete</button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <ReceiveStockModal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        products={products}
        onReceived={handleReceived}
      />

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Product">
        <ProductForm onSubmit={handleAdd} onCancel={() => setAddOpen(false)} loading={adding} />
      </Modal>

      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Product">
        <p className="text-on-surface-variant mb-4">Are you sure you want to delete this product? This cannot be undone.</p>
        <div className="flex gap-3">
          <button type="button" onClick={() => setDeleteId(null)} className="flex-1 py-3 border border-outline-variant rounded-xl font-bold text-sm">Cancel</button>
          <button type="button" onClick={handleDelete} className="flex-1 py-3 bg-error text-white rounded-xl font-bold text-sm">Delete</button>
        </div>
      </Modal>
    </Layout>
  );
}
