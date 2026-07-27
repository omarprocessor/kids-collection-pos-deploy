import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { cartTotals, productSellPrice } from '../utils/helpers';

const CartContext = createContext(null);
const LAST_SALE_KEY = 'pos_last_sale';

export function CartProvider({ children }) {
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('M-Pesa');
  const [mpesaCode, setMpesaCode] = useState('');
  const [delivery, setDelivery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [taxRate, setTaxRate] = useState(0.16);
  const [lastSale, setLastSale] = useState(() => {
    try {
      const raw = sessionStorage.getItem(LAST_SALE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const addToCart = useCallback((product, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      const maxQty = product.stock || 0;
      if (existing) {
        return prev.map((i) =>
          i.product_id === product.id
            ? { ...i, quantity: Math.min(i.quantity + qty, maxQty) }
            : i,
        );
      }
      if (maxQty <= 0) return prev;
      return [
        ...prev,
        {
          product_id: product.id,
          quantity: Math.min(qty, maxQty),
          name: product.description,
          years: product.years,
          gender: product.gender,
          price: productSellPrice(product),
          cost: product.price,
          image_url: product.image_url,
          stock: product.stock,
        },
      ];
    });
  }, []);

  const updateQty = useCallback((productId, delta) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.product_id === productId
            ? { ...i, quantity: Math.max(0, Math.min(i.quantity + delta, i.stock || 999)) }
            : i,
        )
        .filter((i) => i.quantity > 0),
    );
  }, []);

  const removeItem = useCallback((productId) => {
    setCart((prev) => prev.filter((i) => i.product_id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setMpesaCode('');
    setDelivery('');
  }, []);

  const saveLastSale = useCallback((data) => {
    sessionStorage.setItem(LAST_SALE_KEY, JSON.stringify(data));
    setLastSale(data);
  }, []);

  const totals = useMemo(() => cartTotals(cart, taxRate), [cart, taxRate]);

  const value = useMemo(
    () => ({
      cart,
      paymentMethod,
      mpesaCode,
      delivery,
      selectedCustomer,
      taxRate,
      lastSale,
      totals,
      setPaymentMethod,
      setMpesaCode,
      setDelivery,
      setSelectedCustomer,
      setTaxRate,
      addToCart,
      updateQty,
      removeItem,
      clearCart,
      saveLastSale,
    }),
    [
      cart, paymentMethod, mpesaCode, delivery, selectedCustomer, taxRate, lastSale, totals,
      addToCart, updateQty, removeItem, clearCart, saveLastSale,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
