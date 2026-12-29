import { SlidersHorizontal } from 'lucide-react';
import type { Filters } from './catalogue-index';

const panelId = 'more-catalogue-filters';

/** Sits next to the search field, so the closed filters need no row of their own. */
export function CatalogueOptionsButton({ filters, open, onToggle }: { filters: Filters; open: boolean; onToggle: () => void }) {
  const count = Object.values(filters).filter(Boolean).length;
  return <button type="button" className={`secondary-button options-button${count ? ' has-filters' : ''}`} aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
    <SlidersHorizontal size={18} aria-hidden="true" />Filters{count > 0 && <span className="options-count">{count}<span className="sr-only"> active</span></span>}
  </button>;
}

export function CatalogueOptions({ filters, change, generations, gym, progress, open }: {
  filters: Filters; change: (filters: Filters) => void; generations: number[]; gym?: string; progress: boolean; open: boolean;
}) {
  const toggle = (key: Exclude<keyof Filters, 'generation'>, label: string) =>
    <button type="button" className="chip" aria-pressed={!!filters[key]}
      onClick={() => change({ ...filters, [key]: !filters[key] })}>{label}</button>;
  return <div id={panelId} className="catalogue-options" role="group" aria-label="More catalogue filters" hidden={!open}>
    <label className="generation-filter">Introduced in <select value={filters.generation ?? ''}
      onChange={event => change({ ...filters, generation: Number(event.target.value) || undefined })}>
      <option value="">Any generation</option>
      {generations.map(n => <option key={n} value={n}>Generation {n}</option>)}
    </select></label>
    {toggle('regional', 'Regional Pokédex only')}
    {toggle('fullyEvolved', 'Fully evolved')}
    {toggle('excludeLegendary', 'No legendaries')}
    {toggle('missingType', 'Adds a missing type')}
    {toggle('defensive', 'Adds a resistance')}
    {progress && toggle('noTrading', 'No trading')}
    {progress && gym && toggle('beforeGym', `Before next Gym (${gym})`)}
    {Object.values(filters).some(Boolean) && <button className="text-button" type="button" onClick={() => change({})}>Reset filters</button>}
  </div>;
}
