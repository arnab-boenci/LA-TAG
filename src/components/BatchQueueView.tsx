import { useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Minus,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { CompanySettings, SavedTagRecord } from '../types';
import { formatMrpDisplay } from '../utils/barcode';
import { getLabelSizeOption } from '../utils/labelSizes';
import { exportTagsToPdf } from '../utils/pdfExport';
import { PdfSizeSelect } from './PdfSizeSelect';

interface BatchQueueViewProps {
  items: SavedTagRecord[];
  settings: CompanySettings;
  onChangePdfSize: (pdfSizeId: string) => void;
  onUpdateCopies: (id: string, copies: number) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onLoadItem: (item: SavedTagRecord) => void;
  onPrintBatch: (items: SavedTagRecord[]) => void;
  onGoToGenerator: () => void;
  onNotify: (message: string) => void;
}

export function BatchQueueView({
  items,
  settings,
  onChangePdfSize,
  onUpdateCopies,
  onRemove,
  onClearAll,
  onLoadItem,
  onPrintBatch,
  onGoToGenerator,
  onNotify,
}: BatchQueueViewProps) {
  const [isExporting, setIsExporting] = useState(false);

  const totalLabels = items.reduce((sum, it) => sum + (it.copies || 1), 0);
  const selectedPdfOption = getLabelSizeOption(
    settings.pdfSizeId || settings.tagSize || '2x3'
  );

  const rollRotation =
    settings.printRotation && settings.printRotation !== 'none'
      ? settings.printRotation
      : 'cw90';

  const handleExport = async (mode: 'thermal-roll' | 'a4-sheet') => {
    if (items.length === 0) return;
    setIsExporting(true);
    try {
      const count = await exportTagsToPdf(items, settings, mode, {
        pdfSizeId: selectedPdfOption.id,
        rotation: selectedPdfOption.isRollRotated ? rollRotation : 'none',
      });
      onNotify(
        mode === 'thermal-roll'
          ? `Exported ${count} labels to ${selectedPdfOption.shortLabel} PDF`
          : `Exported ${count} labels to A4 sticker sheet PDF`
      );
    } catch {
      onNotify('Could not export batch PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-white border border-zinc-200 rounded-xl p-10 sm:p-14 text-center max-w-2xl mx-auto">
        <h2
          className="text-xl font-bold text-zinc-900"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Your batch queue is empty
        </h2>
        <p className="text-sm text-zinc-600 mt-2 max-w-md mx-auto">
          Use the Generator to add different products, sizes, and copy counts so
          you can export all of them together in one multi-page PDF.
        </p>
        <button
          type="button"
          onClick={onGoToGenerator}
          className="mt-6 min-h-[44px] px-5 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          Go to Generator
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Summary Bar */}
      <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2
            className="text-xl font-bold text-zinc-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Batch Print Queue
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {items.length} unique SKU{items.length === 1 ? '' : 's'} ·{' '}
            {totalLabels} total label{totalLabels === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PdfSizeSelect
            id="batch-pdf-size"
            value={selectedPdfOption.id}
            onChange={onChangePdfSize}
            className="min-h-[42px] text-xs sm:text-sm"
          />

          <button
            type="button"
            disabled={isExporting}
            onClick={() => handleExport('thermal-roll')}
            className="min-h-[42px] px-4 rounded-lg bg-[#111111] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:bg-zinc-800 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Download PDF
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => handleExport('a4-sheet')}
            className="min-h-[42px] px-3 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs sm:text-sm font-medium flex items-center gap-1.5 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            A4
          </button>

          <button
            type="button"
            onClick={() => onPrintBatch(items)}
            className="min-h-[42px] px-3 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs sm:text-sm font-medium flex items-center gap-1.5 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4 shrink-0" />
            Print
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[42px] px-2.5 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Responsive Table / List */}
      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Barcode</th>
                <th className="py-3 px-4">Size</th>
                <th className="py-3 px-4 text-right">MRP</th>
                <th className="py-3 px-4 text-center">Copies</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-sm">
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="hover:bg-zinc-50/80 transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-semibold text-zinc-900">
                      {item.productTypeLabel}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {item.gender === 'women' ? 'Women' : 'Men'} · Code{' '}
                      {item.productCode}
                      {item.colour?.trim() ? ` · ${item.colour.trim()}` : ''}
                      {item.mfgYear?.trim() ? ` · MFG ${item.mfgYear.trim()}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs sm:text-sm font-semibold text-zinc-900 whitespace-nowrap">
                    {item.barcode}
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold text-zinc-800">
                    {item.size === 'FREE' ? 'Free' : item.size}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                    {formatMrpDisplay(item.mrp, settings.currencySymbol)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease copies for ${item.barcode}`}
                        onClick={() =>
                          onUpdateCopies(
                            item.id,
                            Math.max(1, (item.copies || 1) - 1)
                          )
                        }
                        className="w-8 h-8 flex items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-9 text-center font-mono font-semibold tabular-nums">
                        {item.copies}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase copies for ${item.barcode}`}
                        onClick={() =>
                          onUpdateCopies(
                            item.id,
                            Math.min(200, (item.copies || 1) + 1)
                          )
                        }
                        className="w-8 h-8 flex items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onLoadItem(item)}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.barcode}`}
                        onClick={() => onRemove(item.id)}
                        className="w-8 h-8 flex items-center justify-center rounded-md text-zinc-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
