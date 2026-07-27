import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useCart } from '../contexts/CartContext';
import { formatKES, productImageUrl, productSellPrice } from '../utils/helpers';
import Icon from '../components/Icon';

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getProduct(id)
      .then((res) => setProduct(res.product))
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) {
    return (
      <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center">
          <p className="text-error mb-4">{error}</p>
          <button type="button" onClick={() => navigate(-1)} className="px-6 py-3 bg-primary text-white rounded-xl font-bold">Go Back</button>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  const handleAdd = () => {
    addToCart(product, quantity);
    navigate('/pos');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={() => navigate(-1)} />
      <div className="relative bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 pt-12 space-y-4 relative">
          <button type="button" onClick={() => navigate(-1)} className="absolute top-4 right-4 w-10 h-10 bg-surface-container rounded-full flex items-center justify-center shadow">
            <Icon name="close" />
          </button>
          <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
            <div className="aspect-[4/3] bg-surface-container">
              <img
                src={productImageUrl(product)}
                alt={product.description}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-headline-lg text-on-surface">{product.description}</h3>
                {product.stock <= 0 && (
                  <span className="shrink-0 bg-error-container text-error px-2 py-0.5 text-[10px] font-bold rounded uppercase">Out of stock</span>
                )}
              </div>
              <p className="font-headline-sm text-primary mt-2">{formatKES(productSellPrice(product))}</p>
              <p className="text-[12px] text-on-surface-variant mt-2 flex items-center gap-1">
                <Icon name="inventory" fill size={14} /> {product.stock} in stock
              </p>
            </div>
          </div>
          <p className="text-sm text-on-surface-variant">Age: {product.years || '—'} · {product.gender || ''}</p>
          <p className="text-sm text-on-surface-variant font-mono">Code: {product.code}</p>
          <div className="grid grid-cols-2 gap-2 text-sm text-on-surface-variant">
            <span>Initial Cost: {formatKES(product.price)}</span>
            <span>Selling Cost: {formatKES(productSellPrice(product))}</span>
          </div>

          <div className="flex items-center gap-4">
            <span className="font-label-lg text-on-surface-variant">Quantity</span>
            <div className="flex items-center border border-outline-variant rounded-lg overflow-hidden">
              <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-10 h-10 flex items-center justify-center hover:bg-surface-container">
                <Icon name="remove" />
              </button>
              <span className="font-headline-sm w-10 text-center">{quantity}</span>
              <button type="button" onClick={() => setQuantity(Math.min(product.stock, quantity + 1))} className="w-10 h-10 flex items-center justify-center hover:bg-surface-container">
                <Icon name="add" />
              </button>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => navigate(-1)} className="flex-1 py-3 border border-outline-variant rounded-xl font-bold">Cancel</button>
            <button type="button" onClick={handleAdd} disabled={product.stock <= 0} className="flex-1 py-3 bg-primary text-white rounded-xl font-bold disabled:opacity-50">
              Add to Cart
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
