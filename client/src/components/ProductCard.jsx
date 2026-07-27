import { useNavigate } from 'react-router-dom';
import Icon from './Icon';
import { formatKES, PLACEHOLDER_IMG, productImageUrl, productSellPrice } from '../utils/helpers';

export default function ProductCard({
  product,
  onSelect,
  onAdd,
  showStock = true,
  compact = false,
}) {
  const navigate = useNavigate();
  const oos = product.stock <= 0;
  const imageSrc = productImageUrl(product);

  const handleClick = () => {
    if (oos) return;
    if (onSelect) onSelect(product);
    else navigate(`/products/${product.id}`);
  };

  return (
    <div
      className={`bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col transition-all ${
        oos ? 'opacity-70' : 'hover:border-primary/50 cursor-pointer group'
      } ${compact ? 'min-h-[160px]' : 'min-h-[220px]'}`}
      onClick={handleClick}
      role={oos ? undefined : 'button'}
      tabIndex={oos ? -1 : 0}
      onKeyDown={(e) => {
        if (!oos && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      <div className={`relative bg-surface-container-low ${compact ? 'aspect-[4/3]' : 'aspect-square'}`}>
        <img
          src={imageSrc}
          alt={product.description}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={(e) => {
            if (e.currentTarget.getAttribute('data-fallback') === '1') return;
            e.currentTarget.setAttribute('data-fallback', '1');
            e.currentTarget.src = PLACEHOLDER_IMG;
          }}
        />
        {oos && (
          <span className="absolute top-2 right-2 bg-error-container text-error px-2 py-0.5 text-[10px] font-bold rounded uppercase">
            Out of stock
          </span>
        )}
      </div>

      <div className="p-3 flex flex-col flex-1">
        <h3 className="font-headline-sm text-[14px] leading-tight line-clamp-2 mb-1">{product.description}</h3>
        <p className="text-on-surface-variant text-[11px] mb-auto line-clamp-1">
          {product.code} · {product.years || '—'} · {product.gender || ''}
        </p>

        <div className="flex justify-between items-center mt-2 pt-2 border-t border-outline-variant/50">
          <div>
            <span className={`font-bold text-[14px] ${oos ? 'text-on-surface-variant' : 'text-primary'}`}>
              {formatKES(productSellPrice(product))}
            </span>
            {showStock && !oos && (
              <p className="text-[10px] text-on-surface-variant mt-0.5">SOH: {product.stock}</p>
            )}
          </div>
          {!oos && onAdd && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onAdd(product); }}
              className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-all"
              aria-label={`Add ${product.description}`}
            >
              <Icon name="add" size={20} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
