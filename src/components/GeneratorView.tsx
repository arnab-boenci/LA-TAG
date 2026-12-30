import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Minus,
  Plus,
  Printer,
  ListPlus,
  RotateCcw,
} from 'lucide-react';
import {
  CompanySettings,
  GarmentSize,
  Gender,
  PrintRotation,
  ProductTypeOption,
  SavedTagRecord,
  TagDraft,
  TagSizePreset,
} from '../types';
import {
  buildBarcodeValue,
  sanitizeProductCode,
} from '../utils/barcode';
import { getLabelSizeOption } from '../utils/labelSizes';
import { exportTagsToPdf } from '../utils/pdfExport';
import {
  COMMON_COLOURS,
  getProductTypesForCompany,
  getSizesForType,
} from '../utils/storage';
import { PdfSizeSelect } from './PdfSizeSelect';
import { PriceTagPreview } from './PriceTagPreview';

interface GeneratorViewProps {
  draft: TagDraft;
  settings: CompanySettings;
  onChangeDraft: (next: TagDraft) => void;
  onChangeRotation: (rotation: PrintRotation) => void;
  onChangeTagSize: (tagSize: TagSizePreset) => void;
  onChangePdfSize: (pdfSizeId: string) => void;
  onAddToBatch: (record: SavedTagRecord) => void;
  onRecordHistory: (record: SavedTagRecord) => void;
  onPrintSingle: (record: SavedTagRecord) => void;
  onNotify: (message: string) => void;
}

export function GeneratorView({
  draft,
  settings,
  onChangeDraft,
  onChangeRotation,
  onChangeTagSize,
  onChangePdfSize,
  onAddToBatch,
  onRecordHistory,
  onPrintSingle,
  onNotify,
}: GeneratorViewProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [copiedBarcode, setCopiedBarcode] = useState(false);
  const [previewMode, setPreviewMode] = useState<'tag' | 'roll'>('tag');

  const tagSize: TagSizePreset = settings.tagSize || '2x3';
  const isTall = tagSize === '2x4';
  const selectedPdfOption = getLabelSizeOption(settings.pdfSizeId || tagSize);
  const rotation: PrintRotation = settings.printRotation || 'cw90';
  const rollRotation: PrintRotation = rotation === 'none' ? 'cw90' : rotation;

  const filteredTypes: ProductTypeOption[] = getProductTypesForCompany(
    settings,
    draft.gender
  );

  const selectedType =
    filteredTypes.find((t) => t.id === draft.productTypeId) ||
    filteredTypes[0] || {
      id: 'default',
      gender: draft.gender,
      label: draft.gender === 'women' ? 'Kurti' : 'T-Shirt',
      code: draft.gender === 'women' ? 'WK' : 'MT',
      companyType: settings.companyType || 'garments',
    };

  const cleanCode = sanitizeProductCode(draft.productCode);
  const effectiveCode = cleanCode || '123';
  const barcodeValue = buildBarcodeValue(
    settings.barcodePrefix,
    effectiveCode,
    selectedType.code
  );

  const buildRecord = (): SavedTagRecord => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    gender: draft.gender,
    productTypeId: selectedType.id,
    productTypeLabel: selectedType.label,
    typeCode: selectedType.code,
    size: draft.size,
    mrp: draft.mrp.trim() || '0',
    productCode: effectiveCode,
    colour: draft.colour.trim(),
    mfgYear: draft.mfgYear.trim(),
    barcode: barcodeValue,
    copies: Math.max(1, Math.min(200, draft.copies || 1)),
    createdAt: Date.now(),
  });

  const selectedIsJeans =
    (settings.companyType || 'garments') !== 'handcraft' &&
    selectedType.label.trim().toLowerCase().includes('jeans');
  const availableSizes: GarmentSize[] = getSizesForType(settings, selectedType);

  const resolveSizeForType = (
    targetType: ProductTypeOption | undefined,
    currentSize: GarmentSize
  ): GarmentSize => {
    const nextList = getSizesForType(settings, targetType);
    if (nextList.includes(currentSize)) return currentSize;
    return nextList[0] || 'Free';
  };

  const handleGenderChange = (gender: Gender) => {
    const nextTypes = getProductTypesForCompany(settings, gender);
    const nextType = nextTypes[0];
    onChangeDraft({
      ...draft,
      gender,
      productTypeId: nextType?.id || '',
      size: resolveSizeForType(nextType, draft.size),
    });
  };

  const handleDownloadSelectedPdf = async () => {
    setIsExporting(true);
    try {
      const record = buildRecord();
      const count = await exportTagsToPdf([record], settings, 'thermal-roll', {
        pdfSizeId: selectedPdfOption.id,
        rotation: selectedPdfOption.isRollRotated ? rollRotation : 'none',
      });
      onRecordHistory(record);
      onNotify(
        `Downloaded ${count} label${count > 1 ? 's' : ''} (${selectedPdfOption.shortLabel} PDF)`
      );
    } catch {
      onNotify('Could not generate PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadA4 = async () => {
    setIsExporting(true);
    try {
      const record = buildRecord();
      const count = await exportTagsToPdf([record], settings, 'a4-sheet', {
        pdfSizeId: selectedPdfOption.id,
      });
      onRecordHistory(record);
      onNotify(
        `Downloaded ${count} label${count > 1 ? 's' : ''} (${selectedPdfOption.artWidthIn}"×${selectedPdfOption.artHeightIn}" A4 sheet PDF)`
      );
    } catch {
      onNotify('Could not generate PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleAddToBatch = () => {
    const record = buildRecord();
    onAddToBatch(record);
    onNotify(`Added ${record.copies}× ${record.barcode} to batch queue`);
  };

  const handlePrint = () => {
    const record = buildRecord();
    onRecordHistory(record);
    onPrintSingle(record);
  };

  const handleCopyBarcode = async () => {
    try {
      await navigator.clipboard.writeText(barcodeValue);
      setCopiedBarcode(true);
      setTimeout(() => setCopiedBarcode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleReset = () => {
    onChangeDraft({
      ...draft,
      productCode: '',
      mrp: '',
      colour: '',
      mfgYear: '',
      copies: 1,
    });
  };

  const setCopies = (val: number) => {
    const clamped = Math.max(1, Math.min(200, val));
    onChangeDraft({ ...draft, copies: clamped });
  };

  const tagHeightIn = isTall ? 4 : 3;
  const tagPreviewData = {
    gender: draft.gender,
    productTypeLabel: selectedType.label,
    size: draft.size,
    mrp: draft.mrp || '0',
    productCode: effectiveCode,
    colour: draft.colour,
    mfgYear: draft.mfgYear,
    barcode: barcodeValue,
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* LEFT: Single-Screen Input Form */}
      <section className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-zinc-100">
          <div>
            <h1
              className="text-xl font-bold text-zinc-900 leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Create Price Tag
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              2×2&quot; to 4×6&quot; tags · Roll output ready
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[38px] px-3 flex items-center gap-1.5 rounded-lg text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear
          </button>
        </div>

        {/* Gender Segmented Toggle */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-zinc-700">
            Category
          </label>
          <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg">
            {(['women', 'men'] as Gender[]).map((g) => {
              const active = draft.gender === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleGenderChange(g)}
                  className={`min-h-[44px] rounded-md text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#111111] text-white shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {g === 'women' ? 'Women (W)' : 'Men (M)'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Type Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-zinc-700">
              Product Type
            </label>
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              Suffix: {selectedType.code}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {filteredTypes.map((type) => {
              const active = selectedType.id === type.id;
              return (
                <button
                  key={type.id}
                  type="button"
                  onClick={() =>
                    onChangeDraft({
                      ...draft,
                      productTypeId: type.id,
                      size: resolveSizeForType(type, draft.size),
                    })
                  }
                  className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-center ${
                    active
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
                  }`}
                >
                  <span className="text-[13px] font-semibold leading-tight truncate">
                    {type.label}
                  </span>
                  <span
                    className={`text-[11px] font-mono leading-tight mt-0.5 ${
                      active ? 'text-zinc-300' : 'text-zinc-500'
                    }`}
                  >
                    {type.code}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Size Selector (26–40 for Jeans, XXS–FREE for other garments) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-zinc-700">
              {selectedIsJeans ? 'Waist Size (Jeans)' : 'Product Size'}
            </label>
            {selectedIsJeans && (
              <span className="text-[11px] font-mono text-zinc-500">
                Inches
              </span>
            )}
          </div>
          <div
            className={`grid gap-2 ${
              selectedIsJeans ? 'grid-cols-4' : 'grid-cols-5'
            }`}
          >
            {availableSizes.map((size: GarmentSize) => {
              const active = draft.size === size;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={() => onChangeDraft({ ...draft, size })}
                  className={`min-h-[44px] rounded-lg border text-sm font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#111111] bg-[#111111] text-white'
                      : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400'
                  }`}
                >
                  {size === 'FREE' ? 'Free' : size}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Code & MRP Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="product-code-input"
              className="block text-xs font-semibold text-zinc-700"
            >
              Product Code
            </label>
            <input
              id="product-code-input"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              placeholder="e.g. 123"
              value={draft.productCode}
              onChange={(e) =>
                onChangeDraft({
                  ...draft,
                  productCode: sanitizeProductCode(e.target.value),
                })
              }
              className="w-full min-h-[46px] px-3.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 font-mono text-base font-semibold tracking-wide placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#111111] focus:border-[#111111]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="product-mrp-input"
              className="block text-xs font-semibold text-zinc-700"
            >
              MRP ({settings.currencySymbol})
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 font-mono font-semibold select-none">
                {settings.currencySymbol}
              </span>
              <input
                id="product-mrp-input"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="999"
                value={draft.mrp}
                onChange={(e) =>
                  onChangeDraft({ ...draft, mrp: e.target.value })
                }
                className="w-full min-h-[46px] pl-8 pr-3.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 font-mono text-base font-semibold tabular-nums placeholder:text-zinc-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#111111] focus:border-[#111111]"
              />
            </div>
          </div>
        </div>

        {/* Optional Colour & Manufacturing Year Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="product-colour-input"
              className="block text-xs font-semibold text-zinc-700"
            >
              Colour{' '}
              <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <input
              id="product-colour-input"
              type="text"
              list="colour-suggestions"
              placeholder="e.g. Navy Blue"
              value={draft.colour}
              onChange={(e) =>
                onChangeDraft({ ...draft, colour: e.target.value })
              }
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#111111] focus:border-[#111111]"
            />
            <datalist id="colour-suggestions">
              {COMMON_COLOURS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="product-mfg-year-input"
              className="block text-xs font-semibold text-zinc-700"
            >
              Mfg Year{' '}
              <span className="font-normal text-zinc-400">(optional)</span>
            </label>
            <input
              id="product-mfg-year-input"
              type="text"
              inputMode="text"
              placeholder="e.g. 2026"
              value={draft.mfgYear}
              onChange={(e) =>
                onChangeDraft({ ...draft, mfgYear: e.target.value })
              }
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 bg-white text-zinc-900 font-mono text-sm placeholder:text-zinc-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#111111] focus:border-[#111111]"
            />
          </div>
        </div>

        {/* Print Copies Stepper */}
        <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
          <div>
            <label
              htmlFor="copies-input"
              className="block text-xs font-semibold text-zinc-700"
            >
              Print Copies
            </label>
            <span className="text-[11px] text-zinc-500">
              Pages in exported PDF
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCopies((draft.copies || 1) - 1)}
              aria-label="Decrease copies"
              className="w-10 h-10 flex items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-100 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              id="copies-input"
              type="number"
              min="1"
              max="200"
              value={draft.copies}
              onChange={(e) => setCopies(parseInt(e.target.value, 10) || 1)}
              className="w-14 h-10 text-center rounded-lg border border-zinc-300 bg-white font-mono text-sm font-semibold text-zinc-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
            <button
              type="button"
              onClick={() => setCopies((draft.copies || 1) + 1)}
              aria-label="Increase copies"
              className="w-10 h-10 flex items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-100 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <div className="hidden sm:flex items-center gap-1 ml-1">
              {[5, 10, 20].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCopies(preset)}
                  className={`h-10 px-2.5 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                    draft.copies === preset
                      ? 'bg-zinc-900 text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* RIGHT: Live Preview Workbench (2×3 / 3×2 Roll & 2×4 / 4×2 Roll) */}
      <section className="lg:col-span-7 flex flex-col gap-5 lg:sticky lg:top-[84px]">
        <div className="workbench-grid bg-[#EAEAEF] border border-zinc-200 rounded-xl p-5 sm:p-7 flex flex-col items-center justify-center">
          {/* Preview Mode & Tag Size Switchers */}
          <div className="w-full max-w-[490px] flex flex-wrap items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-1 p-1 bg-zinc-200/80 rounded-lg">
              <button
                type="button"
                onClick={() => setPreviewMode('tag')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  previewMode === 'tag'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Tag View (2×{tagHeightIn}&quot;)
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('roll')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  previewMode === 'roll'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Roll Output ({tagHeightIn}×2&quot;)
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-zinc-200/80 rounded-lg">
              {(['2x3', '2x4'] as TagSizePreset[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChangeTagSize(sz)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    tagSize === sz
                      ? 'bg-[#111111] text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {sz === '2x3' ? '2×3"' : '2×4"'}
                </button>
              ))}
            </div>
          </div>

          {previewMode === 'tag' ? (
            <>
              {/* Top Dimension Ruler */}
              <div className="w-full max-w-[260px] flex items-center gap-2 mb-2.5 text-[11px] font-mono text-zinc-500 tabular-nums">
                <span className="flex-1 h-px bg-zinc-400/70" />
                <span className="whitespace-nowrap">2.00 in · 50.8 mm</span>
                <span className="flex-1 h-px bg-zinc-400/70" />
              </div>

              <div className="w-full max-w-[296px] flex items-stretch justify-center gap-2.5">
                <div
                  className={`w-full ${
                    isTall ? 'max-w-[235px]' : 'max-w-[260px]'
                  } bg-white shadow-[0_14px_34px_-12px_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.08)] rounded-[3px] overflow-hidden`}
                >
                  <PriceTagPreview
                    data={tagPreviewData}
                    settings={settings}
                    tagSize={tagSize}
                  />
                </div>

                <div className="hidden sm:flex flex-col items-center justify-center gap-2 text-[11px] font-mono text-zinc-500 tabular-nums shrink-0 w-6">
                  <span className="w-px flex-1 bg-zinc-400/70" />
                  <span
                    className="whitespace-nowrap"
                    style={{ writingMode: 'vertical-rl' }}
                  >
                    {isTall ? '4.00 in · 101.6 mm' : '3.00 in · 76.2 mm'}
                  </span>
                  <span className="w-px flex-1 bg-zinc-400/70" />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Horizontal Roll Output Preview (exact 3x2 or 4x2 rotated) */}
              <div className="w-full max-w-[460px] flex items-center gap-2 mb-2.5 text-[11px] font-mono text-zinc-500 tabular-nums">
                <span className="flex-1 h-px bg-zinc-400/70" />
                <span className="whitespace-nowrap">
                  {tagHeightIn}.00 in · Horizontal Roll Feed
                </span>
                <span className="flex-1 h-px bg-zinc-400/70" />
              </div>

              <div className="w-full flex items-center justify-center gap-2.5">
                <div
                  className={`relative w-full max-w-[460px] ${
                    isTall ? 'aspect-[2/1]' : 'aspect-[3/2]'
                  } bg-white shadow-[0_14px_34px_-12px_rgba(0,0,0,0.22),0_2px_6px_rgba(0,0,0,0.08)] rounded-[3px] overflow-hidden`}
                >
                  <div
                    className="absolute top-1/2 left-1/2"
                    style={{
                      width: isTall ? '50%' : '66.6667%',
                      height: isTall ? '200%' : '150%',
                      transform: `translate(-50%, -50%) rotate(${
                        rollRotation === 'cw90' ? 90 : -90
                      }deg)`,
                    }}
                  >
                    <PriceTagPreview
                      data={tagPreviewData}
                      settings={settings}
                      tagSize={tagSize}
                    />
                  </div>
                </div>

                <div className="hidden sm:flex flex-col items-center justify-center gap-2 text-[11px] font-mono text-zinc-500 tabular-nums shrink-0 w-6 self-stretch">
                  <span className="w-px flex-1 bg-zinc-400/70" />
                  <span
                    className="whitespace-nowrap"
                    style={{ writingMode: 'vertical-rl' }}
                  >
                    2.00 in
                  </span>
                  <span className="w-px flex-1 bg-zinc-400/70" />
                </div>
              </div>
              <p className="mt-3 text-[11px] text-zinc-600 text-center">
                Feeds out horizontally on your {tagHeightIn}×2&quot; roll — peel and stick vertically onto the 2×{tagHeightIn}&quot; tag.
              </p>
            </>
          )}

          {/* Live Barcode Breakdown Line */}
          <div className="w-full max-w-[490px] mt-5 pt-4 border-t border-zinc-300/70 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
            <div className="flex items-center gap-1.5 font-mono tabular-nums">
              <span className="text-zinc-900 font-semibold">
                {settings.barcodePrefix}
              </span>
              <span className="text-zinc-400">+</span>
              <span className="text-zinc-900 font-semibold">
                {effectiveCode}
              </span>
              <span className="text-zinc-400">+</span>
              <span className="text-zinc-900 font-semibold">
                {selectedType.code}
              </span>
              <span className="text-zinc-400">=</span>
              <span className="text-zinc-900 font-bold tracking-wide">
                {barcodeValue}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyBarcode}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 transition-colors cursor-pointer"
            >
              {copiedBarcode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Code
                </>
              )}
            </button>
          </div>
        </div>

        {/* Download & Orientation Panel */}
        <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-4">
          {/* Roll Rotation Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-100">
            <div>
              <div className="text-xs font-semibold text-zinc-800">
                Roll Rotation Direction
              </div>
              <div className="text-[11px] text-zinc-500">
                Used by the Roll Output PDFs &amp; direct thermal printing
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg self-start sm:self-auto">
              {(
                [
                  { id: 'cw90', label: '90° CW' },
                  { id: 'ccw90', label: '90° CCW' },
                  { id: 'none', label: 'Upright' },
                ] as { id: PrintRotation; label: string }[]
              ).map((opt) => {
                const active = rotation === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeRotation(opt.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#111111] text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* PDF Size Dropdown + Single Download Button */}
          <div className="space-y-2">
            <label
              htmlFor="generator-pdf-size"
              className="block text-xs font-semibold text-zinc-700"
            >
              Download PDF Size ({draft.copies || 1}{' '}
              {(draft.copies || 1) === 1 ? 'label' : 'labels'})
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <PdfSizeSelect
                id="generator-pdf-size"
                value={selectedPdfOption.id}
                onChange={onChangePdfSize}
                className="flex-1"
              />
              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadSelectedPdf}
                className="min-h-[44px] px-5 rounded-lg bg-[#111111] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-zinc-800 active:scale-[0.99] transition-all disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                Download {selectedPdfOption.shortLabel} PDF
              </button>
            </div>
          </div>

          {/* Secondary Actions */}
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleAddToBatch}
              className="min-h-[42px] px-3 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-zinc-50 hover:border-zinc-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ListPlus className="w-4 h-4 shrink-0" />
              Add to Batch
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadA4}
              className="min-h-[42px] px-3 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-zinc-50 hover:border-zinc-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              A4 Sheet
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[42px] px-3 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-zinc-50 hover:border-zinc-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" />
              Print
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
