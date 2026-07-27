import { useEffect, useState } from 'react';
import { api } from '../api';
import Modal from './Modal';
import Icon from './Icon';

export default function CustomerPicker({ open, onClose, onSelect }) {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError('');
    api.getCustomers({ sort: 'name', q: search })
      .then((res) => setCustomers(res.customers || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [open, search]);

  return (
    <Modal open={open} onClose={onClose} title="Attach Customer">
      <input
        type="search"
        placeholder="Search customers..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full mb-4 bg-white border border-outline-variant rounded-xl p-3 text-sm"
      />
      {loading && <p className="text-on-surface-variant text-center py-4">Loading...</p>}
      {error && <p className="text-error text-center py-4">{error}</p>}
      {!loading && !error && (
        <div className="space-y-2 max-h-64 overflow-y-auto thin-scrollbar">
          {customers.length === 0 ? (
            <p className="text-on-surface-variant text-center py-4">No customers found</p>
          ) : (
            customers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => { onSelect(c); onClose(); }}
                className="w-full flex items-center gap-3 p-3 rounded-xl border border-outline-variant hover:border-primary/50 hover:bg-primary/5 transition-all text-left"
              >
                <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center font-bold text-primary">
                  {c.name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate">{c.name}</p>
                  <p className="text-label-sm text-on-surface-variant">{c.phone || c.email || '—'}</p>
                </div>
                <Icon name="chevron_right" className="text-on-surface-variant" />
              </button>
            ))
          )}
        </div>
      )}
    </Modal>
  );
}
