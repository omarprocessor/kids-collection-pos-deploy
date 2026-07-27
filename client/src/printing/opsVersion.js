export const OPS_DEVICE_MIN_VERSION = '1.0.0';

export function getOpsDeviceVersion() {
  return OPS_DEVICE_MIN_VERSION;
}

export function isOpsVersionCompatible(version) {
  if (!version) return false;
  const parts = String(version).split('.').map((n) => parseInt(n, 10) || 0);
  const min = OPS_DEVICE_MIN_VERSION.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((parts[i] || 0) > (min[i] || 0)) return true;
    if ((parts[i] || 0) < (min[i] || 0)) return false;
  }
  return true;
}
