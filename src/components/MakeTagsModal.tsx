import { useEffect, useState } from 'react';
import { Check, Download, ListPlus, Minus, Plus, X } from 'lucide-react';
import {
  CompanySettings,
  GarmentSize,
  Gender,
  PrintRotation,
  SavedTagRecord,
} from '../types';
import { buildBarcodeValue, formatMrpDisplay } from '../utils/barcode';
import { getLabelSizeOption } from '../utils/labelSizes';
import { exportTagsToPdf } from '../utils/pdfExport';
import { getSizesForType } from '../utils/storage';
import { PdfSizeSelect } from './PdfSizeSelect';

export interface TagSelectionSource {
  title: string;
  productCode: string;
  gender: Gender;
  productTypeId: string;
  productTypeLabel: string;
  typeCode: string;
  colour?: string;
  mfgYear?: string;
  mrp: string;
  quantities: Partial<Record<GarmentSize, number>>;
}

interface MakeTagsModalProps {
  source: TagSelectionSource | null;
  settings: CompanySettings;
  onChangePdfSize: (pdfSizeId: string) => void;
  onClose: () => void;
  onSendToBatch: (records: SavedTagRecord[]) => void;
  onNotify: (message: string) => void;
}

export function MakeTagsModal({
  source,
  settings,
  onChangePdfSize,
  onClose,
  onSendToBatch,
  onNotify,
}: MakeTagsModalProps) {
  const [selected, setSelected] = useState<Partial<Record<GarmentSize, boolean>>>({});
  const [counts, setCounts] = useState<Partial<Record<GarmentSize, number>>>({});
  const [isExporting, setIsExporting] = useState(false);

  // Only show sizes with stock > 0 (supporting default + custom + handcraft sizes)
  const getOrderedSizes = (src: TagSelectionSource): GarmentSize[] => {
    const base = getSizesForType(settings, {
      label: src.productTypeLabel,
      id: src.productTypeId,
    });
    const extraKeys = Object.keys(src.quantities).filter(
      (k) => Math.floor(Number(src.quantities[k]) || 0) > 0 && !base.includes(k)
    );
    return [...base, ...extraKeys];
  };

  const inStockSizes: GarmentSize[] = source
    ? getOrderedSizes(source).filter(
        (s) => Math.floor(Number(source.quantities[s]) || 0) > 0
      )
    : [];

  useEffect(() => {
    if (!source) return;
    const nextSel: Partial<Record<GarmentSize, boolean>> = {};
    const nextCounts: Partial<Record<GarmentSize, number>> = {};
    const activeList = getOrderedSizes(source);
    for (const s of activeList) {
      const stock = Math.max(0, Math.floor(Number(source.quantities[s]) || 0));
      if (stock > 0) {
        nextSel[s] = true;
        nextCounts[s] = stock;
      }
    }
    setSelected(nextSel);
    setCounts(nextCounts);
  }, [source]);

  if (!source) return null;

  const barcode = buildBarcodeValue(
    settings.barcodePrefix,
    source.productCode,
    source.typeCode
  );
  const selectedPdfOption = getLabelSizeOption(
    settings.pdfSizeId || settings.tagSize || '2x3'
  );
  const rollRotation: PrintRotation =
    settings.printRotation && settings.printRotation !== 'none'
      ? settings.printRotation
      : 'cw90';

  const chosenSizes = inStockSizes.filter((s) => selected[s] && (counts[s] || 0) > 0);
  const totalTags = chosenSizes.reduce((sum, s) => sum + (counts[s] || 0), 0);

  const toggleSize = (s: GarmentSize) => {
    setSelected((prev) => ({ ...prev, [s]: !prev[s] }));
  };

  const adjustCount = (s: GarmentSize, next: number) => {
    const clamped = Math.max(1, Math.min(200, Math.floor(next) || 1));
    setCounts((prev) => ({ ...prev, [s]: clamped }));
    setSelected((prev) => ({ ...prev, [s]: true }));
  };

  const selectAll = () => {
    const next: Partial<Record<GarmentSize, boolean>> = {};
    for (const s of inStockSizes) next[s] = true;
    setSelected(next);
  };

  const clearSelection = () => {
    setSelected({});
  };

  const buildRecords = (): SavedTagRecord[] =>
    chosenSizes.map((s) => ({
      id: `${Date.now()}-${source.productCode}-${s}-${Math.random().toString(36).slice(2, 6)}`,
      gender: source.gender,
      productTypeId: source.productTypeId,
      productTypeLabel: source.productTypeLabel,
      typeCode: source.typeCode,
      size: s,
      mrp: source.mrp || '0',
      productCode: source.productCode,
      colour: source.colour || '',
      mfgYear: source.mfgYear || '',
      barcode,
      copies: Math.max(1, Math.min(200, counts[s] || 1)),
      createdAt: Date.now(),
    }));

  const handleSendToBatch = () => {
    const records = buildRecords();
    if (records.length === 0) {
      onNotify('Select at least one size to print.');
      return;
    }
    onSendToBatch(records);
    onClose();
  };

  const handleDownloadSelected = async () => {
    const records = buildRecords();
    if (records.length === 0) {
      onNotify('Select at least one size to print.');
      return;
    }
    setIsExporting(true);
    try {
      const total = await exportTagsToPdf(records, settings, 'thermal-roll', {
        pdfSizeId: selectedPdfOption.id,
        rotation: selectedPdfOption.isRollRotated ? rollRotation : 'none',
      });
      onNotify(`Downloaded ${total} tags (${selectedPdfOption.shortLabel} PDF)`);
      onClose();
    } catch {
      onNotify('Could not generate PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="make-tags-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-zinc-200">
          <div className="min-w-0">
            <h2
              id="make-tags-title"
              className="text-lg font-bold text-zinc-900 truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Select Sizes for Tags
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 truncate">
              {source.title} ·{' '}
              <span className="font-mono font-semibold text-zinc-700">
                {barcode}
              </span>
              {source.colour?.trim() ? ` · ${source.colour.trim()}` : ''}
              {source.mfgYear?.trim() ? ` · MFG ${source.mfgYear.trim()}` : ''} · MRP{' '}
              {formatMrpDisplay(source.mrp || '0', settings.currencySymbol)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close size picker"
            className="w-9 h-9 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Select Controls */}
        {inStockSizes.length > 0 && (
          <div className="px-5 py-3 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-zinc-600 tabular-nums">
              Selected: <strong className="text-zinc-900">{chosenSizes.length}</strong>{' '}
              sizes · <strong className="text-zinc-900">{totalTags}</strong> tags
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={selectAll}
                className="font-semibold text-zinc-800 hover:underline cursor-pointer"
              >
                Select All
              </button>
              <span className="text-zinc-300">|</span>
              <button
                type="button"
                onClick={clearSelection}
                className="font-medium text-zinc-500 hover:text-zinc-900 hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Only In-Stock Sizes */}
        <div className="p-5 overflow-y-auto">
          {inStockSizes.length === 0 ? (
            <div className="py-10 text-center text-sm text-zinc-500">
              No sizes currently have stock for this product. Add quantity in
              Inventory first to make tags.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {inStockSizes.map((s) => {
                const stock = Math.max(
                  0,
                  Math.floor(Number(source.quantities[s]) || 0)
                );
                const isChecked = !!selected[s];
                const qty = counts[s] || 1;
                return (
                  <div
                    key={s}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                      isChecked
                        ? 'border-[#111111] bg-zinc-50'
                        : 'border-zinc-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSize(s)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 transition-colors ${
                          isChecked
                            ? 'bg-[#111111] border-[#111111] text-white'
                            : 'bg-white border-zinc-300'
                        }`}
                      >
                        {isChecked && (
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-bold text-zinc-900 leading-none">
                          {s === 'FREE' ? 'Free' : s}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-1 tabular-nums leading-none">
                          Stock: {stock}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease tag count for size ${s}`}
                        onClick={() => adjustCount(s, qty - 1)}
                        className="w-8 h-8 flex items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        max="200"
                        value={qty}
                        aria-label={`Tag count for size ${s}`}
                        onChange={(e) =>
                          adjustCount(s, parseInt(e.target.value, 10) || 1)
                        }
                        className="w-11 h-8 text-center rounded-md border border-zinc-300 bg-white font-mono text-xs font-bold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                      />
                      <button
                        type="button"
                        aria-label={`Increase tag count for size ${s}`}
                        onClick={() => adjustCount(s, qty + 1)}
                        className="w-8 h-8 flex items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: Single PDF Size Dropdown + Download + Send to Batch */}
        {inStockSizes.length > 0 && (
          <div className="px-5 py-4 border-t border-zinc-200 bg-zinc-50 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <PdfSizeSelect
                id="make-tags-pdf-size"
                value={selectedPdfOption.id}
                onChange={onChangePdfSize}
                className="flex-1 min-h-[42px] text-xs sm:text-sm"
              />
              <button
                type="button"
                disabled={isExporting || chosenSizes.length === 0}
                onClick={handleDownloadSelected}
                className="min-h-[42px] px-4 rounded-lg border border-zinc-900 bg-white text-zinc-900 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                Download {selectedPdfOption.shortLabel}
              </button>
            </div>

            <button
              type="button"
              disabled={chosenSizes.length === 0}
              onClick={handleSendToBatch}
              className="w-full min-h-[44px] px-5 rounded-lg bg-[#111111] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              <ListPlus className="w-4 h-4 shrink-0" />
              Send Selected to Batch ({totalTags} tags)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
