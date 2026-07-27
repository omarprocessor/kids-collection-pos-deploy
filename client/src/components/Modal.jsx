import Icon from './Icon';

export default function Modal({ open, onClose, title, children, footer }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div className="relative bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-outline-variant shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-outline-variant sticky top-0 bg-white z-10">
          <h3 className="font-headline-sm text-on-surface">{title}</h3>
          <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="p-5 border-t border-outline-variant flex gap-3">{footer}</div>}
      </div>
    </div>
  );
}
