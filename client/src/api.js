const API_BASE = '/api';

async function request(path, options = {}) {
  const noStore = path.startsWith('/auth/');
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    credentials: 'same-origin',
    cache: noStore ? 'no-store' : 'default',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  login(pin, staffId = 1) {
    return request('/auth/login', { method: 'POST', body: JSON.stringify({ pin, staff_id: staffId }) });
  },
  logout() { return request('/auth/logout', { method: 'POST' }); },
  me() { return request('/auth/me'); },
  getStaffLogin() { return request('/auth/staff-login'); },
  getStaff() { return request('/auth/staff'); },
  createStaff(data) { return request('/auth/staff', { method: 'POST', body: JSON.stringify(data) }); },
  updateStaff(id, data) { return request(`/auth/staff/${id}`, { method: 'PUT', body: JSON.stringify(data) }); },
  deactivateStaff(id) { return request(`/auth/staff/${id}`, { method: 'DELETE' }); },
  forgotPassword(email) { return request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }); },
  getPasswordResetStatus() { return request('/auth/password-reset-status'); },
  resetPassword(token, pin) { return request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, pin }) }); },

  getProducts(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return request(`/products${qs ? `?${qs}` : ''}`);
  },
  getProduct(id) { return request(`/products/${id}`); },
  createProduct(data) { return request('/products', { method: 'POST', body: JSON.stringify(data) }); },
  updateProduct(id, data) { return request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }); },
  updateStock(id, delta) { return request(`/products/${id}/stock`, { method: 'PATCH', body: JSON.stringify({ delta }) }); },
  receiveStock(data) { return request('/inventory/receive', { method: 'POST', body: JSON.stringify(data) }); },
  deleteProduct(id) { return request(`/products/${id}`, { method: 'DELETE' }); },

  getCustomers(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return request(`/customers${qs ? `?${qs}` : ''}`);
  },
  getCustomer(id) { return request(`/customers/${id}`); },
  createCustomer(data) { return request('/customers', { method: 'POST', body: JSON.stringify(data) }); },
  updateCustomer(id, data) { return request(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }); },
  deleteCustomer(id) { return request(`/customers/${id}`, { method: 'DELETE' }); },

  getDashboard() { return request('/dashboard'); },
  getSales(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return request(`/sales${qs ? `?${qs}` : ''}`);
  },
  getSettings() { return request('/settings'); },
  updateSettings(data) { return request('/settings', { method: 'PUT', body: JSON.stringify(data) }); },

  checkout(sale) { return request('/sales/checkout', { method: 'POST', body: JSON.stringify(sale) }); },
  getSale(id) { return request(`/sales/${id}`); },
  health() { return request('/health'); },
};
