import { useEffect, useState } from 'react';
import { api } from '../api';
import Layout from '../components/Layout';
import Icon from '../components/Icon';
import StaffManager from '../components/StaffManager';
import { usePrinter } from '../contexts/PrinterContext';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../hooks/useAuth';
import { hasPermission } from '../utils/permissions';
import { downloadOpsInstaller } from '../printing/deviceServiceClient';

const TABS = [
  { id: 'store', label: 'Store Info', icon: 'storefront' },
  { id: 'payments', label: 'Payments', icon: 'payments' },
  { id: 'receipt', label: 'Receipt', icon: 'receipt_long' },
  { id: 'email', label: 'PIN Reset', icon: 'mail', permission: 'settings' },
  { id: 'printer', label: 'Printer', icon: 'print' },
  { id: 'staff', label: 'Staff', icon: 'group', permission: 'staff' },
];

const HIDDEN_PRINTERS_KEY = 'pos_hidden_printers';

function loadHiddenPrinters() {
  try {
    const raw = localStorage.getItem(HIDDEN_PRINTERS_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveHiddenPrinters(ids) {
  localStorage.setItem(HIDDEN_PRINTERS_KEY, JSON.stringify(ids));
}

const DEFAULTS = {
  store_name: 'Kids Collection',
  store_location: 'Valley Arcade, Nairobi',
  store_phone: '+254 700 000 000',
  store_email: 'hello@kidscollection.co.ke',
  tax_rate: '16',
  mpesa_enabled: 'true',
  mpesa_paybill: '247247',
  mpesa_account: 'KidsCollection',
  receipt_footer: 'Thank you for shopping at Kids Collection!',
  password_reset_enabled: 'false',
  smtp_host: 'smtp.gmail.com',
  smtp_port: '587',
  smtp_user: '',
  smtp_app_password: '',
  smtp_from: '',
  app_url: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5173',
  smtp_password_configured: false,
};

export default function Settings() {
  const { staff } = useAuth();
  const toast = useToast();
  const visibleTabs = TABS.filter((t) => !t.permission || hasPermission(staff, t.permission));
  const [tab, setTab] = useState('store');
  const [settings, setSettings] = useState(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [testPrinting, setTestPrinting] = useState(false);
  const [netHost, setNetHost] = useState('');
  const [netPort, setNetPort] = useState('9100');
  const [netName, setNetName] = useState('');
  const [hiddenPrinters, setHiddenPrinters] = useState(loadHiddenPrinters);

  const {
    serviceConnected, serviceVersion, serviceCompatible, compatibilityMessage,
    connectionMode, requiresLocalOpsInstall, isMobileClient, needsTlsTrust, localOpsHint, tlsTrustUrl,
    printerCategories, diagnostics, status, printing,
    error: printerError, isReady, refreshService, setDefaultPrinter, addNetworkPrinter,
    printTest, updateConfig, config, downloadUrl,
  } = usePrinter();

  useEffect(() => {
    api.getSettings().then((res) => setSettings({ ...DEFAULTS, ...res.settings }));
  }, []);

  const set = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const payload = { ...settings };
      delete payload.smtp_password_configured;
      if (!payload.smtp_app_password?.trim()) {
        delete payload.smtp_app_password;
      }
      const res = await api.updateSettings(payload);
      if (res.settings) {
        setSettings({ ...DEFAULTS, ...res.settings });
      }
      setSaved(true);
      toast.success('Settings saved');
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err.message);
      toast.error(err.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshPrinters = () => refreshService(true);

  const handleDownloadOps = async () => {
    try {
      toast.success('Downloading OPS installer…');
      await downloadOpsInstaller(downloadUrl);
    } catch (err) {
      toast.error(err.message || 'Download failed');
    }
  };

  const handleOpenOpsHealth = () => {
    if (typeof window !== 'undefined') {
      window.open(tlsTrustUrl, '_blank', 'noopener');
    }
    refreshService(true);
  };

  const hidePrinter = (id) => {
    setHiddenPrinters((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      saveHiddenPrinters(next);
      return next;
    });
  };

  const restoreHiddenPrinters = () => {
    setHiddenPrinters([]);
    saveHiddenPrinters([]);
  };

  const visiblePrinters = (list) => (list || []).filter((p) => !hiddenPrinters.includes(p.id));

  const handleSelectPrinter = async (printerId) => {
    try {
      await setDefaultPrinter(printerId);
    } catch {
      // error in context
    }
  };

  const handleTestPrint = async () => {
    setTestPrinting(true);
    try {
      await printTest();
    } catch {
      // error in context
    } finally {
      setTestPrinting(false);
    }
  };

  const handleAddNetwork = async () => {
    if (!netHost.trim()) return;
    try {
      await addNetworkPrinter({
        host: netHost.trim(),
        port: parseInt(netPort, 10) || 9100,
        name: netName.trim(),
      });
      setNetHost('');
      setNetName('');
    } catch {
      // error in context
    }
  };

  const localOpsHintMessage = (() => {
    if (!requiresLocalOpsInstall) return '';
    switch (localOpsHint) {
      case 'trust_cert':
        return 'OPS is running. Trust the local secure certificate once (required for HTTPS POS).';
      case 'reinstall_start':
        return 'Re-install the latest OPS once — it then starts automatically at every Windows sign-in.';
      case 'upgrade_https':
        return 'Update OPS to the latest version (includes auto-start and HTTPS). Re-download and install once.';
      case 'start_service':
        return 'OPS should start at sign-in. Sign out and back in, or re-run the installer. Manual start: start-ops.bat in Program Files.';
      default:
        return 'Install OPS Device Service on this PC. Each checkout terminal needs its own local service.';
    }
  })();

  const selectedId = status?.default_printer_id || '';

  const renderPrinterGroup = (title, rawList) => {
    const list = visiblePrinters(rawList);
    if (!list.length) return null;
    return (
      <div className="space-y-2">
        <h4 className="text-sm font-bold text-on-surface">{title}</h4>
        {list.map((p) => (
          <div
            key={p.id}
            className={`flex items-center justify-between p-3 border rounded-xl ${
              selectedId === p.id ? 'border-primary bg-primary/5' : 'border-outline-variant'
            }`}
          >
            <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
              <input
                type="radio"
                name="default-printer"
                checked={selectedId === p.id}
                onChange={() => handleSelectPrinter(p.id)}
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{p.name}</p>
                <p className="text-xs text-on-surface-variant capitalize">{p.connection} · {p.status}</p>
              </div>
            </label>
            <div className="flex items-center gap-2 shrink-0">
              {p.is_default && <span className="text-[10px] font-bold text-primary">Default</span>}
              <button
                type="button"
                onClick={() => hidePrinter(p.id)}
                title="Remove from list"
                aria-label={`Remove ${p.name} from list`}
                className="w-7 h-7 flex items-center justify-center rounded-lg text-on-surface-variant hover:bg-error-container/30 hover:text-error"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <Layout>
      <div className="p-gutter lg:px-container-margin-desktop lg:pt-8 pb-40 lg:pb-36">
        <div className="mb-stack-lg">
          <h1 className="font-headline-lg text-on-surface">Settings</h1>
          <p className="text-on-surface-variant text-sm">Configure your store & POS preferences</p>
        </div>

        <div className="flex gap-2 overflow-x-auto hide-scrollbar mb-6">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-label-lg whitespace-nowrap min-h-[44px] ${
                tab === t.id ? 'bg-primary text-on-primary' : 'bg-white border border-outline-variant text-on-surface-variant'
              }`}
            >
              <Icon name={t.icon} size={18} />
              {t.label}
            </button>
          ))}
        </div>

        {error && <p className="text-error mb-4">{error}</p>}

        {tab === 'store' && (
          <div className="bg-white p-6 border border-outline-variant rounded-2xl shadow-sm max-w-2xl space-y-4">
            <h3 className="text-lg font-bold mb-2">Store Information</h3>
            {[
              { key: 'store_name', label: 'Store Name', type: 'text' },
              { key: 'store_phone', label: 'Phone', type: 'tel' },
              { key: 'store_location', label: 'Location', type: 'text' },
              { key: 'store_email', label: 'Email', type: 'email' },
              { key: 'tax_rate', label: 'VAT Rate (%)', type: 'number' },
            ].map((f) => (
              <div key={f.key}>
                <label className="block text-label-lg text-on-surface-variant mb-1">{f.label}</label>
                <input type={f.type} value={settings[f.key] || ''} onChange={(e) => set(f.key, e.target.value)} className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm min-h-[48px]" />
              </div>
            ))}
          </div>
        )}

        {tab === 'payments' && (
          <div className="bg-white p-6 border border-outline-variant rounded-2xl shadow-sm max-w-2xl space-y-6">
            <h3 className="text-lg font-bold">Payment Methods</h3>
            <label className="flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-tertiary/10 flex items-center justify-center">
                  <Icon name="smartphone" className="text-tertiary" />
                </div>
                <span className="text-sm font-bold">M-Pesa Paybill/Till</span>
              </div>
              <input type="checkbox" checked={settings.mpesa_enabled === 'true'} onChange={(e) => set('mpesa_enabled', e.target.checked ? 'true' : 'false')} className="w-12 h-6 rounded-full text-tertiary" />
            </label>
            <input type="text" placeholder="Till / Paybill Number" value={settings.mpesa_paybill || ''} onChange={(e) => set('mpesa_paybill', e.target.value)} className="w-full bg-surface-container-low/50 border border-outline-variant rounded-xl p-3 text-sm" />
            <input type="text" placeholder="Account Name" value={settings.mpesa_account || ''} onChange={(e) => set('mpesa_account', e.target.value)} className="w-full bg-surface-container-low/50 border border-outline-variant rounded-xl p-3 text-sm" />
          </div>
        )}

        {tab === 'receipt' && (
          <div className="bg-white p-6 border border-outline-variant rounded-2xl shadow-sm max-w-2xl">
            <h3 className="text-lg font-bold mb-4">Receipt Customization</h3>
            <label className="block text-label-lg text-on-surface-variant mb-1">Receipt Footer Message</label>
            <textarea value={settings.receipt_footer || ''} onChange={(e) => set('receipt_footer', e.target.value)} rows={4} className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm min-h-[100px]" />
          </div>
        )}

        {tab === 'email' && hasPermission(staff, 'settings') && (
          <div className="bg-white p-6 border border-outline-variant rounded-2xl shadow-sm max-w-2xl space-y-5">
            <div>
              <h3 className="text-lg font-bold mb-1">PIN reset email (optional)</h3>
              <p className="text-sm text-on-surface-variant">
                Enable Gmail SMTP so staff can reset their PIN from the login screen. Leave disabled if you prefer managers to reset PINs manually.
              </p>
            </div>

            <label className="flex items-center justify-between cursor-pointer p-4 border border-outline-variant rounded-xl">
              <div className="flex items-center gap-3">
                <Icon name="lock_reset" className="text-primary" />
                <span className="text-sm font-bold">Enable PIN reset via email</span>
              </div>
              <input
                type="checkbox"
                checked={settings.password_reset_enabled === 'true'}
                onChange={(e) => set('password_reset_enabled', e.target.checked ? 'true' : 'false')}
                className="w-12 h-6 rounded-full text-primary"
              />
            </label>

            <div className="p-4 bg-surface-container-low rounded-xl text-sm text-on-surface-variant space-y-1">
              <p className="font-bold text-on-surface">Gmail setup</p>
              <p>1. Use a Gmail account with 2-step verification.</p>
              <p>2. Create an <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="text-primary underline">App Password</a> for &quot;Mail&quot;.</p>
              <p>3. Enter that 16-character password below (not your normal Gmail password).</p>
            </div>

            {[
              { key: 'smtp_user', label: 'Gmail address', type: 'email', placeholder: 'store@gmail.com' },
              { key: 'smtp_app_password', label: 'Gmail app password', type: 'password', placeholder: settings.smtp_password_configured ? 'Leave blank to keep current' : '16-character app password' },
              { key: 'smtp_from', label: 'From address (optional)', type: 'email', placeholder: 'Same as Gmail address if empty' },
              { key: 'app_url', label: 'POS website URL', type: 'url', placeholder: 'https://your-store.example.com' },
            ].map((f) => (
              <div key={f.key}>
                <label className="block text-label-lg text-on-surface-variant mb-1">{f.label}</label>
                <input
                  type={f.type}
                  value={settings[f.key] || ''}
                  onChange={(e) => set(f.key, e.target.value)}
                  placeholder={f.placeholder}
                  className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
                />
              </div>
            ))}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-label-lg text-on-surface-variant mb-1">SMTP host</label>
                <input type="text" value={settings.smtp_host || 'smtp.gmail.com'} onChange={(e) => set('smtp_host', e.target.value)} className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm" />
              </div>
              <div>
                <label className="block text-label-lg text-on-surface-variant mb-1">SMTP port</label>
                <input type="number" value={settings.smtp_port || '587'} onChange={(e) => set('smtp_port', e.target.value)} className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm" />
              </div>
            </div>

            {settings.password_reset_enabled === 'true' && settings.smtp_user && (settings.smtp_password_configured || settings.smtp_app_password) && (
              <p className="text-sm text-tertiary font-medium flex items-center gap-2">
                <Icon name="check_circle" size={18} /> PIN reset email is configured
              </p>
            )}
          </div>
        )}

        {tab === 'printer' && (
          <div className="bg-white p-6 border border-outline-variant rounded-2xl shadow-sm max-w-2xl space-y-6">
            <div>
              <h3 className="text-lg font-bold mb-1">OPS Device Service</h3>
              <p className="text-sm text-on-surface-variant">
                {requiresLocalOpsInstall
                  ? 'POS terminals must run OPS Device Service on this computer (where the printer is plugged in).'
                  : 'This mobile device uses the store server for printing when away from the counter.'}
              </p>
            </div>

            <div className={`p-4 rounded-xl text-sm flex items-start gap-3 ${
              serviceConnected
                ? 'bg-tertiary-fixed/20 border border-tertiary/30 text-tertiary'
                : 'bg-error-container/20 border border-error/30 text-error'
            }`}>
              <span className="text-lg leading-none">{serviceConnected ? '🟢' : '🔴'}</span>
              <div className="flex-1">
                {serviceConnected ? (
                  <>
                    <p className="font-bold">OPS Device Service Connected</p>
                    <p className="text-xs mt-1 opacity-90">Version {serviceVersion}</p>
                  </>
                ) : (
                  <>
                    <p className="font-bold">OPS Device Service Not Running</p>
                    <p className="text-xs mt-1 opacity-90">
                      {requiresLocalOpsInstall
                        ? localOpsHintMessage
                        : connectionMode === 'proxy'
                          ? 'Could not reach the store hardware service. The POS server may be offline or OPS is not running there.'
                          : 'OPS Device Service is not running on this device.'}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-3">
                      {requiresLocalOpsInstall && (
                        <a
                          href={tlsTrustUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold"
                        >
                          {needsTlsTrust ? 'Trust local OPS (open once)' : 'Open OPS health / re-trust'}
                        </a>
                      )}
                      {requiresLocalOpsInstall && (
                        <button
                          type="button"
                          onClick={handleDownloadOps}
                          className="inline-flex px-4 py-2 border border-primary text-primary rounded-lg text-xs font-bold hover:bg-primary/5"
                        >
                          Download OPS Device Service
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleRefreshPrinters}
                        className="px-4 py-2 border border-current rounded-lg text-xs font-bold"
                      >
                        Retry Connection
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {serviceConnected && !serviceCompatible && (
              <div className="p-4 rounded-xl text-sm bg-error-container/20 border border-error/30 text-error">
                <p className="font-bold">Version mismatch</p>
                <p className="text-xs mt-1">{compatibilityMessage}</p>
                <button type="button" onClick={handleDownloadOps} className="inline-block mt-2 text-xs font-bold underline text-left">
                  Download updated OPS Device Service
                </button>
              </div>
            )}

            {diagnostics.length > 0 && (
              <div className="p-4 bg-surface-container-low rounded-xl space-y-1">
                {diagnostics.map((d) => (
                  <p key={d.code} className={`text-sm flex items-center gap-2 ${
                    d.level === 'ok' ? 'text-tertiary' : d.level === 'warning' ? 'text-on-surface' : 'text-error'
                  }`}>
                    <span>{d.level === 'ok' ? '✓' : d.level === 'warning' ? '!' : '✗'}</span>
                    {d.message}
                  </p>
                ))}
              </div>
            )}

            {serviceConnected && requiresLocalOpsInstall && (
              <p className="text-xs text-on-surface-variant">
                Connected to OPS on this computer
                {connectionMode === 'local-proxy' ? ' (via secure local bridge)' : connectionMode === 'direct' ? ' (local)' : ''}.
              </p>
            )}
            {serviceConnected && isMobileClient && connectionMode === 'proxy' && (
              <p className="text-xs text-on-surface-variant">
                Using store server printers (mobile remote mode).
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={handleRefreshPrinters} className="text-xs font-bold text-primary hover:underline">
                Refresh devices
              </button>
              {requiresLocalOpsInstall && (
                <button
                  type="button"
                  onClick={handleOpenOpsHealth}
                  title={tlsTrustUrl}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                >
                  <Icon name="health_and_safety" size={16} />
                  Open OPS health / re-trust
                </button>
              )}
              {hiddenPrinters.length > 0 && (
                <button type="button" onClick={restoreHiddenPrinters} className="text-xs font-bold text-on-surface-variant hover:underline">
                  Show {hiddenPrinters.length} hidden
                </button>
              )}
            </div>

            {serviceConnected && (
              <div className="space-y-5">
                {renderPrinterGroup('USB Printers', printerCategories.usb)}
                {renderPrinterGroup('Bluetooth Printers', printerCategories.bluetooth)}
                {renderPrinterGroup('Network Printers', printerCategories.network)}
                {!visiblePrinters(printerCategories.usb).length
                  && !visiblePrinters(printerCategories.bluetooth).length
                  && !visiblePrinters(printerCategories.network).length && (
                  <p className="text-sm text-on-surface-variant">
                    No printers to show. Connect USB or pair Bluetooth in your system settings, or add a network printer below.
                    {hiddenPrinters.length > 0 && ' Some devices are hidden — tap “Show hidden” to restore them.'}
                  </p>
                )}
              </div>
            )}

            <div className="p-4 border border-outline-variant rounded-xl space-y-3">
              <p className="text-sm font-bold">Add network printer</p>
              <p className="text-xs text-on-surface-variant">Ethernet and Wi-Fi printers require an IP address.</p>
              <input type="text" placeholder="IP address e.g. 192.168.1.50" value={netHost} onChange={(e) => setNetHost(e.target.value)} className="w-full border border-outline-variant rounded-xl p-3 text-sm font-mono" />
              <div className="flex gap-2">
                <input type="number" placeholder="Port" value={netPort} onChange={(e) => setNetPort(e.target.value)} className="w-28 border border-outline-variant rounded-xl p-3 text-sm" />
                <input type="text" placeholder="Label (optional)" value={netName} onChange={(e) => setNetName(e.target.value)} className="flex-1 border border-outline-variant rounded-xl p-3 text-sm" />
              </div>
              <button type="button" onClick={handleAddNetwork} disabled={!serviceConnected || !netHost.trim()} className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold disabled:opacity-50">
                Add network printer
              </button>
            </div>

            <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-xl">
              <div className="flex items-center gap-3">
                <div className={`w-3 h-3 rounded-full ${isReady ? 'bg-tertiary' : 'bg-outline-variant'}`} />
                <p className="text-sm font-bold">{isReady ? 'Ready to print' : 'Not ready to print'}</p>
              </div>
              <button
                type="button"
                onClick={handleTestPrint}
                disabled={!isReady || testPrinting || printing}
                className="px-4 py-2 border border-outline-variant rounded-xl text-sm font-bold hover:bg-surface-container disabled:opacity-50"
              >
                {testPrinting ? 'Printing...' : 'Test print'}
              </button>
            </div>

            {printerError && <p className="text-error text-sm">{printerError}</p>}

            <div>
              <label className="block text-label-lg text-on-surface-variant mb-1">Paper width</label>
              <select
                value={config.paperWidth}
                onChange={(e) => updateConfig({ paperWidth: e.target.value })}
                className="w-full bg-white border border-outline-variant rounded-xl p-3 text-sm"
              >
                <option value="32">58mm (32 columns)</option>
                <option value="42">80mm (42 columns)</option>
                <option value="48">80mm wide (48 columns)</option>
              </select>
            </div>

            <label className="flex items-center justify-between cursor-pointer p-4 border border-outline-variant rounded-xl">
              <div>
                <span className="text-sm font-bold">Auto-print on checkout</span>
                <p className="text-xs text-on-surface-variant mt-0.5">Print receipt automatically after each sale</p>
              </div>
              <input
                type="checkbox"
                checked={config.autoPrint}
                onChange={(e) => updateConfig({ autoPrint: e.target.checked })}
                className="w-12 h-6 rounded-full text-primary"
              />
            </label>
          </div>
        )}

        {tab === 'staff' && hasPermission(staff, 'staff') && (
          <StaffManager />
        )}
      </div>

      <footer className="fixed bottom-16 lg:bottom-0 right-0 left-0 lg:left-64 bg-white/95 backdrop-blur-xl border-t border-outline-variant p-4 lg:px-container-margin-desktop lg:py-6 flex justify-end z-40">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-8 py-3 bg-primary text-white font-bold text-sm rounded-xl hover:opacity-95 shadow-lg shadow-primary/20 disabled:opacity-50"
        >
          {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
        </button>
      </footer>
    </Layout>
  );
}
