import { useMemo, useState } from 'react';
import { api } from '../api';
import Modal from './Modal';
import Icon from './Icon';

export default function ReceiveStockModal({ open, onClose, products, onReceived }) {
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const available = useMemo(() => {
    const picked = new Set(lines.map((l) => l.product_id));
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (picked.has(p.id)) return false;
      if (!q) return true;
      return (
        p.description?.toLowerCase().includes(q)
        || p.code?.toLowerCase().includes(q)
      );
    });
  }, [products, lines, search]);

  const addProduct = (product) => {
    setLines((prev) => [...prev, { product_id: product.id, product, quantity: 1 }]);
    setSearch('');
  };

  const updateQty = (productId, raw) => {
    // Allow clearing the field so users can type a new number (e.g. replace 1 with 25).
    if (raw === '' || raw === null || raw === undefined) {
      setLines((prev) => prev.map((l) => (l.product_id === productId ? { ...l, quantity: '' } : l)));
      return;
    }
    const parsed = parseInt(String(raw).replace(/[^\d]/g, ''), 10);
    if (Number.isNaN(parsed)) return;
    setLines((prev) => prev.map((l) => (l.product_id === productId ? { ...l, quantity: parsed } : l)));
  };

  const commitQty = (productId) => {
    setLines((prev) => prev.map((l) => {
      if (l.product_id !== productId) return l;
      const qty = Math.max(1, parseInt(l.quantity, 10) || 1);
      return { ...l, quantity: qty };
    }));
  };

  const removeLine = (productId) => {
    setLines((prev) => prev.filter((l) => l.product_id !== productId));
  };

  const handleClose = () => {
    setLines([]);
    setSearch('');
    setError('');
    onClose();
  };

  const lineQty = (line) => Math.max(0, parseInt(line.quantity, 10) || 0);
  const totalUnits = lines.reduce((s, l) => s + lineQty(l), 0);

  const handleSubmit = async () => {
    if (!lines.length) {
      setError('Select at least one product');
      return;
    }
    const items = lines.map((l) => ({
      product_id: l.product_id,
      quantity: Math.max(1, parseInt(l.quantity, 10) || 1),
    }));
    if (items.some((i) => i.quantity < 1)) {
      setError('Each product needs a quantity of at least 1');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.receiveStock({ items });
      handleClose();
      onReceived?.(res.received || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Receive Stock">
      <p className="text-sm text-on-surface-variant mb-4">
        Search and select products, then enter quantities received.
      </p>

      {lines.length > 0 && (
        <div className="space-y-2 mb-4 max-h-48 overflow-y-auto">
          {lines.map((line) => (
            <div key={line.product_id} className="flex items-center gap-3 p-3 bg-surface-container-low rounded-xl border border-outline-variant">
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm truncate">{line.product.description}</p>
                <p className="text-xs text-on-surface-variant font-mono">{line.product.code}</p>
              </div>
              <input
                type="number"
                min="1"
                inputMode="numeric"
                value={line.quantity}
                onChange={(e) => updateQty(line.product_id, e.target.value)}
                onBlur={() => commitQty(line.product_id)}
                onFocus={(e) => e.target.select()}
                className="w-20 px-2 py-2 border border-outline-variant rounded-lg text-center text-sm min-h-[40px]"
              />
              <button type="button" onClick={() => removeLine(line.product_id)} className="text-error p-1" aria-label="Remove">
                <Icon name="close" size={18} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="relative mb-2">
        <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        <input
          type="search"
          placeholder="Search product to add..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-white border border-outline-variant rounded-xl text-sm"
        />
      </div>

      <div className="max-h-40 overflow-y-auto border border-outline-variant rounded-xl mb-4 divide-y divide-outline-variant">
        {available.length === 0 ? (
          <p className="p-4 text-sm text-on-surface-variant text-center">No matching products</p>
        ) : (
          available.slice(0, 8).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => addProduct(p)}
              className="w-full text-left px-4 py-3 hover:bg-surface-container-low flex justify-between items-center gap-2"
            >
              <span>
                <span className="font-medium text-sm block">{p.description}</span>
                <span className="text-xs text-on-surface-variant font-mono">{p.code} · SOH {p.stock}</span>
              </span>
              <Icon name="add" className="text-primary shrink-0" />
            </button>
          ))
        )}
      </div>

      {error && <p className="text-error text-sm mb-3">{error}</p>}

      <div className="flex gap-3">
        <button type="button" onClick={handleClose} className="flex-1 py-3 border border-outline-variant rounded-xl font-bold text-sm">
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting || !lines.length}
          className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold text-sm disabled:opacity-50"
        >
          {submitting ? 'Receiving...' : `Receive (${totalUnits} units)`}
        </button>
      </div>
    </Modal>
  );
}
