import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { api } from '../api';
import { defaultRouteForStaff } from '../utils/permissions';
import Icon from '../components/Icon';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'go'];

export default function Login() {
  const navigate = useNavigate();
  const { login, staff, isAuthenticated, loading } = useAuth();
  const [staffList, setStaffList] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(new Date());
  const [passwordResetEnabled, setPasswordResetEnabled] = useState(false);
  const [serverOnline, setServerOnline] = useState(true);
  const [loadingStaff, setLoadingStaff] = useState(true);

  const loadStaff = async () => {
    setLoadingStaff(true);
    setError('');
    try {
      const res = await api.getStaffLogin();
      const list = res.staff || [];
      setStaffList(list);
      setSelectedStaffId((prev) => prev ?? (list[0]?.id ?? null));
      setServerOnline(true);
    } catch {
      setStaffList([]);
      setServerOnline(false);
      setError('Cannot reach the POS server. Run npm run dev (or npm start) and refresh.');
    } finally {
      setLoadingStaff(false);
    }
  };

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    loadStaff();
    api.getPasswordResetStatus()
      .then((res) => setPasswordResetEnabled(!!res.enabled))
      .catch(() => setPasswordResetEnabled(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={defaultRouteForStaff(staff)} replace />;
  }

  const handleKey = async (key) => {
    if (key === 'Clear') {
      setPin('');
      setError('');
      return;
    }
    if (key === 'go') {
      await attemptLogin();
      return;
    }
    if (pin.length < 4) {
      const next = pin + key;
      setPin(next);
      setError('');
      if (next.length === 4) setTimeout(() => attemptLogin(next), 300);
    }
  };

  const attemptLogin = async (pinValue = pin) => {
    if (!serverOnline || !staffList.length) {
      setError('POS server is offline or no staff accounts loaded.');
      setShake(true);
      setTimeout(() => setShake(false), 500);
      return;
    }
    if (pinValue.length < 4 || !selectedStaffId) {
      setShake(true);
      setError('Enter your 4-digit PIN.');
      setTimeout(() => setShake(false), 500);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await login(pinValue, selectedStaffId);
      navigate(defaultRouteForStaff(result.staff), { replace: true });
    } catch (err) {
      setShake(true);
      setError(err.message || 'Invalid PIN');
      setPin('');
      setTimeout(() => setShake(false), 500);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center py-stack-lg bg-background">
      <header className="w-full max-w-4xl px-container-margin-mobile flex flex-col items-center mb-stack-lg">
        <div className="flex flex-col items-center gap-2 mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center shadow-sm">
            <Icon name="child_care" className="text-white text-3xl" />
          </div>
          <div className="text-center">
            <h1 className="font-headline-lg text-headline-lg text-on-surface font-extrabold tracking-tight">Kids Collection</h1>
            <p className="font-label-lg text-label-lg text-outline uppercase tracking-[0.2em]">Boutique POS</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-outline">
          <span className="font-label-lg uppercase">{now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
          <span className="w-1 h-1 bg-outline/30 rounded-full" />
          <span className="font-label-lg">{now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </header>

      <main className="w-full flex-1 flex items-center justify-center px-container-margin-mobile">
        <div className="bg-surface-container-lowest border border-outline-variant p-stack-lg rounded-xl flex flex-col items-center w-full max-w-[420px] shadow-sm">
          <h2 className="font-headline-sm text-headline-sm text-on-surface mb-stack-lg">Sign In</h2>

          {!serverOnline && (
            <div className="w-full mb-4 p-3 rounded-xl bg-error-container/30 border border-error/20 text-sm text-error text-center space-y-2">
              <p>{error || 'POS server is not running.'}</p>
              <button type="button" onClick={loadStaff} className="text-primary font-bold underline">
                Retry connection
              </button>
            </div>
          )}

          {loadingStaff ? (
            <p className="text-on-surface-variant text-sm mb-stack-lg">Loading staff...</p>
          ) : staffList.length === 0 && serverOnline ? (
            <p className="text-error text-sm mb-stack-lg text-center">No staff accounts found.</p>
          ) : (
          <div className="w-full mb-stack-lg overflow-x-auto hide-scrollbar">
            <div className="flex gap-gutter w-max mx-auto px-4">
              {staffList.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStaffId(s.id)}
                  className={`group flex flex-col items-center gap-stack-sm focus:outline-none flex-shrink-0 transition-all ${
                    selectedStaffId === s.id ? '' : 'opacity-60 grayscale hover:grayscale-0 hover:opacity-100'
                  }`}
                >
                  <div className={`w-16 h-16 rounded-full p-0.5 overflow-hidden ${selectedStaffId === s.id ? 'border-2 border-primary' : 'border border-outline-variant'}`}>
                    {s.avatar_url ? (
                      <img src={s.avatar_url} alt={s.name} className="w-full h-full object-cover rounded-full" />
                    ) : (
                      <div className="w-full h-full rounded-full bg-primary-container flex items-center justify-center font-bold text-primary">{s.name[0]}</div>
                    )}
                  </div>
                  <span className={`font-label-lg text-label-lg ${selectedStaffId === s.id ? 'text-primary' : 'text-on-surface-variant'}`}>{s.name}</span>
                </button>
              ))}
            </div>
          </div>
          )}

          {error && serverOnline && (
            <p className="text-error text-sm mb-3 text-center">{error}</p>
          )}

          <div className={`flex gap-stack-md mb-stack-lg ${shake ? 'animate-shake' : ''}`}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`pin-dot w-3.5 h-3.5 rounded-full border-2 ${i < pin.length ? (error ? 'border-error bg-error' : 'filled border-primary bg-primary') : 'border-outline/40'}`} />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3 w-full max-w-[320px]">
            {KEYPAD.map((key) => (
              <button
                key={key}
                type="button"
                disabled={submitting || !serverOnline || !staffList.length}
                onClick={() => handleKey(key)}
                className={`keypad-button h-16 flex items-center justify-center font-headline-md text-headline-md border border-outline-variant rounded-xl hover:bg-surface-container active:scale-95 transition-all ${
                  key === 'Clear' ? 'text-error uppercase tracking-wider text-label-lg' : ''
                } ${key === 'go' ? 'bg-primary text-on-primary shadow-md border-primary hover:opacity-90' : ''}`}
              >
                {key === 'go' ? <Icon name="arrow_forward" className="text-2xl" /> : key}
              </button>
            ))}
          </div>

          {passwordResetEnabled && (
            <Link to="/forgot-password" className="mt-6 text-sm text-on-surface-variant hover:text-primary font-medium">
              Forgot PIN? Reset via email
            </Link>
          )}
        </div>
      </main>

      <footer className="mt-auto py-stack-lg">
        <p className="font-label-sm text-label-sm text-outline uppercase tracking-[0.25em]">Kids Collection — Nairobi</p>
      </footer>
    </div>
  );
}
