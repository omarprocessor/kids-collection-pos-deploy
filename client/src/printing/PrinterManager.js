import {
  addNetworkPrinter,
  getStatus as getDeviceServiceStatus,
  listPrinters,
  printRaw,
  probeService as probeDeviceService,
  setDefaultPrinter,
  testPrint,
} from './deviceServiceClient';
import {
  encodeClearQueue,
  encodeProductLabels,
  encodeReceipt,
  encodeTestReceipt,
} from '../utils/receiptEncoder';

class PrinterManager {
  async probe() {
    return probeDeviceService();
  }

  async getStatus() {
    return getDeviceServiceStatus();
  }

  async listPrinters(refresh = false) {
    return listPrinters(refresh);
  }

  async setDefaultPrinter(printerId) {
    await setDefaultPrinter(printerId);
  }

  async addNetworkPrinter({ host, port, name }) {
    const res = await addNetworkPrinter({ host, port, name });
    return res.printer;
  }

  async printRaw(bytes, { printerId } = {}) {
    return printRaw({ data: bytes, printerId });
  }

  async printTest({ paperWidth = 32, printerId } = {}) {
    const data = encodeTestReceipt(null, paperWidth);
    if (printerId) {
      return printRaw({ data, printerId });
    }
    return testPrint();
  }

  async printSaleReceipt({ sale, items, settings, staffName, loyaltyPoints, paperWidth = 32, printerId }) {
    const data = encodeReceipt({
      sale,
      items,
      settings,
      staffName,
      loyaltyPoints,
      paperWidth,
    });
    return this.printRaw(data, { printerId });
  }

  async printProductLabels({ code, description, count, stockLabel, paperWidth = 32, printerId }) {
    if (!count || count <= 0) return null;
    const data = encodeProductLabels({
      code,
      description,
      count,
      stockLabel,
      paperWidth,
    });
    return this.printRaw(data, { printerId });
  }

  async clearQueue({ printerId } = {}) {
    return this.printRaw(encodeClearQueue(), { printerId });
  }
}

export const printerManager = new PrinterManager();
export default printerManager;
