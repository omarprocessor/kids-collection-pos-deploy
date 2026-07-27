import { useEffect, useState } from 'react';

const empty = {
  code: '',
  description: '',
  years: '',
  gender: 'Unisex',
  price: '',
  shipping_price: '0',
  sell_price: '',
  stock: '1',
};

const GENDERS = ['Boy', 'Girl', 'Boys', 'Girls', 'Unisex', 'Newborn'];

export default function ProductForm({
  onSubmit,
  onCancel,
  loading,
  initialValues = null,
}) {
  const [form, setForm] = useState(() => ({ ...empty, ...(initialValues || {}) }));
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({ ...empty, ...(initialValues || {}) });
    setError('');
  }, [initialValues]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.description.trim()) { setError('Item name is required'); return; }
    const price = parseFloat(form.price);
    const shippingPrice = parseFloat(form.shipping_price) || 0;
    const sellPrice = form.sell_price ? parseFloat(form.sell_price) : price;
    const stock = parseInt(form.stock, 10);
    if (!price || price < 0) { setError('Enter a valid initial cost'); return; }
    if (!sellPrice || sellPrice < 0) { setError('Enter a valid selling cost'); return; }
    if (isNaN(stock) || stock < 0) { setError('Enter a valid quantity'); return; }
    await onSubmit({
      code: form.code.trim() || undefined,
      description: form.description.trim(),
      years: form.years.trim(),
      gender: form.gender,
      price,
      shipping_price: shippingPrice,
      sell_price: sellPrice,
      stock,
    });
    setForm({ ...empty });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-error text-sm">{error}</p>}
      {initialValues?.code && (
        <p className="text-sm text-primary bg-primary/5 border border-primary/20 rounded-xl px-3 py-2">
          Scanned code ready — fill in the rest to add this product.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Code</label>
          <input
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            placeholder="Auto-generated"
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm font-mono"
            autoFocus={!initialValues?.code}
          />
        </div>
        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Quantity</label>
          <input
            required
            type="number"
            min="0"
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
            autoFocus={Boolean(initialValues?.code)}
          />
        </div>
      </div>
      <div>
        <label className="block text-label-lg text-on-surface-variant mb-1">Item</label>
        <input
          required
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="e.g. 3 piece K set"
          className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Age</label>
          <input
            value={form.years}
            onChange={(e) => setForm({ ...form, years: e.target.value })}
            placeholder="e.g. 5 years"
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Gender</label>
          <select
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
          >
            {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Initial Cost (KES)</label>
          <input
            required
            type="number"
            min="0"
            step="1"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
          />
        </div>
        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Selling Cost (KES)</label>
          <input
            type="number"
            min="0"
            step="1"
            value={form.sell_price}
            onChange={(e) => setForm({ ...form, sell_price: e.target.value })}
            placeholder="Same as initial cost"
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
          />
        </div>
      </div>
      <div className="flex gap-3 pt-2">
        <button type="button" onClick={onCancel} className="flex-1 py-3 border border-outline-variant rounded-xl font-bold text-sm">Cancel</button>
        <button type="submit" disabled={loading} className="flex-1 py-3 bg-primary text-white rounded-xl font-bold text-sm disabled:opacity-50">
          {loading ? 'Adding...' : 'Add Product'}
        </button>
      </div>
    </form>
  );
}
