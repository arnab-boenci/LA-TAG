import { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';

interface MobileAppModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
}

export function MobileAppModal({
  open,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onInstall,
}: MobileAppModalProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!open) return null;

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-app-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-zinc-900 shrink-0" />
            <h2
              id="mobile-app-title"
              className="text-lg font-bold text-zinc-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Mobile App & APK Guide
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mobile guide"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto text-sm text-zinc-700 leading-relaxed">
          {/* Option 1: Instant Install as App */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-zinc-900 text-[15px]">
                01. Install on your phone right now
              </h3>
              {isInstalled && (
                <span className="text-xs font-medium text-emerald-700">
                  Installed
                </span>
              )}
            </div>
            <p className="text-zinc-600">
              This app is a full offline Progressive Web App (PWA). Install it
              directly to your Android or iPhone home screen so it opens
              full-screen like a native app without any browser bar.
            </p>

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={onInstall}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-lg bg-[#111111] text-white font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Install La Trendzo on This Device
              </button>
            )}

            {isIOS ? (
              <ol className="space-y-1.5 pl-4 list-decimal text-zinc-700">
                <li>
                  Open this link in <strong>Safari</strong> on your iPhone or
                  iPad.
                </li>
                <li>
                  Tap the <strong>Share</strong> icon in the toolbar.
                </li>
                <li>
                  Select <strong>Add to Home Screen</strong> and tap{' '}
                  <strong>Add</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-1.5 pl-4 list-decimal text-zinc-700">
                <li>
                  Open this app link in <strong>Chrome</strong> on your Android
                  phone.
                </li>
                <li>
                  Tap the <strong>three-dot menu</strong> in the top-right
                  corner.
                </li>
                <li>
                  Tap <strong>Install app</strong> (or{' '}
                  <strong>Add to Home screen</strong>).
                </li>
              </ol>
            )}
          </section>

          <hr className="border-zinc-200" />

          {/* Option 2: Building an Android APK file */}
          <section className="space-y-3">
            <h3 className="font-semibold text-zinc-900 text-[15px]">
              02. Need a standalone .APK file?
            </h3>
            <p className="text-zinc-600">
              Direct binary <code className="font-mono text-xs">.apk</code>{' '}
              compilation isn&apos;t available inside this browser builder, so
              you can package your live app URL into a signed Android APK in
              about two minutes using PWABuilder:
            </p>

            <div className="flex items-center gap-2 p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg">
              <span className="font-mono text-xs text-zinc-700 truncate flex-1 select-all">
                {appUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-zinc-200 text-xs font-medium text-zinc-800 hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy URL
                  </>
                )}
              </button>
            </div>

            <ol className="space-y-1.5 pl-4 list-decimal text-zinc-700">
              <li>
                First <strong>Publish</strong> this app (or deploy it to a
                public URL like Vercel/Netlify) — PWABuilder cannot read
                private preview links behind a Google login wall.
              </li>
              <li>
                Open <strong>pwabuilder.com</strong>, paste your{' '}
                <strong>public published URL</strong>, and click{' '}
                <strong>Start</strong>.
              </li>
              <li>
                Select <strong>Package for stores → Android → Download</strong>{' '}
                to download your installable <strong>.apk</strong> file.
              </li>
            </ol>
          </section>
        </div>

        <div className="px-6 py-3.5 border-t border-zinc-200 bg-zinc-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
