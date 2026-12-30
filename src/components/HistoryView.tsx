import { useMemo, useState } from 'react';
import { Download, ListPlus, Search, Trash2 } from 'lucide-react';
import { CompanySettings, SavedTagRecord } from '../types';
import { formatMrpDisplay, formatRelativeDate } from '../utils/barcode';
import { getLabelSizeOption } from '../utils/labelSizes';
import { exportTagsToPdf } from '../utils/pdfExport';

interface HistoryViewProps {
  items: SavedTagRecord[];
  settings: CompanySettings;
  onLoadItem: (item: SavedTagRecord) => void;
  onAddToBatch: (item: SavedTagRecord) => void;
  onDeleteItem: (id: string) => void;
  onClearHistory: () => void;
  onGoToGenerator: () => void;
  onNotify: (message: string) => void;
}

export function HistoryView({
  items,
  settings,
  onLoadItem,
  onAddToBatch,
  onDeleteItem,
  onClearHistory,
  onGoToGenerator,
  onNotify,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'women' | 'men'>(
    'all'
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (genderFilter !== 'all' && it.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        it.barcode.toLowerCase().includes(q) ||
        it.productTypeLabel.toLowerCase().includes(q) ||
        it.productCode.toLowerCase().includes(q) ||
        it.size.toLowerCase().includes(q) ||
        (it.colour || '').toLowerCase().includes(q) ||
        (it.mfgYear || '').toLowerCase().includes(q)
      );
    });
  }, [items, query, genderFilter]);

  const handleQuickPdf = async (item: SavedTagRecord) => {
    try {
      const opt = getLabelSizeOption(
        settings.pdfSizeId || settings.tagSize || '2x3'
      );
      await exportTagsToPdf([item], settings, 'thermal-roll', {
        pdfSizeId: opt.id,
      });
      onNotify(`Downloaded ${item.barcode} (${opt.shortLabel} PDF)`);
    } catch {
      onNotify('Could not download PDF.');
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-white border border-zinc-200 rounded-xl p-10 sm:p-14 text-center max-w-2xl mx-auto">
        <h2
          className="text-xl font-bold text-zinc-900"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          No generated tags yet
        </h2>
        <p className="text-sm text-zinc-600 mt-2 max-w-md mx-auto">
          Every time you download or print a tag, it is saved locally on this
          device so you can reprint or duplicate it in one tap.
        </p>
        <button
          type="button"
          onClick={onGoToGenerator}
          className="mt-6 min-h-[44px] px-5 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          Create First Tag
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2
            className="text-xl font-bold text-zinc-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Recent Tags
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {items.length} saved locally on this device
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Search barcode or type..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-[42px] pl-9 pr-3 rounded-lg border border-zinc-200 bg-zinc-50 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#111111] focus:bg-white w-full sm:w-56"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
            {(['all', 'women', 'men'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setGenderFilter(f)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  genderFilter === f
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClearHistory}
            className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            No matching tags found.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono text-sm font-bold text-zinc-900">
                      {item.barcode}
                    </span>
                    <span className="text-zinc-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-sm font-medium text-zinc-800">
                      {item.productTypeLabel}
                    </span>
                    <span className="text-zinc-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-xs font-semibold text-zinc-700">
                      Size {item.size === 'FREE' ? 'Free' : item.size}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500 mt-1 tabular-nums">
                    {item.gender === 'women' ? 'Women' : 'Men'}
                    {item.colour?.trim() ? ` · ${item.colour.trim()}` : ''}
                    {item.mfgYear?.trim() ? ` · MFG ${item.mfgYear.trim()}` : ''} · MRP{' '}
                    {formatMrpDisplay(item.mrp, settings.currencySymbol)} ·{' '}
                    {item.copies} {item.copies === 1 ? 'copy' : 'copies'} ·{' '}
                    {formatRelativeDate(item.createdAt)}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadItem(item)}
                    className="min-h-[38px] px-3 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-100 transition-colors cursor-pointer"
                  >
                    Reuse
                  </button>
                  <button
                    type="button"
                    title="Add to batch queue"
                    onClick={() => {
                      onAddToBatch({
                        ...item,
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      });
                      onNotify(`Added ${item.barcode} to batch queue`);
                    }}
                    className="min-h-[38px] w-9 flex items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Download PDF"
                    onClick={() => handleQuickPdf(item)}
                    className="min-h-[38px] w-9 flex items-center justify-center rounded-lg bg-[#111111] text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Remove from history"
                    onClick={() => onDeleteItem(item.id)}
                    className="min-h-[38px] w-9 flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
