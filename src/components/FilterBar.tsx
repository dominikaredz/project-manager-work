import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './ui'

export type FilterChip = {
  key: string
  label: string
  onRemove: () => void
}

export function FilterBar({
  storageKey,
  searchLabel,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  activeFilterCount,
  chips,
  panel,
  onClear,
}: {
  storageKey: string
  searchLabel: string
  searchPlaceholder: string
  searchValue: string
  onSearchChange: (value: string) => void
  activeFilterCount: number
  chips: FilterChip[]
  panel: ReactNode
  onClear: () => void
}) {
  const [expanded, setExpanded] = useState(() => {
    try { return localStorage.getItem(storageKey) === 'open' } catch { return false }
  })

  useEffect(() => {
    try { localStorage.setItem(storageKey, expanded ? 'open' : 'closed') } catch { /* Browser storage is unavailable. */ }
  }, [expanded, storageKey])

  return <div className="filter-bar">
    <div className="filter-bar-main">
      <input type="search" aria-label={searchLabel} placeholder={searchPlaceholder} value={searchValue} onChange={event => onSearchChange(event.target.value)} />
      <button className="secondary filter-toggle" type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        <Icon name="filter" size={15} />
        {activeFilterCount ? `Filters (${activeFilterCount})` : 'Filters'}
      </button>
    </div>
    {expanded && <div className="filter-panel">{panel}</div>}
    {chips.length > 0 && <div className="filter-chips">
      {chips.map(chip => <button type="button" className="filter-chip" key={chip.key} aria-label={`Remove ${chip.label}`} onClick={chip.onRemove}>
        {chip.label}<span aria-hidden="true">×</span>
      </button>)}
      <button type="button" className="link-button filter-clear" onClick={onClear}>Clear filters</button>
    </div>}
  </div>
}
