import { useEffect, useState } from 'react';

const empty = { name: '', phone: '', email: '' };

export default function CustomerForm({
  onSubmit,
  onCancel,
  loading,
  initialValues = null,
  submitLabel = 'Add Customer',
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
    if (!form.name.trim()) { setError('Customer name is required'); return; }
    await onSubmit({
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
    });
    if (!initialValues) setForm(empty);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-error text-sm">{error}</p>}
      <div>
        <label className="block text-label-lg text-on-surface-variant mb-1">Full Name</label>
        <input
          required
          autoFocus
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm min-h-[48px]"
        />
      </div>
      <div>
        <label className="block text-label-lg text-on-surface-variant mb-1">Phone</label>
        <input
          type="tel"
          inputMode="tel"
          placeholder="+254..."
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm min-h-[48px]"
        />
      </div>
      <div>
        <label className="block text-label-lg text-on-surface-variant mb-1">Email</label>
        <input
          type="email"
          inputMode="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm min-h-[48px]"
        />
      </div>
      <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 py-3 border border-outline-variant rounded-xl font-bold text-sm min-h-[48px]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className="flex-1 py-3 bg-primary text-white rounded-xl font-bold text-sm disabled:opacity-50 min-h-[48px]"
        >
          {loading ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
