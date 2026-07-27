/** Local default shown when a product has no image_url. */
export const PLACEHOLDER_IMG = '/images/product-placeholder.svg';

export const PLACEHOLDER_INV = PLACEHOLDER_IMG;

/** Prefer product.image_url; fall back to the default placeholder. */
export function productImageUrl(productOrUrl) {
  if (!productOrUrl) return PLACEHOLDER_IMG;
  if (typeof productOrUrl === 'string') {
    const url = productOrUrl.trim();
    return url || PLACEHOLDER_IMG;
  }
  const url = (productOrUrl.image_url || '').trim();
  return url || PLACEHOLDER_IMG;
}

export function formatKES(amount) {
  return `KES ${Number(amount).toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export function fmtLarge(n) {
  if (n >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `KES ${(n / 1_000).toFixed(1)}k`;
  return formatKES(n);
}

export function loyaltyBadge(points) {
  if (points >= 400) return { label: 'Gold', cls: 'bg-yellow-100 text-yellow-800 border-yellow-200' };
  if (points >= 150) return { label: 'Silver', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  return { label: 'Bronze', cls: 'bg-orange-100 text-orange-800 border-orange-200' };
}

export function productSellPrice(product) {
  return product.sell_price ?? product.price;
}

export function cartTotals(cart, taxRate = 0.16) {
  const subtotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const tax = Math.round(subtotal * taxRate * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  const itemCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  return { subtotal, tax, total, itemCount };
}
