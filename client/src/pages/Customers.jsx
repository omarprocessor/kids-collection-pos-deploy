import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { formatKES, loyaltyBadge } from '../utils/helpers';
import { useCart } from '../contexts/CartContext';
import Layout from '../components/Layout';
import Modal from '../components/Modal';
import CustomerForm from '../components/CustomerForm';
import Icon from '../components/Icon';

export default function Customers() {
  const navigate = useNavigate();
  const { setSelectedCustomer } = useCart();
  const [customers, setCustomers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('name');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attached, setAttached] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.getCustomers({ sort, q: search });
      setCustomers(res.customers || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [sort, search]);

  useEffect(() => { load(); }, [load]);

  // Keep detail panel in sync after edits
  useEffect(() => {
    if (!selected) return;
    const fresh = customers.find((c) => c.id === selected.id);
    if (fresh) setSelected(fresh);
    else setSelected(null);
  }, [customers, selected?.id]);

  const handleAdd = async (data) => {
    setSaving(true);
    setError('');
    try {
      const res = await api.createCustomer(data);
      setAddOpen(false);
      await load();
      if (res.customer) setSelected(res.customer);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (data) => {
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      const res = await api.updateCustomer(selected.id, data);
      setEditOpen(false);
      await load();
      if (res.customer) setSelected(res.customer);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      await api.deleteCustomer(selected.id);
      setDeleteOpen(false);
      setSelected(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const attachToSale = (c) => {
    setSelectedCustomer(c);
    setAttached(c.name);
    setTimeout(() => navigate('/pos'), 800);
  };

  const closeDetail = () => {
    setSelected(null);
    setEditOpen(false);
    setDeleteOpen(false);
  };

  return (
    <Layout>
      <div className="p-gutter lg:px-container-margin-desktop lg:py-8 relative max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-stack-lg">
          <div className="min-w-0">
            <h1 className="font-headline-lg text-on-surface text-[28px] sm:text-[32px]">Clients</h1>
            <p className="text-on-surface-variant text-sm">{customers.length} client{customers.length !== 1 ? 's' : ''}</p>
          </div>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="flex items-center justify-center gap-2 px-5 py-3 bg-primary text-on-primary rounded-xl font-label-lg min-h-[48px] w-full sm:w-auto shrink-0"
          >
            <Icon name="person_add" /> Add Client
          </button>
        </div>

        {attached && (
          <div className="mb-4 p-3 bg-tertiary-fixed/30 border border-tertiary/20 rounded-xl text-sm font-bold text-tertiary">
            {attached} attached to next sale — redirecting...
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 bg-error-container/30 border border-error/20 rounded-xl text-sm text-error font-medium">
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="search"
              enterKeyHint="search"
              placeholder="Search by name, phone, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-3 bg-white border border-outline-variant rounded-xl text-sm min-h-[48px]"
            />
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="bg-white border border-outline-variant rounded-xl px-4 py-3 text-sm min-h-[48px] w-full sm:w-auto"
          >
            <option value="name">Sort by Name</option>
            <option value="spent">Sort by Spend</option>
            <option value="visits">Sort by Visits</option>
            <option value="points">Sort by Points</option>
          </select>
        </div>

        {loading ? (
          <p className="text-center py-8 text-on-surface-variant">Loading...</p>
        ) : customers.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white border border-outline-variant rounded-xl">
            <Icon name="groups" size={40} className="text-on-surface-variant mx-auto mb-3" />
            <p className="font-bold text-on-surface mb-1">No clients yet</p>
            <p className="text-sm text-on-surface-variant mb-4">
              {search ? 'Try a different search.' : 'Add your first client to track loyalty and sales.'}
            </p>
            {!search && (
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-3 bg-primary text-white rounded-xl font-bold text-sm min-h-[48px]"
              >
                <Icon name="person_add" /> Add Client
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop / tablet table */}
            <div className="hidden md:block bg-white border border-outline-variant rounded-xl overflow-hidden overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="bg-surface-container-low text-label-lg text-on-surface-variant">
                  <tr>
                    <th className="px-4 lg:px-6 py-3 text-left">Client</th>
                    <th className="px-4 lg:px-6 py-3 text-left">Phone</th>
                    <th className="px-4 lg:px-6 py-3 text-left hidden lg:table-cell">Email</th>
                    <th className="px-4 lg:px-6 py-3 text-left">Spent</th>
                    <th className="px-4 lg:px-6 py-3 text-left hidden xl:table-cell">Visits</th>
                    <th className="px-4 lg:px-6 py-3 text-left">Loyalty</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {customers.map((c) => {
                    const badge = loyaltyBadge(c.loyalty_points);
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelected(c)}
                        className={`hover:bg-primary/5 cursor-pointer transition-colors ${
                          selected?.id === c.id ? 'bg-primary/5 ring-1 ring-inset ring-primary/20' : ''
                        }`}
                      >
                        <td className="px-4 lg:px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center font-bold text-primary shrink-0">
                              {(c.name || '?')[0]}
                            </div>
                            <span className="text-sm font-semibold">{c.name}</span>
                          </div>
                        </td>
                        <td className="px-4 lg:px-6 py-4 text-sm whitespace-nowrap">{c.phone || '—'}</td>
                        <td className="px-4 lg:px-6 py-4 text-sm text-on-surface-variant hidden lg:table-cell truncate max-w-[180px]">
                          {c.email || '—'}
                        </td>
                        <td className="px-4 lg:px-6 py-4 text-sm font-medium whitespace-nowrap">{formatKES(c.total_spent)}</td>
                        <td className="px-4 lg:px-6 py-4 text-sm text-on-surface-variant hidden xl:table-cell">
                          {c.visits} visits
                        </td>
                        <td className="px-4 lg:px-6 py-4">
                          <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                            {badge.label} ({c.loyalty_points} pts)
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Edit"
                              onClick={() => { setSelected(c); setEditOpen(true); }}
                              className="p-2 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-primary min-h-[40px] min-w-[40px]"
                            >
                              <Icon name="edit" size={18} />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              onClick={() => { setSelected(c); setDeleteOpen(true); }}
                              className="p-2 rounded-lg hover:bg-error-container/40 text-on-surface-variant hover:text-error min-h-[40px] min-w-[40px]"
                            >
                              <Icon name="delete" size={18} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden space-y-3 pb-4">
              {customers.map((c) => {
                const badge = loyaltyBadge(c.loyalty_points);
                return (
                  <div
                    key={c.id}
                    className={`bg-white border border-outline-variant rounded-xl p-4 ${
                      selected?.id === c.id ? 'border-primary ring-1 ring-primary/30' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelected(c)}
                      className="w-full text-left"
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-full bg-primary-container flex items-center justify-center font-bold text-primary shrink-0">
                            {(c.name || '?')[0]}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold truncate">{c.name}</h3>
                            <p className="text-sm text-on-surface-variant truncate">{c.phone || c.email || 'No contact'}</p>
                          </div>
                        </div>
                        <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex justify-between mt-3 text-sm">
                        <span className="text-on-surface-variant">{c.visits} visits · {c.loyalty_points} pts</span>
                        <span className="font-bold text-primary">{formatKES(c.total_spent)}</span>
                      </div>
                    </button>
                    <div className="flex gap-2 mt-3 pt-3 border-t border-outline-variant/60">
                      <button
                        type="button"
                        onClick={() => { setSelected(c); setEditOpen(true); }}
                        className="flex-1 py-2.5 border border-outline-variant rounded-xl text-sm font-bold min-h-[44px] flex items-center justify-center gap-1"
                      >
                        <Icon name="edit" size={16} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => { setSelected(c); setDeleteOpen(true); }}
                        className="flex-1 py-2.5 border border-error/30 text-error rounded-xl text-sm font-bold min-h-[44px] flex items-center justify-center gap-1"
                      >
                        <Icon name="delete" size={16} /> Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(c)}
                        className="px-3 py-2.5 bg-surface-container rounded-xl text-sm font-bold min-h-[44px]"
                        aria-label="View details"
                      >
                        <Icon name="chevron_right" size={18} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Detail drawer + mobile backdrop */}
      {selected && (
        <div
          className="fixed inset-0 bg-black/40 z-[60] lg:bg-transparent lg:pointer-events-none"
          onClick={closeDetail}
          aria-hidden
        />
      )}
      <div
        className={`fixed top-0 right-0 h-full w-full sm:max-w-md bg-white border-l border-outline-variant z-[70] shadow-xl transition-transform duration-200 overflow-y-auto ${
          selected ? 'translate-x-0' : 'translate-x-full pointer-events-none'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Client details"
      >
        {selected && (
          <>
            <div className="p-4 sm:p-6 border-b border-outline-variant flex justify-between items-center sticky top-0 bg-white z-10 gap-3">
              <h3 className="font-headline-sm truncate">Client Details</h3>
              <button type="button" onClick={closeDetail} className="p-2 rounded-lg hover:bg-surface-container min-h-[44px] min-w-[44px] flex items-center justify-center">
                <Icon name="close" />
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-5 pb-28 sm:pb-6">
              <div className="text-center">
                <div className="w-20 h-20 rounded-full bg-primary-container flex items-center justify-center text-2xl font-bold text-primary mx-auto">
                  {(selected.name || '?')[0]}
                </div>
                <h2 className="font-headline-sm mt-3 break-words">{selected.name}</h2>
                <p className="text-sm text-on-surface-variant break-all">
                  {[selected.phone, selected.email].filter(Boolean).join(' · ') || 'No contact info'}
                </p>
                <span className={`inline-block mt-2 px-3 py-1 rounded-full text-[10px] font-bold border ${loyaltyBadge(selected.loyalty_points).cls}`}>
                  {loyaltyBadge(selected.loyalty_points).label} · {selected.loyalty_points} pts
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Total Spent', value: formatKES(selected.total_spent) },
                  { label: 'Loyalty Points', value: `${selected.loyalty_points} pts` },
                  { label: 'Visits', value: selected.visits },
                  { label: 'Member Since', value: (selected.created_at || '').split(' ')[0] || '—' },
                ].map((s) => (
                  <div key={s.label} className="bg-surface-container-low p-4 rounded-xl text-center">
                    <p className="text-label-sm text-on-surface-variant">{s.label}</p>
                    <p className="font-bold text-primary break-words">{s.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {selected.phone && (
                  <a href={`tel:${selected.phone}`} className="flex-1 min-w-[30%] py-3 border border-outline-variant rounded-xl text-center text-sm font-bold min-h-[48px] flex items-center justify-center gap-1">
                    <Icon name="call" size={16} /> Call
                  </a>
                )}
                {selected.phone && (
                  <a href={`sms:${selected.phone}`} className="flex-1 min-w-[30%] py-3 border border-outline-variant rounded-xl text-center text-sm font-bold min-h-[48px] flex items-center justify-center">
                    SMS
                  </a>
                )}
                {selected.email && (
                  <a href={`mailto:${selected.email}`} className="flex-1 min-w-[30%] py-3 border border-outline-variant rounded-xl text-center text-sm font-bold min-h-[48px] flex items-center justify-center gap-1">
                    <Icon name="mail" size={16} /> Email
                  </a>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="py-3 border border-outline-variant rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2"
                >
                  <Icon name="edit" size={18} /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="py-3 border border-error/30 text-error rounded-xl font-bold text-sm min-h-[48px] flex items-center justify-center gap-2"
                >
                  <Icon name="delete" size={18} /> Delete
                </button>
              </div>

              <button
                type="button"
                onClick={() => attachToSale(selected)}
                className="w-full py-3.5 bg-primary text-white rounded-xl font-bold min-h-[52px]"
              >
                Use for Next Sale
              </button>
            </div>
          </>
        )}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Client">
        <CustomerForm
          onSubmit={handleAdd}
          onCancel={() => setAddOpen(false)}
          loading={saving}
          submitLabel="Add Client"
        />
      </Modal>

      <Modal open={editOpen && !!selected} onClose={() => setEditOpen(false)} title="Edit Client">
        {selected && (
          <CustomerForm
            key={selected.id}
            initialValues={{
              name: selected.name || '',
              phone: selected.phone || '',
              email: selected.email || '',
            }}
            onSubmit={handleEdit}
            onCancel={() => setEditOpen(false)}
            loading={saving}
            submitLabel="Save Changes"
          />
        )}
      </Modal>

      <Modal open={deleteOpen && !!selected} onClose={() => setDeleteOpen(false)} title="Delete Client">
        {selected && (
          <div className="space-y-4">
            <p className="text-on-surface-variant text-sm">
              Delete <span className="font-bold text-on-surface">{selected.name}</span>? Past sales stay in history; this client will be removed from the list.
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="flex-1 py-3 border border-outline-variant rounded-xl font-bold text-sm min-h-[48px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="flex-1 py-3 bg-error text-white rounded-xl font-bold text-sm disabled:opacity-50 min-h-[48px]"
              >
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  );
}
