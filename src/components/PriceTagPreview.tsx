import { CompanySettings, GarmentSize, Gender, TagSizePreset } from '../types';
import { formatMrpDisplay } from '../utils/barcode';
import { BarcodeSvg } from './BarcodeSvg';

export interface TagPreviewData {
  gender: Gender;
  productTypeLabel: string;
  size: GarmentSize;
  mrp: string;
  productCode: string;
  colour?: string;
  mfgYear?: string;
  barcode: string;
}

interface PriceTagPreviewProps {
  data: TagPreviewData;
  settings: CompanySettings;
  tagSize?: TagSizePreset;
  isPrintMode?: boolean;
}

export function PriceTagPreview({
  data,
  settings,
  tagSize,
  isPrintMode = false,
}: PriceTagPreviewProps) {
  const effectiveSize: TagSizePreset = tagSize || settings.tagSize || '2x3';
  const isTall = effectiveSize === '2x4';
  const mrpFormatted = formatMrpDisplay(data.mrp, settings.currencySymbol);
  const addressLine = settings.manufacturerAddress.trim();
  const mfgYearLine = (data.mfgYear || '').trim();
  const originLine = settings.originLine.trim();
  const isCompact = settings.labelStyle === 'compact';

  return (
    <div
      className={`bg-white text-black select-none overflow-hidden flex flex-col justify-between items-center text-center box-border ${
        isPrintMode
          ? isTall
            ? 'w-[2in] h-[4in] p-[0.11in]'
            : 'w-[2in] h-[3in] p-[0.09in]'
          : isTall
          ? 'w-full aspect-[1/2] p-[6%]'
          : 'w-full aspect-[2/3] p-[5.2%]'
      } ${
        settings.showBorderFrame
          ? isPrintMode
            ? 'border-[1.5px] border-black'
            : 'ring-[1.5px] ring-inset ring-black'
          : ''
      }`}
      style={{
        fontFamily: '"DM Sans", "Outfit", system-ui, sans-serif',
      }}
    >
      {/* Top Band: Brand Name + Larger Registered Trademark ® + Tagline */}
      <div
        className={`w-full border-b-[1.5px] border-black ${
          isTall ? 'pb-[4.5%] pt-[1.5%]' : 'pb-[3%] pt-[1%]'
        }`}
      >
        <div className="inline-flex flex-col items-center max-w-full">
          <div
            className={`font-extrabold leading-none tracking-[-0.025em] text-black inline-flex items-start justify-center max-w-full ${
              isCompact
                ? 'text-[clamp(16px,3.8vw,22px)]'
                : 'text-[clamp(18px,4.3vw,24px)]'
            }`}
            style={{
              fontFamily: '"Outfit", "DM Sans", system-ui, sans-serif',
              ...(isPrintMode ? { fontSize: isCompact ? '13.5pt' : '15.5pt' } : {}),
            }}
          >
            <span className="truncate">{settings.companyName || 'La Trendzo'}</span>
            {settings.isRegistered !== false && (
              <sup
                className="font-bold leading-none ml-[2px] shrink-0"
                style={{
                  fontSize: isPrintMode ? '9.5pt' : '0.62em',
                  position: 'relative',
                  top: '-0.06em',
                }}
              >
                ®
              </sup>
            )}
          </div>
          {settings.tagline?.trim() && (
            <div
              className="w-full text-center font-semibold tracking-[0.015em] text-black leading-none mt-[2px] whitespace-nowrap overflow-hidden"
              style={{
                fontSize: isPrintMode
                  ? isCompact
                    ? '5.2pt'
                    : '5.8pt'
                  : 'clamp(6.8px, 1.55vw, 8.8px)',
              }}
            >
              {settings.tagline.trim()}
            </div>
          )}
        </div>
        {settings.showGenderLabel && (
          <div
            className={`${isTall ? 'mt-[6px]' : 'mt-[4px]'} font-semibold tracking-[0.1em] uppercase text-black leading-none`}
            style={{
              fontSize: isPrintMode ? '6.2pt' : '8.5px',
            }}
          >
            {data.gender === 'women' ? 'Women Wear' : 'Men Wear'} · Code:{' '}
            {data.productCode || '123'}
          </div>
        )}
      </div>

      {/* Middle Band: Product Type, Size, MRP */}
      <div
        className={`w-full flex-1 flex flex-col items-center justify-evenly ${
          isTall ? 'py-[5%] gap-2' : 'py-[3%] gap-1.5'
        }`}
      >
        {/* Product Type */}
        <div className="w-full px-1">
          <div
            className="uppercase tracking-[0.12em] font-semibold text-black leading-none mb-[2px]"
            style={{ fontSize: isPrintMode ? '5.8pt' : '8px' }}
          >
            Product
          </div>
          <div
            className="font-bold text-black leading-tight truncate"
            style={{
              fontFamily: '"Outfit", "DM Sans", sans-serif',
              fontSize: isPrintMode
                ? isTall
                  ? '13.5pt'
                  : '12.5pt'
                : isTall
                ? '21px'
                : '20px',
            }}
          >
            {data.productTypeLabel}
          </div>
          {data.colour?.trim() && (
            <div
              className="mt-[2px] font-semibold text-black leading-tight truncate"
              style={{
                fontSize: isPrintMode ? (isTall ? '7.2pt' : '6.4pt') : '10px',
              }}
            >
              Colour: {data.colour.trim()}
            </div>
          )}
        </div>

        {/* Size Box (Hero Rack Identifier) */}
        <div className="flex flex-col items-center">
          <div
            className="uppercase tracking-[0.12em] font-semibold text-black leading-none mb-[3px]"
            style={{ fontSize: isPrintMode ? '5.8pt' : '8px' }}
          >
            Size
          </div>
          <div
            className="bg-black text-white font-bold leading-none flex items-center justify-center rounded-[3px]"
            style={{
              fontFamily: '"IBM Plex Mono", monospace',
              fontSize: isPrintMode
                ? isTall
                  ? '18pt'
                  : '15.5pt'
                : isTall
                ? '28px'
                : '24px',
              minWidth: isPrintMode
                ? isTall
                  ? '0.68in'
                  : '0.6in'
                : isTall
                ? '74px'
                : '64px',
              padding: isPrintMode
                ? isTall
                  ? '5pt 12pt'
                  : '3.5pt 10pt'
                : isTall
                ? '9px 18px'
                : '6px 15px',
            }}
          >
            {data.size === 'FREE' ? 'FREE' : data.size}
          </div>
        </div>

        {/* MRP */}
        <div
          className={`w-full border-t border-black ${
            isTall ? 'pt-[6%]' : 'pt-[4%]'
          }`}
        >
          <div
            className="uppercase tracking-[0.12em] font-semibold text-black leading-none mb-[2px]"
            style={{ fontSize: isPrintMode ? '5.8pt' : '8px' }}
          >
            MRP
          </div>
          <div
            className="font-bold text-black leading-none tabular-nums"
            style={{
              fontFamily: '"IBM Plex Mono", monospace',
              fontSize: isPrintMode
                ? isTall
                  ? '17pt'
                  : '15pt'
                : isTall
                ? '26px'
                : '23px',
            }}
          >
            {mrpFormatted}
          </div>
          {settings.showTaxNote && (
            <div
              className="font-medium text-black leading-none mt-[2.5px]"
              style={{ fontSize: isPrintMode ? '5.6pt' : '8px' }}
            >
              (Incl. of all taxes)
            </div>
          )}
        </div>
      </div>

      {/* Manufacturer Band */}
      {(addressLine || mfgYearLine || originLine) && (
        <div
          className={`w-full border-t border-black text-black leading-tight ${
            isTall ? 'pt-[5%] pb-[4%]' : 'pt-[3.5%] pb-[2.5%]'
          }`}
          style={{ fontSize: isPrintMode ? '6.2pt' : '8.8px' }}
        >
          {addressLine && (
            <div className="font-semibold truncate">MFG: {addressLine}</div>
          )}
          {(mfgYearLine || originLine) && (
            <div
              className="font-medium tracking-[0.04em] uppercase mt-[1px] truncate"
              style={{ fontSize: isPrintMode ? '5.7pt' : '8px' }}
            >
              {mfgYearLine ? `MFG YEAR: ${mfgYearLine}` : ''}
              {mfgYearLine && originLine ? ' · ' : ''}
              {originLine}
            </div>
          )}
        </div>
      )}

      {/* Bottom Band: Code 128 Barcode */}
      <div className="w-full pt-[1%] flex flex-col items-center">
        <BarcodeSvg
          value={data.barcode}
          height={isPrintMode ? (isTall ? 48 : 38) : isTall ? 56 : 46}
          width={isPrintMode ? (isTall ? 1.55 : 1.5) : isTall ? 1.7 : 1.65}
          fontSize={isPrintMode ? (isTall ? 11.5 : 11) : 13}
          className={isTall ? 'w-full max-h-[78px]' : 'w-full max-h-[64px]'}
        />
      </div>
    </div>
  );
}
