import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import printerManager from '../printing/PrinterManager';
import { OPS_INSTALLER_PATH as OPS_DOWNLOAD_URL, OPS_TLS_TRUST_URL } from '../printing/deviceServiceClient';

const STORAGE_KEY = 'pos_printer_config';
const POLL_CONNECTED_MS = 4000;
const POLL_OFFLINE_MS = 4000;

const DEFAULT_CONFIG = {
  autoPrint: false,
  paperWidth: '32',
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) : {};
    return { ...DEFAULT_CONFIG, ...saved };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(config) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

const PrinterContext = createContext(null);

export function PrinterProvider({ children }) {
  const [config, setConfig] = useState(loadConfig);
  const [serviceConnected, setServiceConnected] = useState(false);
  const [serviceVersion, setServiceVersion] = useState('');
  const [connectionMode, setConnectionMode] = useState('direct');
  const [requiresLocalOpsInstall, setRequiresLocalOpsInstall] = useState(true);
  const [isMobileClient, setIsMobileClient] = useState(false);
  const [needsTlsTrust, setNeedsTlsTrust] = useState(false);
  const [localOpsHint, setLocalOpsHint] = useState('install');
  const [serviceCompatible, setServiceCompatible] = useState(true);
  const [compatibilityMessage, setCompatibilityMessage] = useState('');
  const [printerCategories, setPrinterCategories] = useState({ usb: [], bluetooth: [], network: [] });
  const [status, setStatus] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState('');

  const updateConfig = useCallback((patch) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveConfig(next);
      return next;
    });
  }, []);

  const refreshService = useCallback(async (refreshPrinters = false) => {
    setError('');
    const probe = await printerManager.probe();
    setServiceConnected(probe.available);
    setServiceVersion(probe.version || '');
    setConnectionMode(probe.connectionMode || 'direct');
    setRequiresLocalOpsInstall(probe.requiresLocalOps !== false);
    setIsMobileClient(probe.isMobileClient === true);
    setNeedsTlsTrust(probe.needsTlsTrust === true);
    setLocalOpsHint(probe.localOpsHint || 'install');
    setServiceCompatible(probe.compatible !== false);
    setCompatibilityMessage(probe.compatible === false ? (probe.message || 'Version incompatible') : '');

    if (!probe.available || probe.compatible === false) {
      setPrinterCategories({ usb: [], bluetooth: [], network: [] });
      setStatus(null);
      return probe;
    }

    try {
      const [printersRes, statusRes] = await Promise.all([
        printerManager.listPrinters(refreshPrinters),
        printerManager.getStatus(),
      ]);
      setPrinterCategories(printersRes.printers || { usb: [], bluetooth: [], network: [] });
      setStatus(statusRes);
    } catch (err) {
      setError(err.message);
    }
    return probe;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer;

    const tick = async () => {
      const probe = await refreshService();
      if (cancelled) return;
      timer = setTimeout(tick, probe.available ? POLL_CONNECTED_MS : POLL_OFFLINE_MS);
    };

    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [refreshService]);

  const defaultPrinterId = status?.default_printer_id || '';
  const allPrinters = useMemo(
    () => [
      ...(printerCategories.usb || []),
      ...(printerCategories.bluetooth || []),
      ...(printerCategories.network || []),
    ],
    [printerCategories],
  );

  const isReady = serviceConnected && serviceCompatible && (
    status?.diagnostics?.some((d) => d.code === 'READY_TO_PRINT')
    || allPrinters.some((p) => p.id === defaultPrinterId && p.status === 'ready')
  );

  const printSaleReceipt = useCallback(async (payload) => {
    setPrinting(true);
    setError('');
    try {
      return await printerManager.printSaleReceipt({
        ...payload,
        paperWidth: parseInt(config.paperWidth, 10) || 32,
        printerId: defaultPrinterId,
      });
    } catch (err) {
      setError(err.message || 'Print failed');
      throw err;
    } finally {
      setPrinting(false);
    }
  }, [config.paperWidth, defaultPrinterId]);

  const openCashDrawer = useCallback(async () => {
    setError('');
    try {
      return await printerManager.openCashDrawer({ printerId: defaultPrinterId });
    } catch (err) {
      setError(err.message || 'Could not open cash drawer');
      throw err;
    }
  }, [defaultPrinterId]);

  const printProductLabels = useCallback(async (payload) => {
    setPrinting(true);
    setError('');
    try {
      return await printerManager.printProductLabels({
        ...payload,
        paperWidth: parseInt(config.paperWidth, 10) || 32,
        printerId: defaultPrinterId,
      });
    } catch (err) {
      setError(err.message || 'Print failed');
      throw err;
    } finally {
      setPrinting(false);
    }
  }, [config.paperWidth, defaultPrinterId]);

  const setDefaultPrinter = useCallback(async (printerId) => {
    setError('');
    await printerManager.setDefaultPrinter(printerId);
    await refreshService(true);
  }, [refreshService]);

  const printTest = useCallback(async () => {
    setPrinting(true);
    setError('');
    try {
      if (!defaultPrinterId) throw new Error('Select a default printer first');
      await printerManager.printTest({
        paperWidth: parseInt(config.paperWidth, 10) || 32,
        printerId: defaultPrinterId,
      });
    } catch (err) {
      setError(err.message || 'Test print failed');
      throw err;
    } finally {
      setPrinting(false);
    }
  }, [config.paperWidth, defaultPrinterId]);

  const addNetworkPrinter = useCallback(async ({ host, port, name }) => {
    setError('');
    const printer = await printerManager.addNetworkPrinter({ host, port, name });
    await refreshService(true);
    return printer;
  }, [refreshService]);

  const addEsp32Printer = useCallback(async ({ url, name }) => {
    setError('');
    const printer = await printerManager.addEsp32Printer({ url, name });
    await refreshService(true);
    return printer;
  }, [refreshService]);

  const value = useMemo(() => ({
    config,
    serviceConnected,
    serviceVersion,
    connectionMode,
    requiresLocalOpsInstall,
    isMobileClient,
    needsTlsTrust,
    localOpsHint,
    tlsTrustUrl: OPS_TLS_TRUST_URL,
    serviceCompatible,
    compatibilityMessage,
    printerCategories,
    allPrinters,
    status,
    diagnostics: status?.diagnostics || [],
    printing,
    error,
    isReady,
    isConnected: isReady,
    bridgeAvailable: serviceConnected,
    downloadUrl: OPS_DOWNLOAD_URL,
    refreshService,
    setDefaultPrinter,
    addNetworkPrinter,
    addEsp32Printer,
    printTest,
    printSaleReceipt,
    openCashDrawer,
    printProductLabels,
    updateConfig,
    setAutoPrint: (val) => updateConfig({ autoPrint: val }),
    setPaperWidth: (val) => updateConfig({ paperWidth: val }),
  }), [
    config, serviceConnected, serviceVersion, connectionMode, requiresLocalOpsInstall,
    isMobileClient, needsTlsTrust, localOpsHint, serviceCompatible, compatibilityMessage, printerCategories, allPrinters,
    status, printing, error, isReady, refreshService, setDefaultPrinter,
    addNetworkPrinter, addEsp32Printer, printTest, printSaleReceipt, openCashDrawer, printProductLabels, updateConfig,
  ]);

  return (
    <PrinterContext.Provider value={value}>
      {children}
    </PrinterContext.Provider>
  );
}

export function usePrinter() {
  const ctx = useContext(PrinterContext);
  if (!ctx) throw new Error('usePrinter must be used within PrinterProvider');
  return ctx;
}
