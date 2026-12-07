import { useState } from 'react';
import Select from './Select.jsx';

export default function OfferMenuPicker({ catalog, scope, selected, onScopeChange, onChange }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [review, setReview] = useState(false);
  const items = scope === 'ITEMS';
  const noun = items ? 'items' : 'categories';
  const options = items
    ? catalog.menu.map(item => ({ id: item.id, name: item.name, detail: `${item.size || 'Standard'} · ${item.category}`, category: item.category }))
    : catalog.categories.map(category => ({ id: category.name, name: category.name, detail: category.type }));
  const selectedIds = new Set(selected);
  // Keep saved selections removable even when an item has left the catalog.
  const knownIds = new Set(options.map(option => option.id));
  const allOptions = [...options, ...selected.filter(id => !knownIds.has(id)).map(id => ({ id, name: items ? 'Unavailable menu item' : id, detail: 'No longer in the menu' }))];
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter(option => (!category || option.category === category)
    && words.every(word => `${option.name} ${option.detail}`.toLowerCase().includes(word)));
  const visible = review ? allOptions.filter(option => selectedIds.has(option.id)) : matches;
  const resetFilters = () => { setSearch(''); setCategory(''); };
  const toggle = id => onChange(selectedIds.has(id) ? selected.filter(value => value !== id) : [...selected, id]);
  const allSelected = matches.length > 0 && matches.every(option => selectedIds.has(option.id));

  return <section className="space-y-3" aria-label="Choose menu for this offer">
    <div>
      <h4 className="text-sm font-semibold">Choose a category or pick individual items</h4>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {[['CATEGORIES', 'By category', 'For example, all Beer'], ['ITEMS', 'Pick items', 'Choose drinks, food & sizes']].map(([value, title, description]) =>
          <button key={value} type="button" aria-pressed={scope === value}
            onClick={() => { onScopeChange(value); resetFilters(); setReview(false); }}
            className={`min-h-[72px] rounded-xl border p-3 text-left transition-colors ${scope === value ? 'border-accent bg-accent/10' : 'border-line/20 bg-tint/5 hover:bg-tint/10'}`}>
            <span className={`block text-sm font-bold ${scope === value ? 'text-accent' : ''}`}>{title}</span>
            <span className="mt-1 block text-xs text-content/65">{description}</span>
          </button>)}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-content/65">{items ? 'Each size is separate. Select the sizes you want to discount.' : 'The offer covers every item and size in the categories you select.'}</p>
    </div>

    <div className="overflow-hidden rounded-2xl border border-line/20">
      <div className="space-y-3 border-b border-line/10 bg-tint/5 p-3">
        <div className="flex gap-2" aria-label="Selection view">
          <button type="button" aria-pressed={!review} onClick={() => setReview(false)} className={`min-h-[44px] flex-1 rounded-lg px-2 text-sm font-semibold ${!review ? 'bg-accent/10 text-accent' : 'text-content/65'}`}>Browse menu</button>
          <button type="button" aria-pressed={review} onClick={() => setReview(true)} className={`min-h-[44px] flex-1 rounded-lg px-2 text-sm font-semibold ${review ? 'bg-accent/10 text-accent' : 'text-content/65'}`}>Selected ({selected.length})</button>
        </div>
        {!review && <>
          <div className="relative">
            <input type="search" aria-label={items ? 'Search items or sizes' : 'Search categories'} className="input !min-h-[48px] !pr-16 !text-base" placeholder={items ? 'Search name, size or category' : 'Search categories, e.g. Beer'} value={search} onChange={event => setSearch(event.target.value)} />
            {search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')} className="absolute inset-y-0 right-1 min-w-[52px] text-xs font-semibold text-accent">Clear</button>}
          </div>
          {items && <Select ariaLabel="Filter items by category" value={category} onChange={setCategory} options={[{ value: '', label: 'All categories' }, ...[...new Set(catalog.menu.map(item => item.category))].sort().map(name => ({ value: name, label: name }))]} />}
        </>}
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <p role="status" className="text-xs text-content/65">{review ? `${selected.length} ${noun} selected` : `${matches.length} ${noun} found`}</p>
          {!review && matches.length > 0 && <button type="button" disabled={allSelected} className="min-h-[44px] text-xs font-semibold text-accent disabled:opacity-50" onClick={() => onChange([...new Set([...selected, ...matches.map(option => option.id)])])}>{allSelected ? 'All shown selected' : `Select all shown (${matches.length})`}</button>}
          {review && <span className="py-3 text-xs text-content/65">Uncheck to remove</span>}
        </div>
      </div>
      <div className="max-h-80 overflow-y-auto p-2" aria-label={review ? 'Selected menu' : 'Menu results'}>
        {visible.map(option => <label key={option.id} className={`mb-1 flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors last:mb-0 ${selectedIds.has(option.id) ? 'border-accent/30 bg-accent/10' : 'border-transparent hover:bg-tint/5'}`}>
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-violet-600" checked={selectedIds.has(option.id)} onChange={() => toggle(option.id)} />
          <span className="min-w-0"><span className="block break-words text-sm font-semibold">{option.name}</span><span className="mt-1 block break-words text-xs text-content/65">{option.detail}</span></span>
        </label>)}
        {!visible.length && <div className="px-3 py-6 text-center">
          <p className="text-sm font-semibold">{review ? 'Nothing selected yet' : 'No matches found'}</p>
          <p className="mt-1 text-xs text-content/65">{review ? 'Browse the menu and tap a row to add it.' : 'Try a different name or clear your filters.'}</p>
          <button type="button" className="mt-2 min-h-[44px] px-3 text-sm font-semibold text-accent" onClick={() => { resetFilters(); setReview(false); }}>{review ? 'Browse menu' : 'Clear filters'}</button>
        </div>}
      </div>
      <p className="border-t border-line/10 bg-accent/5 px-3 py-3 text-xs font-semibold text-accent">{selected.length ? `✓ ${selected.length} ${noun} selected for this offer` : `Select at least one ${items ? 'item size' : 'category'} to continue`}</p>
    </div>
  </section>;
}
