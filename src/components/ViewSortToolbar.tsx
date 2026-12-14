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
      {/* Display View Switcher: Large Cards | Small Cards | List */}
      <div
        role="group"
        aria-label="Card display layout"
        className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#131518] p-1"
      >
        <button
          id={`${idPrefix}-view-large`}
          type="button"
          aria-pressed={viewMode === 'large'}
          title="Large Cards"
          onClick={() => onChangeViewMode('large')}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
            viewMode === 'large'
              ? 'bg-[#262a31] text-[#ece9e2] shadow-sm'
              : 'text-[#9e9a90] hover:text-[#ece9e2]'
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
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
            viewMode === 'small'
              ? 'bg-[#262a31] text-[#ece9e2] shadow-sm'
              : 'text-[#9e9a90] hover:text-[#ece9e2]'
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
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
            viewMode === 'list'
              ? 'bg-[#262a31] text-[#ece9e2] shadow-sm'
              : 'text-[#9e9a90] hover:text-[#ece9e2]'
          }`}
        >
          <List className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">List</span>
        </button>
      </div>

      {/* Sort / Grouping Switcher: By Type | A–Z */}
      <div
        role="group"
        aria-label="Card sort and grouping"
        className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#131518] p-1"
      >
        <button
          id={`${idPrefix}-sort-type`}
          type="button"
          aria-pressed={sortMode === 'type'}
          title="Group by card type"
          onClick={() => onChangeSortMode('type')}
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
            sortMode === 'type'
              ? 'bg-[#262a31] text-[#ece9e2] shadow-sm'
              : 'text-[#9e9a90] hover:text-[#ece9e2]'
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
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
            sortMode === 'alpha'
              ? 'bg-[#262a31] text-[#ece9e2] shadow-sm'
              : 'text-[#9e9a90] hover:text-[#ece9e2]'
          }`}
        >
          <ArrowDownAZ className="h-3.5 w-3.5" />
          <span>A–Z</span>
        </button>
      </div>
    </div>
  )
}
