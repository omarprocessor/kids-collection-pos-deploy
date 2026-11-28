import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import { getOpsDeviceVersion } from '../printing/opsVersion';
import { downloadOpsInstaller } from '../printing/deviceServiceClient';

const INSTALLER_BASE = '/ops-installers';

export default function OpsDeviceService() {
  const [manifest, setManifest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(`${INSTALLER_BASE}/manifest.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Manifest not found'))))
      .then(setManifest)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const version = manifest?.version || getOpsDeviceVersion();
  const debUrl = manifest?.linux?.deb;
  const setupUrl = manifest?.windows?.setup_exe || manifest?.windows?.setup;
  const zipUrl = manifest?.windows?.zip;

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      <div className="max-w-2xl mx-auto">
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 text-primary font-bold text-sm mb-6"
        >
          <Icon name="arrow_back" size={20} />
          Back to Settings
        </Link>

        <h1 className="text-2xl font-black text-on-surface mb-2">OPS Device Service</h1>
        <p className="text-on-surface-variant mb-6">
          Install the local device service to use USB and network receipt printers with this POS.
          Version <strong>{version}</strong> — printers module active; cash drawer, customer display, and scanners coming later.
        </p>

        {loading && (
          <p className="text-on-surface-variant flex items-center gap-2">
            <Icon name="progress_activity" size={20} className="animate-spin" />
            Loading installers…
          </p>
        )}

        {error && (
          <div className="rounded-xl border border-error/30 bg-error-container/20 p-4 mb-6">
            <p className="text-sm text-on-surface">
              Installers are not built yet. From the project root run:
            </p>
            <code className="block mt-2 text-xs bg-surface-container p-2 rounded">
              ./ops-device-service/packaging/build-installers.sh
            </code>
            <p className="text-xs text-on-surface-variant mt-2">{error}</p>
          </div>
        )}

        <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-6 mb-6">
          <h2 className="text-lg font-bold text-on-surface mb-2">Linux (systemd)</h2>
          <p className="text-sm text-on-surface-variant mb-3">
            Installs as a <strong>systemd service</strong> with boot auto-start.
          </p>
          <ol className="text-sm text-on-surface-variant list-decimal list-inside space-y-2 mb-4">
            <li>Download the .deb package below.</li>
            <li>Install: <code className="bg-surface-container px-1 rounded">sudo dpkg -i ops-device-service_*.deb</code></li>
            <li>The service starts immediately and on every boot.</li>
            <li>Manage: <code className="bg-surface-container px-1 rounded">sudo systemctl status ops-device-service</code></li>
            <li>Logs: <code className="bg-surface-container px-1 rounded">journalctl -u ops-device-service -f</code></li>
          </ol>
          {debUrl && (
            <button
              type="button"
              onClick={() => downloadOpsInstaller(`${INSTALLER_BASE}/${debUrl}`)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl font-bold text-sm"
            >
              <Icon name="download" size={18} />
              Download .deb (Linux)
            </button>
          )}
        </section>

        <section className="rounded-2xl border border-outline-variant bg-surface-container-low p-6 mb-6">
          <h2 className="text-lg font-bold text-on-surface mb-2">Windows (Service)</h2>
          <p className="text-sm text-on-surface-variant mb-3">
            Installs as a <strong>Windows Service</strong> (<code className="bg-surface-container px-1 rounded">OpsDeviceService</code>)
            with automatic start at boot — equivalent to systemd on Linux.
          </p>
          <ol className="text-sm text-on-surface-variant list-decimal list-inside space-y-2 mb-4">
            <li>
              Prefer <strong>Download installer (.exe)</strong> — run it as Administrator.
              It copies files to <code className="bg-surface-container px-1 rounded">C:\Program Files\OPS Device Service</code>
              and registers the Windows service (do not rely on the temp extract folder).
            </li>
            <li>
              If you use the zip: <strong>extract the whole folder first</strong> (do not run
              <code className="bg-surface-container px-1 rounded">install.bat</code> from inside WinRAR),
              then right-click <code className="bg-surface-container px-1 rounded">install.bat</code> → Run as administrator.
            </li>
            <li>The service registers and starts automatically; it also starts on every boot.</li>
            <li>
              Manage via <strong>Services</strong> (
              <code className="bg-surface-container px-1 rounded">services.msc</code>) or
              <code className="bg-surface-container px-1 rounded">sc query OpsDeviceService</code>
            </li>
            <li>Open Settings → Printer to configure your receipt printer.</li>
          </ol>
          <div className="flex flex-wrap gap-3">
            {setupUrl && (
              <button
                type="button"
                onClick={() => downloadOpsInstaller(`${INSTALLER_BASE}/${setupUrl}`)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl font-bold text-sm"
              >
                <Icon name="download" size={18} />
                Download installer (.exe)
              </button>
            )}
            {zipUrl && (
              <button
                type="button"
                onClick={() => downloadOpsInstaller(`${INSTALLER_BASE}/${zipUrl}`)}
                className="inline-flex items-center gap-2 px-4 py-2 border border-outline-variant rounded-xl font-bold text-sm"
              >
                <Icon name="folder_zip" size={18} />
                Download zip (portable)
              </button>
            )}
          </div>
        </section>

        <p className="text-xs text-on-surface-variant">
          After install, return to <Link to="/settings" className="text-primary font-bold">Settings → Printer</Link> to
          detect printers and run a test print.
        </p>
      </div>
    </div>
  );
}
