import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';

const ToastContext = createContext(null);

const ICONS = {
  success: 'check_circle',
  error: 'error',
  info: 'info',
};

const STYLES = {
  success: 'bg-tertiary text-white',
  error: 'bg-error text-white',
  info: 'bg-on-surface text-white',
};

let toastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback((message, { type = 'info', duration = 3200 } = {}) => {
    if (!message) return;
    const id = ++toastId;
    setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
    if (duration > 0) {
      const timer = setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
    }
  }, [dismiss]);

  const value = useMemo(() => ({
    toast,
    success: (message, opts) => toast(message, { ...opts, type: 'success' }),
    error: (message, opts) => toast(message, { ...opts, type: 'error' }),
    info: (message, opts) => toast(message, { ...opts, type: 'info' }),
  }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-[100] flex flex-col gap-2 pointer-events-none sm:max-w-sm sm:items-end"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-medium animate-toast-in ${STYLES[t.type] || STYLES.info}`}
            role="status"
          >
            <Icon name={ICONS[t.type] || ICONS.info} size={20} className="shrink-0 mt-0.5" />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="shrink-0 opacity-80 hover:opacity-100 p-0.5"
              aria-label="Dismiss"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
