import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import {
  CompanySettings,
  PrintRotation,
  SavedTagRecord,
  TagSizePreset,
} from '../types';
import { formatMrpDisplay } from './barcode';
import { getLabelSizeOption, LabelShape, LabelSizeOption } from './labelSizes';

export type PdfLayoutMode = 'thermal-roll' | 'a4-sheet';

// Render one exact upright tag onto a high-DPI HTML canvas for any dimensions & shape
// Small labels (e.g. 1x1") automatically render at higher DPI so text & barcode stay sharp.
function renderLabelCanvas(
  tag: SavedTagRecord,
  settings: CompanySettings,
  artWidthIn: number,
  artHeightIn: number,
  shape: LabelShape
): HTMLCanvasElement {
  const isRound = shape === 'round';
  const dpi = Math.max(300, Math.ceil(600 / Math.min(artWidthIn, artHeightIn)));
  const W = Math.round(artWidthIn * dpi);
  const H = Math.round(artHeightIn * dpi);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  if (isRound) {
    return renderRoundLabel(canvas, ctx, tag, settings);
  }

  return renderRectLabel(canvas, ctx, tag, settings);
}

function renderRoundLabel(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  tag: SavedTagRecord,
  settings: CompanySettings
): HTMLCanvasElement {
  const W = canvas.width;
  const H = canvas.height;
  const D = Math.min(W, H);
  const cx = W / 2;
  const cy = H / 2;
  const outerR = D / 2;
  const borderMargin = Math.max(6, Math.round(D * 0.032));
  const ringR = outerR - borderMargin;
  const s = D / 600;

  // Clip artwork neatly inside the round label circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 1, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  if (settings.showBorderFrame) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(2, Math.round(4 * s));
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Helper: maximum safe horizontal chord width inside the circular ring at vertical offset y
  const safeWidthAtY = (y: number, extraInset = 18 * s): number => {
    const dy = Math.abs(y - cy);
    const usableR = Math.max(10, ringR - extraInset);
    if (dy >= usableR) return 0;
    return Math.max(80 * s, 2 * Math.sqrt(usableR * usableR - dy * dy));
  };

  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';

  // ---- Top Band: Brand Name + Optional ® + Tagline + optional code ----
  const brandName = (settings.companyName || 'La Trendzo').trim();
  const brandFontSize = Math.round(
    (settings.labelStyle === 'compact' ? 42 : 48) * s
  );
  const showRegistered = settings.isRegistered !== false;
  const regFontSize = Math.round(brandFontSize * 0.58);
  const topY = Math.round(cy - ringR + 54 * s);
  const brandMaxChord = safeWidthAtY(topY + brandFontSize * 0.6, 26 * s);

  ctx.font = `800 ${brandFontSize}px "Outfit", "DM Sans", Arial, sans-serif`;
  const brandMaxW = showRegistered
    ? Math.max(60 * s, brandMaxChord - regFontSize - 6 * s)
    : brandMaxChord;
  const brandWidth = Math.min(ctx.measureText(brandName).width, brandMaxW);
  const totalBrandW = showRegistered ? brandWidth + regFontSize + 2 * s : brandWidth;
  const brandStartX = cx - totalBrandW / 2;

  ctx.textAlign = 'left';
  ctx.fillText(brandName, brandStartX, topY, brandMaxW);
  if (showRegistered) {
    ctx.font = `700 ${regFontSize}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      '®',
      brandStartX + brandWidth + Math.round(3 * s),
      topY - Math.round(3 * s)
    );
  }
  ctx.textAlign = 'center';

  let cursorY = topY + brandFontSize + Math.round(4 * s);
  const taglineText = (settings.tagline || '').trim();
  if (taglineText) {
    let tagFont = Math.round(16 * s);
    const minTagFont = Math.max(8, Math.round(10 * s));
    ctx.font = `600 ${tagFont}px "DM Sans", Arial, sans-serif`;
    const tagMaxW = Math.min(totalBrandW, safeWidthAtY(cursorY + tagFont, 22 * s));
    while (tagFont > minTagFont && ctx.measureText(taglineText).width > tagMaxW) {
      tagFont -= 1;
      ctx.font = `600 ${tagFont}px "DM Sans", Arial, sans-serif`;
    }
    ctx.fillText(taglineText, cx, cursorY, tagMaxW);
    cursorY += tagFont + Math.round(5 * s);
  }

  if (settings.showGenderLabel) {
    const genderShort = tag.gender === 'women' ? 'WOMEN' : 'MEN';
    const gFont = Math.round(15 * s);
    ctx.font = `700 ${gFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      `${genderShort} · ${tag.productCode || '123'}`,
      cx,
      cursorY,
      safeWidthAtY(cursorY + gFont, 24 * s)
    );
    cursorY += gFont + Math.round(6 * s);
  }

  const headerDivY = cursorY + Math.round(2 * s);
  const divHalfW = safeWidthAtY(headerDivY, 26 * s) / 2;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(1.5, Math.round(2.5 * s));
  ctx.beginPath();
  ctx.moveTo(cx - divHalfW, headerDivY);
  ctx.lineTo(cx + divHalfW, headerDivY);
  ctx.stroke();

  // ---- Reserve Bottom: Barcode + Compact Mfg Line inside circular curve ----
  const barcodeBottomY = Math.round(cy + ringR - 64 * s);
  const barcodeZoneH = Math.round(98 * s);
  const barcodeTopY = barcodeBottomY - barcodeZoneH;
  const barcodeMaxW = Math.round(
    Math.min(
      safeWidthAtY(barcodeTopY, 26 * s),
      safeWidthAtY(barcodeBottomY, 26 * s)
    )
  );

  const addressLine = settings.manufacturerAddress.trim();
  const mfgYearLine = (tag.mfgYear || '').trim();
  const originLine = settings.originLine.trim();
  const footParts: string[] = [];
  if (addressLine) footParts.push(`MFG: ${addressLine}`);
  if (mfgYearLine) footParts.push(mfgYearLine);
  else if (!addressLine && originLine) footParts.push(originLine.toUpperCase());
  const roundFootText = footParts.join(' · ');

  const footFont = Math.round(13 * s);
  const mfgZoneH = roundFootText ? footFont + Math.round(12 * s) : Math.round(6 * s);
  const midTop = headerDivY + Math.round(6 * s);
  const midBottom = barcodeTopY - mfgZoneH;
  const midH = Math.max(90 * s, midBottom - midTop);

  // ---- Middle Content: Product (+ Colour), Size Badge, MRP ----
  const prodFont = Math.round(34 * s);
  const colourText = (tag.colour || '').trim();
  const colourFont = Math.round(16 * s);
  const prodBlockH = prodFont + (colourText ? Math.round(2 * s) + colourFont : 0);

  const sizeText = tag.size === 'FREE' ? 'FREE' : tag.size;
  const sizeFont = Math.round(36 * s);
  const sizeBoxH = Math.round(48 * s);

  const mrpFont = Math.round(38 * s);
  const taxFont = Math.round(13 * s);
  const mrpBlockH = mrpFont + (settings.showTaxNote ? Math.round(2 * s) + taxFont : 0);

  const contentTotal = prodBlockH + sizeBoxH + mrpBlockH;
  const gap = Math.max(6 * s, (midH - contentTotal) / 4);

  const prodY = midTop + gap;
  ctx.font = `700 ${prodFont}px "Outfit", "DM Sans", Arial, sans-serif`;
  ctx.fillText(tag.productTypeLabel, cx, prodY, safeWidthAtY(prodY + prodFont * 0.5, 22 * s));

  if (colourText) {
    ctx.font = `600 ${colourFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      `Colour: ${colourText}`,
      cx,
      prodY + prodFont + Math.round(2 * s),
      safeWidthAtY(prodY + prodFont + colourFont, 22 * s)
    );
  }

  const sizeY = prodY + prodBlockH + gap;
  ctx.font = `700 ${sizeFont}px "IBM Plex Mono", monospace`;
  const sizeW = Math.max(
    Math.round(98 * s),
    Math.min(
      safeWidthAtY(sizeY + sizeBoxH / 2, 30 * s),
      ctx.measureText(sizeText).width + Math.round(42 * s)
    )
  );
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx - sizeW / 2, sizeY, sizeW, sizeBoxH);
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(sizeText, cx, sizeY + sizeBoxH / 2 + Math.round(1 * s));

  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';
  const mrpY = sizeY + sizeBoxH + gap;
  const mrpDisplay = formatMrpDisplay(tag.mrp, settings.currencySymbol);
  ctx.font = `700 ${mrpFont}px "IBM Plex Mono", "DM Sans", monospace`;
  ctx.fillText(mrpDisplay, cx, mrpY, safeWidthAtY(mrpY + mrpFont * 0.5, 24 * s));

  if (settings.showTaxNote) {
    ctx.font = `500 ${taxFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      '(Incl. of all taxes)',
      cx,
      mrpY + mrpFont + Math.round(2 * s),
      safeWidthAtY(mrpY + mrpFont + taxFont, 24 * s)
    );
  }

  // ---- Compact Footer Line ----
  if (roundFootText) {
    const footY = barcodeTopY - footFont - Math.round(6 * s);
    ctx.font = `600 ${footFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(roundFootText, cx, footY, safeWidthAtY(footY + footFont * 0.5, 26 * s));
  }

  // ---- Code 128 Barcode fitted strictly inside circle chord ----
  const barcodeCanvas = document.createElement('canvas');
  try {
    JsBarcode(barcodeCanvas, tag.barcode, {
      format: 'CODE128',
      width: 3,
      height: Math.max(48, Math.round(barcodeZoneH * 0.62)),
      displayValue: true,
      font: '"IBM Plex Mono", monospace',
      fontOptions: 'bold',
      fontSize: Math.max(16, Math.round(24 * s)),
      textMargin: Math.max(3, Math.round(5 * s)),
      margin: 0,
      background: '#FFFFFF',
      lineColor: '#000000',
    });

    const scale = Math.min(
      barcodeMaxW / barcodeCanvas.width,
      barcodeZoneH / barcodeCanvas.height,
      1.05
    );
    const drawW = Math.round(barcodeCanvas.width * scale);
    const drawH = Math.round(barcodeCanvas.height * scale);
    const drawX = Math.round(cx - drawW / 2);
    const drawY = Math.round(barcodeBottomY - drawH);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(barcodeCanvas, drawX, drawY, drawW, drawH);
    ctx.imageSmoothingEnabled = true;
  } catch {
    ctx.font = `700 ${Math.round(22 * s)}px "IBM Plex Mono", monospace`;
    ctx.fillText(tag.barcode, cx, barcodeBottomY - Math.round(30 * s), barcodeMaxW);
  }

  ctx.restore();
  return canvas;
}

function renderRectLabel(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  tag: SavedTagRecord,
  settings: CompanySettings
): HTMLCanvasElement {
  const W = canvas.width;
  const H = canvas.height;

  // Uniform scale anchored cleanly to 2x3 (600x900) proportions
  const aspect = H / W;
  const isSquareOrWide = aspect <= 1.15;
  const s = Math.min(W / 600, H / (isSquareOrWide ? 600 : 900));
  const fsScale = isSquareOrWide ? s * 0.72 : Math.min(W / 600, H / 860);

  const borderMargin = Math.max(8, Math.round(Math.min(W, H) * 0.025));
  const padX = Math.round(W * 0.064);
  const padTop = Math.round(H * (isSquareOrWide ? 0.04 : 0.042));
  const padBottom = Math.round(H * (isSquareOrWide ? 0.036 : 0.032));
  const innerLeft = padX;
  const innerRight = W - padX;
  const innerWidth = innerRight - innerLeft;

  if (settings.showBorderFrame) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(2, Math.round(4 * Math.min(W / 600, 1.8)));
    ctx.strokeRect(
      borderMargin,
      borderMargin,
      W - borderMargin * 2,
      H - borderMargin * 2
    );
  }

  const lineW = Math.max(2, Math.round(3.5 * Math.min(W / 600, 1.7)));
  const thinLineW = Math.max(1.5, Math.round(2.5 * Math.min(W / 600, 1.6)));

  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';

  // ---- BAND 1: Brand Name + Optional ® + Tagline + Gender/Code ----
  const brandName = (settings.companyName || 'La Trendzo').trim();
  const brandFontSize = Math.round(
    (settings.labelStyle === 'compact' ? 54 : 62) * fsScale
  );
  const showRegistered = settings.isRegistered !== false;
  const regFontSize = Math.round(brandFontSize * 0.58);
  const topY = padTop;

  ctx.font = `800 ${brandFontSize}px "Outfit", "DM Sans", Arial, sans-serif`;
  const brandMaxW = showRegistered ? innerWidth - regFontSize - 6 : innerWidth;
  const brandWidth = Math.min(ctx.measureText(brandName).width, brandMaxW);
  const totalBrandW = showRegistered ? brandWidth + regFontSize + 2 : brandWidth;
  const brandStartX = W / 2 - totalBrandW / 2;

  ctx.textAlign = 'left';
  ctx.fillText(brandName, brandStartX, topY, brandMaxW);

  if (showRegistered) {
    ctx.font = `700 ${regFontSize}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      '®',
      brandStartX + brandWidth + Math.round(4 * fsScale),
      topY - Math.round(4 * fsScale)
    );
  }
  ctx.textAlign = 'center';

  let headerCursorY =
    topY + brandFontSize + Math.round((isSquareOrWide ? 5 : 8) * fsScale);
  const taglineText = (settings.tagline || '').trim();
  if (taglineText) {
    let tagFontSize = Math.round(21 * fsScale);
    const minTagFont = Math.max(9, Math.round(12 * fsScale));
    ctx.font = `600 ${tagFontSize}px "DM Sans", Arial, sans-serif`;
    while (tagFontSize > minTagFont && ctx.measureText(taglineText).width > totalBrandW) {
      tagFontSize -= 1;
      ctx.font = `600 ${tagFontSize}px "DM Sans", Arial, sans-serif`;
    }
    ctx.fillText(taglineText, W / 2, headerCursorY, totalBrandW);
    headerCursorY += tagFontSize + Math.round((isSquareOrWide ? 5 : 9) * fsScale);
  }

  if (settings.showGenderLabel) {
    const genderLabel = tag.gender === 'women' ? 'WOMEN WEAR' : 'MEN WEAR';
    const gFont = Math.round(19 * fsScale);
    ctx.font = `700 ${gFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      `${genderLabel} · CODE: ${tag.productCode || '123'}`,
      W / 2,
      headerCursorY,
      innerWidth
    );
    headerCursorY += gFont + Math.round((isSquareOrWide ? 6 : 10) * fsScale);
  }

  const headerBottomY = headerCursorY + Math.round(4 * fsScale);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = lineW;
  ctx.beginPath();
  ctx.moveTo(innerLeft, headerBottomY);
  ctx.lineTo(innerRight, headerBottomY);
  ctx.stroke();

  // ---- Reserve Bottom Bands from bottom upward so NOTHING ever overlaps ----
  const barcodeZoneH = Math.round(H * (isSquareOrWide ? 0.215 : 0.195));
  const barcodeBottomY = H - padBottom;
  const barcodeTopY = barcodeBottomY - barcodeZoneH;

  const addressLine = settings.manufacturerAddress.trim();
  const mfgYearLine = (tag.mfgYear || '').trim();
  const originLine = settings.originLine.trim();
  const hasMfgBand = !!(addressLine || mfgYearLine || originLine);
  const subFooterLine =
    mfgYearLine && originLine
      ? `MFG YEAR: ${mfgYearLine} · ${originLine.toUpperCase()}`
      : mfgYearLine
      ? `MFG YEAR: ${mfgYearLine}`
      : originLine
      ? originLine.toUpperCase()
      : '';

  const mfgFontAddr = Math.round(21 * fsScale);
  const mfgFontSub = Math.round(18 * fsScale);
  const mfgPadV = Math.round((isSquareOrWide ? 8 : 14) * fsScale);
  const mfgLineGap = Math.round((isSquareOrWide ? 4 : 6) * fsScale);

  let mfgBandH = 0;
  if (hasMfgBand) {
    mfgBandH = mfgPadV * 2;
    if (addressLine) mfgBandH += mfgFontAddr;
    if (addressLine && subFooterLine) mfgBandH += mfgLineGap;
    if (subFooterLine) mfgBandH += mfgFontSub;
  }

  const mfgTopY = barcodeTopY - mfgBandH;

  if (hasMfgBand) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = thinLineW;
    ctx.beginPath();
    ctx.moveTo(innerLeft, mfgTopY);
    ctx.lineTo(innerRight, mfgTopY);
    ctx.stroke();

    let ty = mfgTopY + mfgPadV;
    if (addressLine) {
      ctx.font = `600 ${mfgFontAddr}px "DM Sans", Arial, sans-serif`;
      ctx.fillText(`MFG: ${addressLine}`, W / 2, ty, innerWidth);
      ty += mfgFontAddr + mfgLineGap;
    }
    if (subFooterLine) {
      ctx.font = `600 ${mfgFontSub}px "DM Sans", Arial, sans-serif`;
      ctx.fillText(subFooterLine, W / 2, ty, innerWidth);
    }
  }

  // ---- BAND 2, 3, 4: Evenly distribute Product, Size, and MRP inside middle zone ----
  const midTop = headerBottomY;
  const midBottom = mfgTopY;
  const midH = Math.max(100, midBottom - midTop);

  const lblFont = Math.round(18 * fsScale);
  const prodFont = Math.round(48 * fsScale);
  const colourText = (tag.colour || '').trim();
  const colourFont = Math.round(21 * fsScale);
  const prodBlockH =
    lblFont +
    Math.round(4 * fsScale) +
    prodFont +
    (colourText ? Math.round(4 * fsScale) + colourFont : 0);

  const sizeText = tag.size === 'FREE' ? 'FREE' : tag.size;
  const sizeFont = Math.round((isSquareOrWide ? 56 : 62) * fsScale);
  const sizeBoxH = Math.round((isSquareOrWide ? 72 : 86) * fsScale);
  const sizeBlockH = lblFont + Math.round(5 * fsScale) + sizeBoxH;

  const mrpFont = Math.round((isSquareOrWide ? 52 : 58) * fsScale);
  const taxFont = Math.round(19 * fsScale);
  const mrpBlockH =
    lblFont +
    Math.round(4 * fsScale) +
    mrpFont +
    (settings.showTaxNote ? Math.round(4 * fsScale) + taxFont : 0);

  const totalContentH = prodBlockH + sizeBlockH + mrpBlockH;
  const gapBudget = Math.max(12, midH - totalContentH);
  const gap = gapBudget / 4;

  // Product section
  const prodY = midTop + gap;
  ctx.font = `700 ${lblFont}px "DM Sans", Arial, sans-serif`;
  ctx.fillText('PRODUCT', W / 2, prodY);

  ctx.font = `700 ${prodFont}px "Outfit", "DM Sans", Arial, sans-serif`;
  ctx.fillText(
    tag.productTypeLabel,
    W / 2,
    prodY + lblFont + Math.round(4 * fsScale),
    innerWidth
  );

  if (colourText) {
    ctx.font = `600 ${colourFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      `Colour: ${colourText}`,
      W / 2,
      prodY + lblFont + Math.round(8 * fsScale) + prodFont,
      innerWidth
    );
  }

  // Size badge section
  const sizeY = prodY + prodBlockH + gap;
  ctx.font = `700 ${lblFont}px "DM Sans", Arial, sans-serif`;
  ctx.fillText('SIZE', W / 2, sizeY);

  ctx.font = `700 ${sizeFont}px "IBM Plex Mono", monospace`;
  const measuredSize = ctx.measureText(sizeText).width;
  const boxW = Math.max(
    Math.round((isSquareOrWide ? 140 : 176) * fsScale),
    Math.min(innerWidth - 20, measuredSize + Math.round(68 * fsScale))
  );
  const boxX = (W - boxW) / 2;
  const boxY = sizeY + lblFont + Math.round(5 * fsScale);

  ctx.fillStyle = '#000000';
  ctx.fillRect(boxX, boxY, boxW, sizeBoxH);

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(sizeText, W / 2, boxY + sizeBoxH / 2 + Math.round(1 * fsScale));

  // MRP section
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';
  const mrpY = sizeY + sizeBlockH + gap;
  const mrpDividerY = Math.round(mrpY - gap * 0.45);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = thinLineW;
  ctx.beginPath();
  ctx.moveTo(innerLeft, mrpDividerY);
  ctx.lineTo(innerRight, mrpDividerY);
  ctx.stroke();

  ctx.font = `700 ${lblFont}px "DM Sans", Arial, sans-serif`;
  ctx.fillText('MRP', W / 2, mrpY);

  const mrpDisplay = formatMrpDisplay(tag.mrp, settings.currencySymbol);
  ctx.font = `700 ${mrpFont}px "IBM Plex Mono", "DM Sans", monospace`;
  ctx.fillText(
    mrpDisplay,
    W / 2,
    mrpY + lblFont + Math.round(4 * fsScale),
    innerWidth
  );

  if (settings.showTaxNote) {
    ctx.font = `500 ${taxFont}px "DM Sans", Arial, sans-serif`;
    ctx.fillText(
      '(Incl. of all taxes)',
      W / 2,
      mrpY + lblFont + Math.round(8 * fsScale) + mrpFont
    );
  }

  // ---- BAND 6: Crisp Code 128 Barcode ----
  const barcodeCanvas = document.createElement('canvas');
  try {
    JsBarcode(barcodeCanvas, tag.barcode, {
      format: 'CODE128',
      width: Math.max(3, Math.round(4 * Math.min(W / 600, 2))),
      height: Math.max(70, Math.round(barcodeZoneH * 0.62)),
      displayValue: true,
      font: '"IBM Plex Mono", monospace',
      fontOptions: 'bold',
      fontSize: Math.max(18, Math.round(30 * fsScale)),
      textMargin: Math.max(4, Math.round(8 * fsScale)),
      margin: 0,
      background: '#FFFFFF',
      lineColor: '#000000',
    });

    const maxDrawW = innerWidth;
    const maxDrawH = barcodeZoneH - Math.round(6 * fsScale);
    const scale = Math.min(
      maxDrawW / barcodeCanvas.width,
      maxDrawH / barcodeCanvas.height,
      1.15
    );
    const drawW = Math.round(barcodeCanvas.width * scale);
    const drawH = Math.round(barcodeCanvas.height * scale);
    const drawX = Math.round((W - drawW) / 2);
    const drawY = Math.round(barcodeBottomY - drawH);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(barcodeCanvas, drawX, drawY, drawW, drawH);
    ctx.imageSmoothingEnabled = true;
  } catch {
    ctx.font = `700 ${Math.round(30 * fsScale)}px "IBM Plex Mono", monospace`;
    ctx.fillText(
      tag.barcode,
      W / 2,
      barcodeBottomY - Math.round(48 * fsScale),
      innerWidth
    );
  }

  return canvas;
}

// Rotate upright vertical canvas onto a horizontal roll canvas (e.g. 2x3 => 3x2, 2x4 => 4x2, 3x4 => 4x3, 4x5 => 5x4)
function rotateCanvas(
  source: HTMLCanvasElement,
  rotation: PrintRotation
): HTMLCanvasElement {
  if (rotation === 'none') return source;

  const out = document.createElement('canvas');
  out.width = source.height;
  out.height = source.width;
  const ctx = out.getContext('2d');
  if (!ctx) return source;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, out.width, out.height);

  ctx.save();
  if (rotation === 'cw90') {
    ctx.translate(out.width, 0);
    ctx.rotate(Math.PI / 2);
  } else {
    ctx.translate(0, out.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  ctx.restore();

  return out;
}

export async function exportTagsToPdf(
  tags: SavedTagRecord[],
  settings: CompanySettings,
  mode: PdfLayoutMode = 'thermal-roll',
  options?: {
    pdfSizeId?: string;
    tagSize?: TagSizePreset;
    rotation?: PrintRotation;
    filename?: string;
  }
): Promise<number> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const expanded: SavedTagRecord[] = [];
  for (const tag of tags) {
    const qty = Math.max(1, Math.min(200, Math.round(tag.copies || 1)));
    for (let i = 0; i < qty; i++) {
      expanded.push(tag);
    }
  }

  if (expanded.length === 0) return 0;

  let sizeOption: LabelSizeOption;
  if (options?.pdfSizeId) {
    sizeOption = getLabelSizeOption(options.pdfSizeId);
  } else if (options?.tagSize) {
    const isRot = (options.rotation ?? 'none') !== 'none';
    if (options.tagSize === '2x4') {
      sizeOption = getLabelSizeOption(isRot ? '4x2' : '2x4');
    } else {
      sizeOption = getLabelSizeOption(isRot ? '3x2' : '2x3');
    }
  } else {
    sizeOption = getLabelSizeOption(settings.pdfSizeId || settings.tagSize || '2x3');
  }

  const rotation: PrintRotation =
    mode === 'a4-sheet'
      ? 'none'
      : sizeOption.isRollRotated
      ? options?.rotation && options.rotation !== 'none'
        ? options.rotation
        : settings.printRotation && settings.printRotation !== 'none'
        ? settings.printRotation
        : 'cw90'
      : 'none';

  const artW = sizeOption.artWidthIn;
  const artH = sizeOption.artHeightIn;
  const shape = sizeOption.shape;

  const cache = new Map<string, string>();
  const getTagImage = (tag: SavedTagRecord): string => {
    const key = `${settings.companyName}|${settings.isRegistered !== false}|${tag.barcode}|${tag.size}|${tag.mrp}|${tag.productTypeLabel}|${tag.gender}|${tag.productCode}|${tag.colour || ''}|${tag.mfgYear || ''}|${artW}x${artH}|${shape}|${rotation}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const upright = renderLabelCanvas(tag, settings, artW, artH, shape);
    const oriented = rotateCanvas(upright, rotation);
    const dataUrl = oriented.toDataURL('image/png');
    cache.set(key, dataUrl);
    return dataUrl;
  };

  if (mode === 'thermal-roll') {
    const pageW = rotation !== 'none' ? artH : artW;
    const pageH = rotation !== 'none' ? artW : artH;
    const orientation = pageW > pageH ? 'landscape' : 'portrait';

    const doc = new jsPDF({
      orientation,
      unit: 'in',
      format: [pageW, pageH],
      compress: true,
    });

    expanded.forEach((tag, idx) => {
      if (idx > 0) doc.addPage([pageW, pageH], orientation);
      const img = getTagImage(tag);
      doc.addImage(img, 'PNG', 0, 0, pageW, pageH, undefined, 'FAST');
    });

    const slug = sizeOption.id.replace(/\./g, '_');
    const outName =
      options?.filename ||
      (tags.length === 1
        ? `${tags[0].barcode}-${slug}-${expanded.length}x.pdf`
        : `La-Trendzo-Batch-${expanded.length}-tags-${slug}.pdf`);
    doc.save(outName);
    return expanded.length;
  }

  // A4 Portrait Sticker Sheet — dynamically fits selected upright tag/round size
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'in',
    format: 'a4',
    compress: true,
  });

  const sheetW = 8.27;
  const sheetH = 11.69;
  const tileW = Math.min(artW, sheetW - 0.8);
  const tileH = Math.min(artH, sheetH - 0.8);
  const minGap = tileW <= 1.2 ? 0.18 : 0.25;
  const cols = Math.max(1, Math.floor((sheetW - 0.5 + minGap) / (tileW + minGap)));
  const rows = Math.max(1, Math.floor((sheetH - 0.5 + minGap) / (tileH + minGap)));
  const perPage = cols * rows;
  const gapX = cols > 1 ? Math.min(0.45, (sheetW - 0.5 - cols * tileW) / (cols - 1)) : 0;
  const gapY = rows > 1 ? Math.min(0.5, (sheetH - 0.5 - rows * tileH) / (rows - 1)) : 0;
  const marginX = (sheetW - (cols * tileW + (cols - 1) * gapX)) / 2;
  const marginY = (sheetH - (rows * tileH + (rows - 1) * gapY)) / 2;

  expanded.forEach((tag, idx) => {
    const slot = idx % perPage;
    if (idx > 0 && slot === 0) doc.addPage('a4', 'portrait');

    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (tileW + gapX);
    const y = marginY + row * (tileH + gapY);

    doc.setDrawColor(190, 190, 190);
    doc.setLineWidth(0.008);
    doc.setLineDashPattern([0.05, 0.05], 0);
    if (shape === 'round') {
      doc.circle(x + tileW / 2, y + tileH / 2, Math.min(tileW, tileH) / 2);
    } else {
      doc.rect(x, y, tileW, tileH);
    }
    doc.setLineDashPattern([], 0);

    const img = getTagImage(tag);
    doc.addImage(img, 'PNG', x, y, tileW, tileH, undefined, 'FAST');
  });

  const slug = sizeOption.id.replace(/\./g, '_');
  const outName =
    options?.filename ||
    (tags.length === 1
      ? `${tags[0].barcode}-${slug}-A4-sheet-${expanded.length}x.pdf`
      : `La-Trendzo-${slug}-A4-Sheet-${expanded.length}-tags.pdf`);
  doc.save(outName);
  return expanded.length;
}
