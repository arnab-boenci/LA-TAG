export function sanitizeProductCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
}

export function sanitizePrefix(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'LTAKA';
}

export function sanitizeTypeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

export function buildBarcodeValue(
  prefix: string,
  productCode: string,
  typeCode: string
): string {
  const cleanPrefix = sanitizePrefix(prefix);
  const cleanProduct = sanitizeProductCode(productCode) || '123';
  const cleanType = sanitizeTypeCode(typeCode) || 'WK';
  return `${cleanPrefix}${cleanProduct}${cleanType}`;
}

export function formatMrpDisplay(raw: string, currencySymbol: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return `${currencySymbol}0`;
  const numeric = Number(trimmed.replace(/,/g, ''));
  if (Number.isNaN(numeric)) return `${currencySymbol}${trimmed}`;
  // Format with Indian numbering system cleanly (e.g. 1,499)
  const formatted = Number.isInteger(numeric)
    ? numeric.toLocaleString('en-IN')
    : numeric.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currencySymbol}${formatted}`;
}

export function formatMrpPdfText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Rs. 0';
  const numeric = Number(trimmed.replace(/,/g, ''));
  if (Number.isNaN(numeric)) return `Rs. ${trimmed}`;
  const formatted = Number.isInteger(numeric)
    ? numeric.toLocaleString('en-IN')
    : numeric.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `Rs. ${formatted}`;
}

export function formatRelativeDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}
