import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import Icon from '../components/Icon';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'go'];

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState('pin');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activePin = step === 'pin' ? pin : confirm;

  const handleKey = (key) => {
    if (key === 'Clear') {
      if (step === 'pin') setPin('');
      else setConfirm('');
      setError('');
      return;
    }
    if (key === 'go') {
      if (step === 'pin') {
        if (pin.length < 4) { setError('PIN must be at least 4 digits'); return; }
        setStep('confirm');
        setError('');
        return;
      }
      submit();
      return;
    }
    if (activePin.length < 4) {
      const next = activePin + key;
      if (step === 'pin') setPin(next);
      else setConfirm(next);
      setError('');
    }
  };

  const submit = async () => {
    if (confirm !== pin) {
      setError('PINs do not match');
      setConfirm('');
      return;
    }
    if (!token) {
      setError('Invalid reset link');
      return;
    }
    setSubmitting(true);
    try {
      await api.resetPassword(token, pin);
      setDone(true);
    } catch (err) {
      setError(err.message);
      setConfirm('');
      setStep('pin');
      setPin('');
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <p className="text-error">Invalid reset link. <Link to="/forgot-password" className="text-primary">Request a new one</Link></p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center py-stack-lg bg-background px-container-margin-mobile">
      <div className="bg-surface-container-lowest border border-outline-variant p-stack-lg rounded-xl w-full max-w-[420px] shadow-sm">
        <h1 className="font-headline-sm text-on-surface mb-2 text-center">Set new PIN</h1>
        <p className="text-sm text-on-surface-variant text-center mb-6">
          {step === 'pin' ? 'Enter your new 4-digit PIN' : 'Confirm your new PIN'}
        </p>

        {done ? (
          <div className="text-center space-y-4">
            <Icon name="check_circle" className="text-tertiary text-5xl mx-auto" />
            <p className="text-on-surface-variant text-sm">PIN updated. You can sign in now.</p>
            <Link to="/" className="inline-block py-3 px-6 bg-primary text-on-primary rounded-xl font-bold">Sign in</Link>
          </div>
        ) : (
          <>
            <div className="flex gap-stack-md justify-center mb-stack-lg">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`w-3.5 h-3.5 rounded-full border-2 ${i < activePin.length ? 'bg-primary border-primary' : 'border-outline/40'}`} />
              ))}
            </div>
            {error && <p className="text-error text-sm text-center mb-4">{error}</p>}
            <div className="grid grid-cols-3 gap-3 max-w-[320px] mx-auto">
              {KEYPAD.map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleKey(key)}
                  className={`h-14 flex items-center justify-center font-headline-md border border-outline-variant rounded-xl hover:bg-surface-container active:scale-95 ${
                    key === 'go' ? 'bg-primary text-on-primary border-primary' : ''
                  } ${key === 'Clear' ? 'text-error text-label-lg' : ''}`}
                >
                  {key === 'go' ? <Icon name="arrow_forward" /> : key}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
