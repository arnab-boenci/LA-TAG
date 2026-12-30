import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Layers,
  Package,
  Settings,
  Smartphone,
  Tag,
  WifiOff,
} from 'lucide-react';
import { BatchQueueView } from './components/BatchQueueView';
import { GeneratorView } from './components/GeneratorView';
import { HistoryView } from './components/HistoryView';
import { InventoryView } from './components/InventoryView';
import { MobileAppModal } from './components/MobileAppModal';
import { PriceTagPreview } from './components/PriceTagPreview';
import { SettingsView } from './components/SettingsView';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  ActiveTab,
  CompanySettings,
  InventoryItem,
  SavedTagRecord,
  TagDraft,
} from './types';
import {
  getCompanyType,
  getItemCompanyType,
  getProductTypesForCompany,
  getSizesForType,
  loadBatch,
  loadHistory,
  loadInventory,
  loadSettings,
  saveBatch,
  saveHistory,
  saveInventory,
  saveSettings,
} from './utils/storage';

const INITIAL_DRAFT: TagDraft = {
  gender: 'women',
  productTypeId: 'w-kurti',
  size: 'M',
  mrp: '999',
  productCode: '123',
  colour: '',
  mfgYear: '',
  copies: 1,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('generator');
  const [settings, setSettings] = useState<CompanySettings>(() => loadSettings());
  const [draft, setDraft] = useState<TagDraft>(INITIAL_DRAFT);
  const [batch, setBatch] = useState<SavedTagRecord[]>(() => loadBatch());
  const [history, setHistory] = useState<SavedTagRecord[]>(() => loadHistory());
  const [inventory, setInventory] = useState<InventoryItem[]>(() =>
    loadInventory()
  );
  const [printQueue, setPrintQueue] = useState<SavedTagRecord[]>([]);
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveBatch(batch);
  }, [batch]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveInventory(inventory);
  }, [inventory]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const handleRecordHistory = (record: SavedTagRecord) => {
    setHistory((prev) => {
      const deduped = prev.filter(
        (item) =>
          !(
            item.barcode === record.barcode &&
            item.size === record.size &&
            item.mrp === record.mrp &&
            (item.colour || '') === (record.colour || '') &&
            (item.mfgYear || '') === (record.mfgYear || '')
          )
      );
      return [record, ...deduped].slice(0, 60);
    });
  };

  const handleAddToBatch = (record: SavedTagRecord) => {
    setBatch((prev) => {
      const idx = prev.findIndex(
        (it) =>
          it.barcode === record.barcode &&
          it.size === record.size &&
          it.mrp === record.mrp &&
          (it.colour || '') === (record.colour || '') &&
          (it.mfgYear || '') === (record.mfgYear || '')
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          copies: Math.min(200, (updated[idx].copies || 1) + record.copies),
        };
        return updated;
      }
      return [record, ...prev];
    });
  };

  const handleSendManyToBatch = (records: SavedTagRecord[]) => {
    setBatch((prev) => {
      const next = [...prev];
      for (const rec of records) {
        const idx = next.findIndex(
          (it) =>
            it.barcode === rec.barcode &&
            it.size === rec.size &&
            it.mrp === rec.mrp &&
            (it.colour || '') === (rec.colour || '') &&
            (it.mfgYear || '') === (rec.mfgYear || '')
        );
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            copies: Math.min(200, (next[idx].copies || 1) + rec.copies),
          };
        } else {
          next.unshift(rec);
        }
      }
      return next;
    });
    const total = records.reduce((s, r) => s + r.copies, 0);
    setActiveTab('batch');
    showToast(`Added ${total} tags (${records.length} sizes) to batch`);
  };

  const handleUpdateBatchCopies = (id: string, copies: number) => {
    setBatch((prev) =>
      prev.map((it) => (it.id === id ? { ...it, copies } : it))
    );
  };

  const handleRemoveBatchItem = (id: string) => {
    setBatch((prev) => prev.filter((it) => it.id !== id));
  };

  const handleLoadItemToGenerator = (item: SavedTagRecord) => {
    // Ensure productTypeId matches an existing option in settings
    const matchType =
      settings.productTypes.find((t) => t.id === item.productTypeId) ||
      settings.productTypes.find(
        (t) =>
          t.gender === item.gender &&
          t.code.toUpperCase() === item.typeCode.toUpperCase()
      ) ||
      settings.productTypes.find((t) => t.gender === item.gender);

    setDraft({
      gender: item.gender,
      productTypeId: matchType?.id || '',
      size: item.size,
      mrp: item.mrp,
      productCode: item.productCode,
      colour: item.colour || '',
      mfgYear: item.mfgYear || '',
      copies: item.copies || 1,
    });
    setActiveTab('generator');
    showToast(`Loaded ${item.barcode}`);
  };

  const handlePrintRecords = (records: SavedTagRecord[]) => {
    const expanded: SavedTagRecord[] = [];
    for (const r of records) {
      const qty = Math.max(1, Math.min(200, r.copies || 1));
      for (let i = 0; i < qty; i++) {
        expanded.push(r);
      }
    }
    setPrintQueue(expanded);
    // Allow React to mount crisp SVG barcodes before opening print dialog
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const totalBatchLabels = batch.reduce((sum, it) => sum + (it.copies || 1), 0);
  const activeCompanyType = getCompanyType(settings);
  const activeInventoryCount = inventory.filter(
    (it) => getItemCompanyType(it, settings) === activeCompanyType
  ).length;

  const navItems: { id: ActiveTab; label: string; badge?: number }[] = [
    { id: 'generator', label: 'Generator' },
    {
      id: 'batch',
      label: 'Batch',
      badge: totalBatchLabels > 0 ? totalBatchLabels : undefined,
    },
    {
      id: 'inventory',
      label: 'Inventory',
      badge: activeInventoryCount > 0 ? activeInventoryCount : undefined,
    },
    { id: 'history', label: 'History' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F4F5] text-[#111111]">
      {/* Top Navigation Bar (3-zone contract) */}
      <header className="no-print sticky top-0 z-30 h-14 sm:h-16 bg-white/95 backdrop-blur-md border-b border-zinc-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('generator')}
          className="text-lg font-extrabold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {settings.companyName || 'La Trendzo'}
          {settings.isRegistered !== false && (
            <sup className="text-[0.68em] font-bold ml-[1px] align-super">®</sup>
          )}
        </button>

        {/* Zone 2: Concise single-line nav links (desktop) */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-zinc-950 font-semibold'
                    : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                {item.label}
                {item.badge !== undefined && (
                  <span className="ml-1.5 font-mono text-xs text-zinc-500 tabular-nums">
                    ({item.badge})
                  </span>
                )}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[#111111]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <button
          type="button"
          onClick={() => setMobileModalOpen(true)}
          className="min-h-[38px] px-3.5 rounded-lg bg-[#111111] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          {isInstallable && !isInstalled ? 'Install App' : 'Mobile App'}
        </button>
      </header>

      {/* Main Content */}
      <main className="no-print flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-24 md:pb-12">
        {activeTab === 'generator' && (
          <GeneratorView
            draft={draft}
            settings={settings}
            onChangeDraft={setDraft}
            onChangeRotation={(printRotation) =>
              setSettings((prev) => ({ ...prev, printRotation }))
            }
            onChangeTagSize={(tagSize) =>
              setSettings((prev) => ({ ...prev, tagSize }))
            }
            onChangePdfSize={(pdfSizeId) =>
              setSettings((prev) => ({ ...prev, pdfSizeId }))
            }
            onAddToBatch={handleAddToBatch}
            onRecordHistory={handleRecordHistory}
            onPrintSingle={(record) => handlePrintRecords([record])}
            onNotify={showToast}
          />
        )}

        {activeTab === 'batch' && (
          <BatchQueueView
            items={batch}
            settings={settings}
            onChangePdfSize={(pdfSizeId) =>
              setSettings((prev) => ({ ...prev, pdfSizeId }))
            }
            onUpdateCopies={handleUpdateBatchCopies}
            onRemove={handleRemoveBatchItem}
            onClearAll={() => {
              setBatch([]);
              showToast('Batch queue cleared');
            }}
            onLoadItem={handleLoadItemToGenerator}
            onPrintBatch={handlePrintRecords}
            onGoToGenerator={() => setActiveTab('generator')}
            onNotify={showToast}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryView
            items={inventory}
            settings={settings}
            onChange={setInventory}
            onChangePdfSize={(pdfSizeId) =>
              setSettings((prev) => ({ ...prev, pdfSizeId }))
            }
            onSendToBatch={handleSendManyToBatch}
            onNotify={showToast}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            items={history}
            settings={settings}
            onLoadItem={handleLoadItemToGenerator}
            onAddToBatch={handleAddToBatch}
            onDeleteItem={(id) =>
              setHistory((prev) => prev.filter((it) => it.id !== id))
            }
            onClearHistory={() => {
              setHistory([]);
              showToast('History cleared');
            }}
            onGoToGenerator={() => setActiveTab('generator')}
            onNotify={showToast}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onSave={(next) => {
              const prevCompany = settings.companyType || 'garments';
              const nextCompany = next.companyType || 'garments';
              setSettings(next);
              if (prevCompany !== nextCompany) {
                const nextTypes = getProductTypesForCompany(next, draft.gender);
                const fallbackType = nextTypes[0];
                const nextSizes = getSizesForType(next, fallbackType);
                setDraft((d) => ({
                  ...d,
                  productTypeId: fallbackType?.id || '',
                  size: nextSizes.includes(d.size) ? d.size : nextSizes[0] || 'Free',
                }));
              }
            }}
            onNotify={showToast}
          />
        )}
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="no-print hidden md:block border-t border-zinc-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 py-4 flex items-center justify-between text-xs text-zinc-500">
          <span>
            {settings.companyName}
            {settings.isRegistered !== false ? '®' : ''} · {settings.manufacturerAddress} ·{' '}
            {settings.originLine}
          </span>
          <span className="font-mono tabular-nums">
            2×2&quot; to 4×6&quot; tags · Roll ready · Code 128
          </span>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-zinc-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-15">
          {[
            { id: 'generator' as ActiveTab, label: 'Create', Icon: Tag },
            {
              id: 'batch' as ActiveTab,
              label: totalBatchLabels > 0 ? `Batch (${totalBatchLabels})` : 'Batch',
              Icon: Layers,
            },
            { id: 'inventory' as ActiveTab, label: 'Stock', Icon: Package },
            { id: 'history' as ActiveTab, label: 'History', Icon: Clock },
            { id: 'settings' as ActiveTab, label: 'Settings', Icon: Settings },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#111111] font-semibold' : 'text-zinc-500'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" strokeWidth={active ? 2.4 : 1.9} />
                <span className="whitespace-nowrap truncate max-w-[84px]">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="no-print fixed bottom-20 md:bottom-5 left-4 z-40 flex items-center gap-2 rounded-lg bg-zinc-900 text-white px-3.5 py-2 text-xs font-medium shadow-lg">
          <WifiOff className="w-3.5 h-3.5 text-amber-400" />
          Offline mode — tag &amp; PDF generation still work.
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#111111] text-white text-xs sm:text-sm font-medium shadow-xl whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      {/* Mobile App & APK Packaging Guide Modal */}
      <MobileAppModal
        open={mobileModalOpen}
        onClose={() => setMobileModalOpen(false)}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstall={install}
      />

      {/* Dynamic Thermal @page Size & Rotation */}
      <style>{`
        @media print {
          @page {
            size: ${(() => {
              const isTall = (settings.tagSize || '2x3') === '2x4';
              const rotated = (settings.printRotation || 'cw90') !== 'none';
              if (rotated) return isTall ? '4in 2in' : '3in 2in';
              return isTall ? '2in 4in' : '2in 3in';
            })()};
            margin: 0;
          }
        }
      `}</style>

      {/* Exact Thermal Print Output */}
      <div className="print-only-root" aria-hidden="true">
        {printQueue.map((item, idx) => {
          const tagSize = settings.tagSize || '2x3';
          const isTall = tagSize === '2x4';
          const rot = settings.printRotation || 'cw90';
          const rotated = rot !== 'none';
          const pageClass = rotated
            ? isTall
              ? 'print-page-rotated-4x2'
              : 'print-page-rotated-3x2'
            : isTall
            ? 'print-page-upright-2x4'
            : 'print-page-upright-2x3';
          const innerClass = isTall ? 'print-rot-inner-2x4' : 'print-rot-inner-2x3';
          const tagNode = (
            <PriceTagPreview
              data={{
                gender: item.gender,
                productTypeLabel: item.productTypeLabel,
                size: item.size,
                mrp: item.mrp,
                productCode: item.productCode,
                colour: item.colour,
                mfgYear: item.mfgYear,
                barcode: item.barcode,
              }}
              settings={settings}
              tagSize={tagSize}
              isPrintMode
            />
          );
          return (
            <div
              key={`${item.id}-${idx}`}
              className={`print-label-page ${pageClass}`}
            >
              {rotated ? (
                <div
                  className={`${innerClass} ${
                    rot === 'cw90' ? 'print-rot-cw90' : 'print-rot-ccw90'
                  }`}
                >
                  {tagNode}
                </div>
              ) : (
                tagNode
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
