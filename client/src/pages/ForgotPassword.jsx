import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import Icon from '../components/Icon';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [enabled, setEnabled] = useState(null);

  useEffect(() => {
    api.getPasswordResetStatus()
      .then((res) => setEnabled(!!res.enabled))
      .catch(() => setEnabled(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (enabled === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!enabled) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center py-stack-lg bg-background px-container-margin-mobile">
        <div className="bg-surface-container-lowest border border-outline-variant p-stack-lg rounded-xl w-full max-w-md shadow-sm text-center space-y-4">
          <Icon name="info" className="text-on-surface-variant text-4xl mx-auto" />
          <h1 className="font-headline-sm text-on-surface">PIN reset not available</h1>
          <p className="text-sm text-on-surface-variant">
            Email PIN reset is not enabled. Ask a manager to turn it on in Settings → PIN Reset, or contact them to reset your PIN.
          </p>
          <Link to="/" className="inline-block text-primary font-bold text-sm">Back to sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center py-stack-lg bg-background px-container-margin-mobile">
      <div className="bg-surface-container-lowest border border-outline-variant p-stack-lg rounded-xl w-full max-w-md shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center">
            <Icon name="lock_reset" className="text-white text-xl" />
          </div>
          <div>
            <h1 className="font-headline-sm text-on-surface">Reset PIN</h1>
            <p className="text-sm text-on-surface-variant">We&apos;ll email a reset link to your staff email</p>
          </div>
        </div>

        {sent ? (
          <div className="text-center space-y-4">
            <p className="text-on-surface-variant text-sm">
              If that email is registered, a reset link has been sent. Check your inbox.
            </p>
            <Link to="/" className="inline-block text-primary font-bold text-sm">Back to sign in</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="text-label-sm text-on-surface-variant">Staff email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full mt-1 px-4 py-3 border border-outline-variant rounded-xl"
                placeholder="you@kidscollection.co.ke"
              />
            </label>
            {error && <p className="text-error text-sm">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-primary text-on-primary rounded-xl font-bold disabled:opacity-50"
            >
              {submitting ? 'Sending...' : 'Send reset link'}
            </button>
            <Link to="/" className="block text-center text-sm text-on-surface-variant hover:text-primary">
              Back to sign in
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
