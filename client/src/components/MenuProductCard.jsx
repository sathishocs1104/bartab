import { rupees } from '../lib/format.js';

export default function MenuProductCard({ product, icon, quantities, pendingVariants, busy, canAdd, onQuantityChange }) {
  const total = product.variants.reduce((sum, variant) => sum + (quantities[variant.id] || 0), 0);
  const offers = [...new Set(product.variants.map(v => v.offer?.label).filter(Boolean))];
  return <section className={`pos-menu-card ${total ? 'has-selection' : ''}`} aria-label={product.name}>
    <header className="pos-menu-heading">
      <span className="pos-menu-icon" aria-hidden="true">{icon}</span>
      <div className="pos-menu-title">
        <div className="pos-menu-name-line">
          <h3>{product.name}</h3>
        </div>
        <p className="pos-menu-category">{product.category}</p>
      </div>
      <div className="pos-menu-badges">
        <div className="pos-menu-badges-top">
          {total > 0 && <span className="pos-added">{total} added</span>}
          {['LOCAL', 'IMPORTED'].includes(product.origin) && <span className={`pos-origin ${product.origin === 'IMPORTED' ? 'is-imported' : ''}`}>{product.origin === 'LOCAL' ? 'Domestic' : 'Imported'}</span>}
        </div>
        {offers.map(label => <span key={label} className="pos-serving-offer">{label}</span>)}
      </div>
    </header>
    {product.description && product.description !== product.category && <p className="pos-menu-description">{product.description}</p>}
    <div className="pos-menu-servings">
      {product.variants.map(variant => {
        const quantity = quantities[variant.id] || 0;
        const pending = !!pendingVariants[variant.id];
        const size = variant.size?.trim();
        const label = !size || /^(standard( serving)?|serving)$/i.test(size) ? 'Serving' : size;
        return <div key={variant.id} className="pos-serving" aria-busy={pending}>
          <span className="pos-serving-size">{label}</span>
          <span className="pos-serving-price">{rupees(variant.price)}</span>
          <div className="pos-quantity">
            <button type="button" className="pos-minus" aria-label={`Decrease ${product.name} ${label}`} disabled={busy || pending || !canAdd || quantity === 0} onClick={() => onQuantityChange(variant, -1)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
            </button>
            <output aria-label={`${product.name} ${label} quantity`}>{quantity}</output>
            <button type="button" className="pos-plus" aria-label={`Increase ${product.name} ${label}`} disabled={busy || pending || !canAdd || quantity >= 50} onClick={() => onQuantityChange(variant, 1)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            </button>
          </div>
        </div>;
      })}
    </div>
  </section>;
}
