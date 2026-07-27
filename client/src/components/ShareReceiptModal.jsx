import { useEffect, useState } from 'react';
import Icon from './Icon';
import Modal from './Modal';
import {
  sendReceiptEmail,
  sendReceiptSms,
  sendReceiptWhatsApp,
} from '../utils/receiptShare';

export default function ShareReceiptModal({
  open,
  onClose,
  sale,
  items = [],
  settings = {},
  staffName = 'Staff',
  loyaltyPoints = 0,
  customer = null,
}) {
  const hasClient = Boolean(customer?.name || customer?.id);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setPhone(customer?.phone || '');
    setEmail(customer?.email || '');
    setBusy('');
    setNote('');
    setError('');
  }, [open, customer?.id, customer?.phone, customer?.email, sale?.id]);

  if (!sale) return null;

  const payload = () => ({
    sale,
    items,
    settings,
    staffName,
    loyaltyPoints,
    phone: phone.trim(),
    email: email.trim(),
  });

  const run = async (key, fn) => {
    setBusy(key);
    setError('');
    setNote('');
    try {
      if (key === 'email' && !email.trim()) {
        setError(hasClient
          ? 'This client has no email — enter one to continue'
          : 'Enter an email address for the recipient');
        return;
      }
      if ((key === 'whatsapp' || key === 'sms') && !phone.trim()) {
        setError(hasClient
          ? 'This client has no phone — enter one to continue'
          : 'Enter a phone number for the recipient');
        return;
      }
      const result = await fn(payload());
      if (result?.downloaded) {
        setNote(`PDF downloaded (${result.downloaded}). Attach it in the app that opens.`);
      } else if (result?.method === 'share') {
        setNote('Shared successfully.');
      } else if (result?.method === 'sms') {
        setNote('Opening Messages with receipt text…');
      }
    } catch (err) {
      setError(err.message || 'Could not share receipt');
    } finally {
      setBusy('');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Send Receipt">
      <div className="space-y-4">
        {hasClient ? (
          <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl">
            <p className="text-label-sm text-on-surface-variant uppercase tracking-wide">Recipient client</p>
            <p className="font-bold text-on-surface mt-0.5">{customer.name}</p>
            <p className="text-sm text-on-surface-variant mt-1">
              {[customer.phone, customer.email].filter(Boolean).join(' · ')
                || 'No phone or email on file — enter below'}
            </p>
          </div>
        ) : (
          <div className="p-3 bg-surface-container-low border border-outline-variant rounded-xl">
            <p className="text-sm text-on-surface-variant">
              No client was attached to this sale. Enter the recipient details manually.
            </p>
          </div>
        )}

        <p className="text-sm text-on-surface-variant">
          Email &amp; WhatsApp send a PDF. SMS sends receipt text. Uses your device apps (no server send).
        </p>

        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Phone (WhatsApp / SMS)</label>
          <input
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={hasClient ? 'Add or edit phone' : '+2547…'}
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm min-h-[48px]"
          />
        </div>
        <div>
          <label className="block text-label-lg text-on-surface-variant mb-1">Email</label>
          <input
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={hasClient ? 'Add or edit email' : 'customer@email.com'}
            className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm min-h-[48px]"
          />
        </div>

        {error && <p className="text-error text-sm">{error}</p>}
        {note && <p className="text-tertiary text-sm font-medium">{note}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => run('email', sendReceiptEmail)}
            className="flex items-center justify-center gap-2 py-3 border border-outline-variant rounded-xl font-bold text-sm min-h-[48px] disabled:opacity-50"
          >
            <Icon name="mail" size={18} />
            {busy === 'email' ? '…' : 'Email PDF'}
          </button>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => run('whatsapp', sendReceiptWhatsApp)}
            className="flex items-center justify-center gap-2 py-3 bg-tertiary text-white rounded-xl font-bold text-sm min-h-[48px] disabled:opacity-50"
          >
            <Icon name="chat" size={18} />
            {busy === 'whatsapp' ? '…' : 'WhatsApp PDF'}
          </button>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => run('sms', async (p) => sendReceiptSms(p))}
            className="flex items-center justify-center gap-2 py-3 border border-outline-variant rounded-xl font-bold text-sm min-h-[48px] disabled:opacity-50"
          >
            <Icon name="sms" size={18} />
            {busy === 'sms' ? '…' : 'SMS Text'}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 border border-outline-variant rounded-xl font-bold text-sm min-h-[48px]"
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
