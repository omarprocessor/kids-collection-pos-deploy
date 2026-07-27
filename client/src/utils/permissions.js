const ROUTE_PERMISSIONS = {
  '/pos': 'pos',
  '/mobile-pos': 'pos',
  '/inventory': 'inventory',
  '/customers': 'customers',
  '/dashboard': 'dashboard',
  '/settings': 'settings',
  '/receipt': 'pos',
};

export function permissionForPath(pathname) {
  if (pathname.startsWith('/products/')) return 'pos';
  return ROUTE_PERMISSIONS[pathname] || null;
}

export function hasPermission(staff, permission) {
  if (!staff?.permissions) return false;
  return staff.permissions.includes(permission);
}

export function defaultRouteForStaff(staff) {
  if (!staff?.permissions?.length) return '/pos';
  if (staff.permissions.includes('pos')) return '/pos';
  if (staff.permissions.includes('inventory')) return '/inventory';
  if (staff.permissions.includes('dashboard')) return '/dashboard';
  return '/pos';
}
