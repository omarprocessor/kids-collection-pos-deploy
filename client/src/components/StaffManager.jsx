import { useEffect, useState } from 'react';
import { api } from '../api';
import Modal from './Modal';
import Icon from './Icon';

const ROLES = [
  { value: 'manager', label: 'Manager', desc: 'Full access including staff & settings' },
  { value: 'cashier', label: 'Cashier', desc: 'POS, customers & sales' },
  { value: 'stock', label: 'Stock', desc: 'Inventory & POS' },
];

const EMPTY = { name: '', email: '', role: 'cashier', pin: '', avatar_url: '' };

export default function StaffManager() {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await api.getStaff();
      setStaff(res.staff || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormOpen(true);
  };

  const openEdit = (member) => {
    setEditing(member);
    setForm({
      name: member.name,
      email: member.email || '',
      role: member.role_key || member.role?.toLowerCase() || 'cashier',
      pin: '',
      avatar_url: member.avatar_url || '',
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim() || null,
        role: form.role,
        avatar_url: form.avatar_url || null,
      };
      if (form.pin) payload.pin = form.pin;

      if (editing) {
        await api.updateStaff(editing.id, payload);
      } else {
        if (!form.pin || form.pin.length < 4) {
          setError('PIN must be at least 4 digits for new staff');
          setSaving(false);
          return;
        }
        await api.createStaff({ ...payload, pin: form.pin });
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (member) => {
    if (!window.confirm(`Deactivate ${member.name}?`)) return;
    try {
      await api.deactivateStaff(member.id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <p className="text-on-surface-variant">Loading staff...</p>;

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-on-surface-variant">
          Manage staff accounts, roles, and PIN reset emails.
        </p>
        <button type="button" onClick={openCreate} className="flex items-center gap-2 px-4 py-2 bg-primary text-on-primary rounded-xl font-label-lg min-h-[44px]">
          <Icon name="person_add" /> Add Staff
        </button>
      </div>

      {error && <p className="text-error text-sm">{error}</p>}

      {staff.map((s) => (
        <div key={s.id} className="flex items-center justify-between p-4 bg-white border border-outline-variant rounded-xl gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-primary-container flex items-center justify-center font-bold text-primary shrink-0">
              {s.name[0]}
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm truncate">{s.name}</p>
              <p className="text-xs text-on-surface-variant">{s.role} {s.email ? `· ${s.email}` : ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${s.active ? 'bg-tertiary-fixed/30 text-tertiary' : 'bg-error-container text-error'}`}>
              {s.active ? 'Active' : 'Inactive'}
            </span>
            {s.active && (
              <>
                <button type="button" onClick={() => openEdit(s)} className="p-2 text-primary" aria-label="Edit">
                  <Icon name="edit" size={18} />
                </button>
                <button type="button" onClick={() => handleDeactivate(s)} className="p-2 text-error" aria-label="Deactivate">
                  <Icon name="person_off" size={18} />
                </button>
              </>
            )}
          </div>
        </div>
      ))}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Staff' : 'Add Staff'}>
        <div className="space-y-4">
          <label className="block">
            <span className="text-label-sm text-on-surface-variant">Name</span>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full mt-1 px-4 py-3 border border-outline-variant rounded-xl"
            />
          </label>
          <label className="block">
            <span className="text-label-sm text-on-surface-variant">Email (for PIN reset)</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full mt-1 px-4 py-3 border border-outline-variant rounded-xl"
              placeholder="staff@example.com"
            />
          </label>
          <label className="block">
            <span className="text-label-sm text-on-surface-variant">Role</span>
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              className="w-full mt-1 px-4 py-3 border border-outline-variant rounded-xl bg-white"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label} — {r.desc}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-label-sm text-on-surface-variant">
              PIN {editing ? '(leave blank to keep current)' : ''}
            </span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={form.pin}
              onChange={(e) => setForm((f) => ({ ...f, pin: e.target.value.replace(/\D/g, '') }))}
              className="w-full mt-1 px-4 py-3 border border-outline-variant rounded-xl"
              placeholder={editing ? '••••' : '4+ digits'}
            />
          </label>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="flex-1 py-3 border border-outline-variant rounded-xl font-bold text-sm">
              Cancel
            </button>
            <button type="button" onClick={handleSave} disabled={saving} className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold text-sm disabled:opacity-50">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
