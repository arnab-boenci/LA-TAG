import { useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  CompanySettings,
  CompanyType,
  Gender,
  ProductTypeOption,
} from '../types';
import { sanitizePrefix, sanitizeTypeCode } from '../utils/barcode';
import {
  DEFAULT_HANDCRAFT_SIZES,
  DEFAULT_SETTINGS,
  GARMENT_SIZES,
  getCompanyType,
  getCustomSizes,
  getProductTypesForCompany,
  JEANS_SIZES,
} from '../utils/storage';

interface SettingsViewProps {
  settings: CompanySettings;
  onSave: (next: CompanySettings) => void;
  onNotify: (message: string) => void;
}

export function SettingsView({
  settings,
  onSave,
  onNotify,
}: SettingsViewProps) {
  const [newGender, setNewGender] = useState<Gender>('women');
  const [newLabel, setNewLabel] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newSize, setNewSize] = useState('');

  const activeCompanyType: CompanyType = getCompanyType(settings);
  const companyLabel = activeCompanyType === 'handcraft' ? 'Handcraft' : 'Garments';

  const updateField = <K extends keyof CompanySettings>(
    key: K,
    value: CompanySettings[K]
  ) => {
    onSave({ ...settings, [key]: value });
  };

  const handleUpdateTypeCode = (id: string, code: string) => {
    const clean = sanitizeTypeCode(code);
    onSave({
      ...settings,
      productTypes: settings.productTypes.map((t) =>
        t.id === id ? { ...t, code: clean } : t
      ),
    });
  };

  const handleUpdateTypeLabel = (id: string, label: string) => {
    onSave({
      ...settings,
      productTypes: settings.productTypes.map((t) =>
        t.id === id ? { ...t, label } : t
      ),
    });
  };

  const handleDeleteType = (id: string) => {
    const target = settings.productTypes.find((t) => t.id === id);
    if (!target) return;
    const targetCompany: CompanyType =
      target.companyType === 'handcraft' ? 'handcraft' : 'garments';
    const sameGroupCount = settings.productTypes.filter((t) => {
      const tCompany: CompanyType =
        t.companyType === 'handcraft' ? 'handcraft' : 'garments';
      return tCompany === targetCompany && t.gender === target.gender;
    }).length;
    if (sameGroupCount <= 1) {
      onNotify(
        `Keep at least one product type in ${
          target.gender === 'women' ? 'Women' : 'Men'
        } (${targetCompany === 'handcraft' ? 'Handcraft' : 'Garments'}).`
      );
      return;
    }
    onSave({
      ...settings,
      productTypes: settings.productTypes.filter((t) => t.id !== id),
    });
  };

  const handleAddType = () => {
    const label = newLabel.trim();
    const code = sanitizeTypeCode(newCode);
    if (!label || !code) {
      onNotify('Enter both a product name and suffix code.');
      return;
    }
    const created: ProductTypeOption = {
      id: `${activeCompanyType}-${newGender}-${Date.now()}`,
      gender: newGender,
      label,
      code,
      companyType: activeCompanyType,
    };
    onSave({
      ...settings,
      productTypes: [...settings.productTypes, created],
    });
    setNewLabel('');
    setNewCode('');
    onNotify(`Added ${label} (${code}) to ${companyLabel}`);
  };

  const customSizes = getCustomSizes(settings, activeCompanyType);
  const builtInSizes =
    activeCompanyType === 'handcraft' ? DEFAULT_HANDCRAFT_SIZES : GARMENT_SIZES;

  const handleAddSize = () => {
    const clean = newSize.trim();
    if (!clean) {
      onNotify('Enter a size name.');
      return;
    }
    const allExisting = [
      ...builtInSizes,
      ...(activeCompanyType === 'garments' ? JEANS_SIZES : []),
      ...customSizes,
    ];
    if (allExisting.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onNotify(`Size "${clean}" already exists for ${companyLabel}.`);
      return;
    }
    onSave({
      ...settings,
      customSizesByType: {
        garments: getCustomSizes(settings, 'garments'),
        handcraft: getCustomSizes(settings, 'handcraft'),
        [activeCompanyType]: [...customSizes, clean],
      },
    });
    setNewSize('');
    onNotify(`Added size "${clean}" to ${companyLabel}`);
  };

  const handleDeleteCustomSize = (sizeToRemove: string) => {
    onSave({
      ...settings,
      customSizesByType: {
        garments: getCustomSizes(settings, 'garments'),
        handcraft: getCustomSizes(settings, 'handcraft'),
        [activeCompanyType]: customSizes.filter((s) => s !== sizeToRemove),
      },
    });
    onNotify(`Removed size "${sizeToRemove}"`);
  };

  const handleResetDefaults = () => {
    onSave(DEFAULT_SETTINGS);
    onNotify('Restored default La Trendzo settings');
  };

  const womenTypes = getProductTypesForCompany(settings, 'women');
  const menTypes = getProductTypesForCompany(settings, 'men');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Brand & Tag Details */}
      <section className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-100">
          <div>
            <h2
              className="text-xl font-bold text-zinc-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Label & Brand Settings
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Changes update every price tag preview and PDF export immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[38px] px-3 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        {/* Company Type Selector */}
        <div className="space-y-2 pb-1">
          <span className="block text-xs font-semibold text-zinc-700">
            Company Type
          </span>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-lg max-w-sm">
            {(
              [
                { id: 'garments', label: 'Garments' },
                { id: 'handcraft', label: 'Handcraft' },
              ] as { id: CompanyType; label: string }[]
            ).map((opt) => {
              const active = activeCompanyType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateField('companyType', opt.id)}
                  aria-pressed={active}
                  className={`min-h-[42px] rounded-md text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#111111] text-white shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-zinc-500">
            Switches Women Types, Men Types, and Sizes below and across
            Generator &amp; Inventory.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="setting-company"
              className="block text-xs font-semibold text-zinc-700"
            >
              Company Name
            </label>
            <input
              id="setting-company"
              type="text"
              value={settings.companyName}
              onChange={(e) => updateField('companyName', e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 text-sm font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="setting-tagline"
              className="block text-xs font-semibold text-zinc-700"
            >
              Brand Tagline (under logo)
            </label>
            <input
              id="setting-tagline"
              type="text"
              placeholder="A Fashion For Everyone"
              value={settings.tagline}
              onChange={(e) => updateField('tagline', e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 text-sm font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="setting-prefix"
              className="block text-xs font-semibold text-zinc-700"
            >
              Barcode Prefix
            </label>
            <input
              id="setting-prefix"
              type="text"
              value={settings.barcodePrefix}
              onChange={(e) =>
                updateField('barcodePrefix', sanitizePrefix(e.target.value))
              }
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 font-mono text-sm font-semibold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="setting-address"
              className="block text-xs font-semibold text-zinc-700"
            >
              Manufacturer Address
            </label>
            <input
              id="setting-address"
              type="text"
              value={settings.manufacturerAddress}
              onChange={(e) =>
                updateField('manufacturerAddress', e.target.value)
              }
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="setting-origin"
              className="block text-xs font-semibold text-zinc-700"
            >
              Origin Line
            </label>
            <input
              id="setting-origin"
              type="text"
              value={settings.originLine}
              onChange={(e) => updateField('originLine', e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-zinc-700">
              Company Registration (® Sign)
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 rounded-lg min-h-[44px]">
              <button
                type="button"
                onClick={() => updateField('isRegistered', true)}
                aria-pressed={settings.isRegistered !== false}
                className={`rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  settings.isRegistered !== false
                    ? 'bg-[#111111] text-white shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Registered (®)
              </button>
              <button
                type="button"
                onClick={() => updateField('isRegistered', false)}
                aria-pressed={settings.isRegistered === false}
                className={`rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  settings.isRegistered === false
                    ? 'bg-[#111111] text-white shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Not Registered
              </button>
            </div>
          </div>
        </div>

        <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-zinc-200 cursor-pointer hover:bg-zinc-50">
            <input
              type="checkbox"
              checked={settings.showTaxNote}
              onChange={(e) => updateField('showTaxNote', e.target.checked)}
              className="w-4 h-4 accent-[#111111]"
            />
            <span className="text-xs font-medium text-zinc-800">
              Show &quot;Incl. of all taxes&quot;
            </span>
          </label>

          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-zinc-200 cursor-pointer hover:bg-zinc-50">
            <input
              type="checkbox"
              checked={settings.showBorderFrame}
              onChange={(e) => updateField('showBorderFrame', e.target.checked)}
              className="w-4 h-4 accent-[#111111]"
            />
            <span className="text-xs font-medium text-zinc-800">
              Show outer border frame
            </span>
          </label>

          <label className="flex items-center gap-2.5 p-3 rounded-lg border border-zinc-200 cursor-pointer hover:bg-zinc-50">
            <input
              type="checkbox"
              checked={settings.showGenderLabel}
              onChange={(e) => updateField('showGenderLabel', e.target.checked)}
              className="w-4 h-4 accent-[#111111]"
            />
            <span className="text-xs font-medium text-zinc-800">
              Show Women/Men &amp; code
            </span>
          </label>
        </div>
      </section>

      {/* Product Type Suffix Codes Manager (scoped to active Company Type) */}
      <section className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-zinc-100">
          <div>
            <h2
              className="text-lg font-bold text-zinc-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {companyLabel} — Product Types &amp; Barcode Codes
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Customize Women Types and Men Types specifically for {companyLabel}.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg self-start">
            {(['garments', 'handcraft'] as CompanyType[]).map((ct) => (
              <button
                key={ct}
                type="button"
                onClick={() => updateField('companyType', ct)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  activeCompanyType === ct
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {ct}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            { title: `Women Types (W) · ${companyLabel}`, list: womenTypes },
            { title: `Men Types (M) · ${companyLabel}`, list: menTypes },
          ].map(({ title, list }) => (
            <div key={title} className="space-y-2.5">
              <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                {title}
              </h3>
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg overflow-hidden">
                {list.map((type) => (
                  <div
                    key={type.id}
                    className="flex items-center gap-2 p-2 bg-white"
                  >
                    <input
                      type="text"
                      value={type.label}
                      aria-label={`${type.label} name`}
                      onChange={(e) =>
                        handleUpdateTypeLabel(type.id, e.target.value)
                      }
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-md border border-zinc-200 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                    />
                    <input
                      type="text"
                      value={type.code}
                      aria-label={`${type.label} barcode code`}
                      onChange={(e) =>
                        handleUpdateTypeCode(type.id, e.target.value)
                      }
                      className="w-16 h-9 px-2 text-center rounded-md border border-zinc-200 font-mono text-xs font-bold text-zinc-900 uppercase focus:outline-none focus:ring-2 focus:ring-[#111111]"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteType(type.id)}
                      aria-label={`Delete ${type.label}`}
                      className="w-9 h-9 flex items-center justify-center rounded-md text-zinc-400 hover:text-red-700 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Add Custom Type */}
        <div className="pt-4 border-t border-zinc-100 space-y-2.5">
          <h3 className="text-xs font-semibold text-zinc-700">
            Add New {companyLabel} Product Type
          </h3>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <select
              value={newGender}
              onChange={(e) => setNewGender(e.target.value as Gender)}
              aria-label="Category for new product type"
              className="min-h-[42px] px-3 rounded-lg border border-zinc-300 bg-white text-sm font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            >
              <option value="women">Women</option>
              <option value="men">Men</option>
            </select>
            <input
              type="text"
              placeholder={
                activeCompanyType === 'handcraft'
                  ? 'Product name (e.g. Pottery Vase)'
                  : 'Product name (e.g. Dupatta)'
              }
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="flex-1 min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
            <input
              type="text"
              placeholder={
                activeCompanyType === 'handcraft'
                  ? 'Code (e.g. WHP)'
                  : 'Code (e.g. WD)'
              }
              value={newCode}
              onChange={(e) => setNewCode(sanitizeTypeCode(e.target.value))}
              className="sm:w-32 min-h-[42px] px-3 rounded-lg border border-zinc-300 font-mono text-sm font-semibold uppercase text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
            <button
              type="button"
              onClick={handleAddType}
              className="min-h-[42px] px-4 rounded-lg bg-[#111111] text-white text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Type
            </button>
          </div>
        </div>
      </section>

      {/* Sizes Manager (scoped to active Company Type) */}
      <section className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="pb-4 border-b border-zinc-100">
          <h2
            className="text-lg font-bold text-zinc-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {companyLabel} — Sizes
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Built-in sizes are always available. Add custom sizes below (for
            example,{' '}
            {activeCompanyType === 'handcraft'
              ? 'Mini, 6×8 in, Standard'
              : '5XL, 42, 44, Kids'}
            ) to use them in Generator and Inventory.
          </p>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-zinc-600">
              Built-in Sizes
            </div>
            <div className="text-xs font-mono text-zinc-700 leading-relaxed">
              {builtInSizes.join(' · ')}
              {activeCompanyType === 'garments' && (
                <span className="text-zinc-500">
                  {' '}
                  (Jeans: {JEANS_SIZES.join(' · ')})
                </span>
              )}
            </div>
          </div>

          {customSizes.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-zinc-100">
              <div className="text-xs font-semibold text-zinc-600">
                Custom Added Sizes
              </div>
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-lg overflow-hidden max-w-md">
                {customSizes.map((sz) => (
                  <div
                    key={sz}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-white"
                  >
                    <span className="font-mono text-sm font-semibold text-zinc-900">
                      {sz}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomSize(sz)}
                      aria-label={`Delete size ${sz}`}
                      className="w-8 h-8 flex items-center justify-center rounded-md text-zinc-400 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-zinc-100 space-y-2.5">
          <h3 className="text-xs font-semibold text-zinc-700">
            Add New {companyLabel} Size
          </h3>
          <div className="flex flex-col sm:flex-row gap-2.5 max-w-md">
            <input
              type="text"
              placeholder={
                activeCompanyType === 'handcraft'
                  ? 'e.g. Mini or 10×12 in'
                  : 'e.g. 5XL or 42'
              }
              value={newSize}
              onChange={(e) => setNewSize(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSize();
                }
              }}
              className="flex-1 min-h-[42px] px-3 rounded-lg border border-zinc-300 font-mono text-sm text-zinc-900 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#111111]"
            />
            <button
              type="button"
              onClick={handleAddSize}
              className="min-h-[42px] px-4 rounded-lg bg-[#111111] text-white text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Size
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
