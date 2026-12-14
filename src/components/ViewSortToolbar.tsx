import { ArrowDownAZ, Grid2x2, Grid3x3, Layers, List } from 'lucide-react'
import type { CardSortMode, CardViewMode } from '../hooks/useDisplayPrefs'

type ViewSortToolbarProps = {
  viewMode: CardViewMode
  onChangeViewMode: (mode: CardViewMode) => void
  sortMode: CardSortMode
  onChangeSortMode: (mode: CardSortMode) => void
  idPrefix: string
}

export function ViewSortToolbar({
  viewMode,
  onChangeViewMode,
  sortMode,
  onChangeSortMode,
  idPrefix,
}: ViewSortToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Cut-out Display View Switcher: Large Cards | Small Cards | List */}
      <div
        role="group"
        aria-label="Card display layout"
        className="inline-flex items-center gap-1"
      >
        <button
          id={`${idPrefix}-view-large`}
          type="button"
          aria-pressed={viewMode === 'large'}
          title="Large Cards"
          onClick={() => onChangeViewMode('large')}
          className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold ${
            viewMode === 'large'
              ? 'bg-[#241C14] text-[#F5EEDB] shadow-[1px_2px_0_#9B2226]'
              : 'paper-btn-manila text-[#241C14]'
          }`}
        >
          <Grid2x2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Large Cards</span>
        </button>

        <button
          id={`${idPrefix}-view-small`}
          type="button"
          aria-pressed={viewMode === 'small'}
          title="Small Cards"
          onClick={() => onChangeViewMode('small')}
          className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold ${
            viewMode === 'small'
              ? 'bg-[#241C14] text-[#F5EEDB] shadow-[1px_2px_0_#9B2226]'
              : 'paper-btn-manila text-[#241C14]'
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Small Cards</span>
        </button>

        <button
          id={`${idPrefix}-view-list`}
          type="button"
          aria-pressed={viewMode === 'list'}
          title="List"
          onClick={() => onChangeViewMode('list')}
          className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold ${
            viewMode === 'list'
              ? 'bg-[#241C14] text-[#F5EEDB] shadow-[1px_2px_0_#9B2226]'
              : 'paper-btn-manila text-[#241C14]'
          }`}
        >
          <List className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">List</span>
        </button>
      </div>

      {/* Cut-out Sort / Grouping Switcher: By Type | A–Z */}
      <div
        role="group"
        aria-label="Card sort and grouping"
        className="inline-flex items-center gap-1"
      >
        <button
          id={`${idPrefix}-sort-type`}
          type="button"
          aria-pressed={sortMode === 'type'}
          title="Group by card type"
          onClick={() => onChangeSortMode('type')}
          className={`paper-btn inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold ${
            sortMode === 'type'
              ? 'bg-[#241C14] text-[#F5EEDB] shadow-[1px_2px_0_#9B2226]'
              : 'paper-btn-manila text-[#241C14]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>By Type</span>
        </button>

        <button
          id={`${idPrefix}-sort-alpha`}
          type="button"
          aria-pressed={sortMode === 'alpha'}
          title="Flat alphabetical sort (A–Z)"
          onClick={() => onChangeSortMode('alpha')}
          className={`paper-btn inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold ${
            sortMode === 'alpha'
              ? 'bg-[#241C14] text-[#F5EEDB] shadow-[1px_2px_0_#9B2226]'
              : 'paper-btn-manila text-[#241C14]'
          }`}
        >
          <ArrowDownAZ className="h-3.5 w-3.5" />
          <span>A–Z</span>
        </button>
      </div>
    </div>
  )
}
