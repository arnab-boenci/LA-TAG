import {
  CompanySettings,
  CompanyType,
  GarmentSize,
  Gender,
  InventoryItem,
  ProductTypeOption,
  SavedTagRecord,
} from '../types';

export const GARMENT_SIZES: GarmentSize[] = [
  'XXS',
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '3XL',
  '4XL',
  'FREE',
];

export const JEANS_SIZES: GarmentSize[] = [
  '26',
  '28',
  '30',
  '32',
  '34',
  '36',
  '38',
  '40',
];

export const COMMON_COLOURS: string[] = [
  'Black',
  'White',
  'Off White',
  'Navy Blue',
  'Sky Blue',
  'Royal Blue',
  'Maroon',
  'Red',
  'Wine',
  'Pink',
  'Peach',
  'Mustard',
  'Yellow',
  'Olive Green',
  'Bottle Green',
  'Grey',
  'Beige',
  'Brown',
  'Lavender',
  'Multicolour',
];

export function isJeansType(type?: Pick<ProductTypeOption, 'label' | 'id'> | null): boolean {
  if (!type) return false;
  return (
    type.label.trim().toLowerCase().includes('jeans') ||
    type.id.toLowerCase().includes('jeans')
  );
}

export const DEFAULT_HANDCRAFT_SIZES: GarmentSize[] = [
  'Small',
  'Medium',
  'Large',
  'Free',
];

export const DEFAULT_PRODUCT_TYPES: ProductTypeOption[] = [
  // Garments — Women
  { id: 'w-kurti', gender: 'women', label: 'Kurti', code: 'WK', companyType: 'garments' },
  { id: 'w-tops', gender: 'women', label: 'Tops', code: 'WT', companyType: 'garments' },
  { id: 'w-jeans', gender: 'women', label: 'Jeans', code: 'WJ', companyType: 'garments' },
  { id: 'w-gown', gender: 'women', label: 'Gown', code: 'WG', companyType: 'garments' },
  { id: 'w-frock', gender: 'women', label: 'Frock', code: 'WF', companyType: 'garments' },
  { id: 'w-dress', gender: 'women', label: 'Dress', code: 'WD', companyType: 'garments' },
  { id: 'w-saree', gender: 'women', label: 'Saree', code: 'WS', companyType: 'garments' },
  { id: 'w-leggings', gender: 'women', label: 'Leggings', code: 'WL', companyType: 'garments' },
  { id: 'w-palazzo', gender: 'women', label: 'Palazzo', code: 'WP', companyType: 'garments' },
  // Garments — Men
  { id: 'm-tshirt', gender: 'men', label: 'T-Shirt', code: 'MT', companyType: 'garments' },
  { id: 'm-shirt', gender: 'men', label: 'Shirt', code: 'MS', companyType: 'garments' },
  { id: 'm-jeans', gender: 'men', label: 'Jeans', code: 'MJ', companyType: 'garments' },
  { id: 'm-kurta', gender: 'men', label: 'Kurta', code: 'MK', companyType: 'garments' },
  { id: 'm-trousers', gender: 'men', label: 'Trousers', code: 'MTR', companyType: 'garments' },
  { id: 'm-shorts', gender: 'men', label: 'Shorts', code: 'MSH', companyType: 'garments' },
  { id: 'm-jacket', gender: 'men', label: 'Jacket', code: 'MJK', companyType: 'garments' },
  { id: 'm-hoodie', gender: 'men', label: 'Hoodie', code: 'MH', companyType: 'garments' },
];

export const DEFAULT_HANDCRAFT_TYPES: ProductTypeOption[] = [
  // Handcraft — Women
  { id: 'w-hc-bag', gender: 'women', label: 'Handmade Bag', code: 'WHB', companyType: 'handcraft' },
  { id: 'w-hc-jewellery', gender: 'women', label: 'Jewellery', code: 'WHJ', companyType: 'handcraft' },
  { id: 'w-hc-shawl', gender: 'women', label: 'Handloom Shawl', code: 'WHS', companyType: 'handcraft' },
  { id: 'w-hc-clutch', gender: 'women', label: 'Clutch', code: 'WHC', companyType: 'handcraft' },
  // Handcraft — Men
  { id: 'm-hc-wallet', gender: 'men', label: 'Leather Wallet', code: 'MHW', companyType: 'handcraft' },
  { id: 'm-hc-belt', gender: 'men', label: 'Handmade Belt', code: 'MHB', companyType: 'handcraft' },
  { id: 'm-hc-stole', gender: 'men', label: 'Handloom Stole', code: 'MHS', companyType: 'handcraft' },
  { id: 'm-hc-decor', gender: 'men', label: 'Wood Craft', code: 'MHD', companyType: 'handcraft' },
];

export function getCompanyType(settings: Pick<CompanySettings, 'companyType'>): CompanyType {
  return settings.companyType === 'handcraft' ? 'handcraft' : 'garments';
}

export function getProductTypesForCompany(
  settings: Pick<CompanySettings, 'companyType' | 'productTypes'>,
  gender?: Gender
): ProductTypeOption[] {
  const active = getCompanyType(settings);
  return settings.productTypes.filter((t) => {
    const tCompany: CompanyType = t.companyType === 'handcraft' ? 'handcraft' : 'garments';
    if (tCompany !== active) return false;
    if (gender && t.gender !== gender) return false;
    return true;
  });
}

export function getItemCompanyType(
  item: Pick<InventoryItem, 'companyType' | 'productTypeId'>,
  settings: Pick<CompanySettings, 'productTypes'>
): CompanyType {
  if (item.companyType === 'handcraft' || item.companyType === 'garments') {
    return item.companyType;
  }
  const matched = settings.productTypes.find((t) => t.id === item.productTypeId);
  if (matched?.companyType === 'handcraft') return 'handcraft';
  return 'garments';
}

export function getCustomSizes(
  settings: Pick<CompanySettings, 'customSizesByType'>,
  companyType: CompanyType
): string[] {
  const list = settings.customSizesByType?.[companyType];
  return Array.isArray(list) ? list : [];
}

export function getSizesForType(
  settings: Pick<CompanySettings, 'companyType' | 'customSizesByType'>,
  type?: Pick<ProductTypeOption, 'label' | 'id' | 'companyType'> | null
): GarmentSize[] {
  const activeCompany: CompanyType =
    type?.companyType === 'handcraft' || type?.companyType === 'garments'
      ? type.companyType
      : getCompanyType(settings);
  const custom = getCustomSizes(settings, activeCompany);
  const base =
    activeCompany === 'handcraft'
      ? DEFAULT_HANDCRAFT_SIZES
      : isJeansType(type)
      ? JEANS_SIZES
      : GARMENT_SIZES;

  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of [...base, ...custom]) {
    const clean = String(s).trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function getAllKnownSizes(
  settings: Pick<CompanySettings, 'customSizesByType'>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of [
    ...GARMENT_SIZES,
    ...JEANS_SIZES,
    ...DEFAULT_HANDCRAFT_SIZES,
    ...getCustomSizes(settings, 'garments'),
    ...getCustomSizes(settings, 'handcraft'),
  ]) {
    const key = s.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(s);
    }
  }
  return out;
}

export const DEFAULT_SETTINGS: CompanySettings = {
  companyName: 'La Trendzo',
  companyType: 'garments',
  isRegistered: true,
  tagline: 'A Fashion For Everyone',
  barcodePrefix: 'LTAKA',
  manufacturerAddress: 'Arambagh, Hooghly, India',
  originLine: 'Made in India',
  showTaxNote: true,
  showBorderFrame: true,
  showGenderLabel: true,
  currencySymbol: '₹',
  labelStyle: 'classic',
  printRotation: 'cw90',
  tagSize: '2x3',
  pdfSizeId: '2x3',
  productTypes: [...DEFAULT_PRODUCT_TYPES, ...DEFAULT_HANDCRAFT_TYPES],
  customSizesByType: { garments: [], handcraft: [] },
};

const KEYS = {
  settings: 'latrendzo_settings_v1',
  batch: 'latrendzo_batch_v1',
  history: 'latrendzo_history_v1',
  inventory: 'latrendzo_inventory_v1',
} as const;

export function loadSettings(): CompanySettings {
  try {
    const raw = localStorage.getItem(KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CompanySettings>;
    const migratedAddress =
      !parsed.manufacturerAddress ||
      parsed.manufacturerAddress.trim() === 'Arambagh, Hooghly'
        ? DEFAULT_SETTINGS.manufacturerAddress
        : parsed.manufacturerAddress;
    const rawTypes: ProductTypeOption[] =
      Array.isArray(parsed.productTypes) && parsed.productTypes.length > 0
        ? parsed.productTypes.map((t) => ({
            ...t,
            companyType: t.companyType === 'handcraft' ? 'handcraft' : 'garments',
          }))
        : DEFAULT_PRODUCT_TYPES;
    const hasHandcraft = rawTypes.some((t) => t.companyType === 'handcraft');
    const mergedTypes = hasHandcraft
      ? rawTypes
      : [...rawTypes, ...DEFAULT_HANDCRAFT_TYPES];

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      companyType:
        parsed.companyType === 'handcraft' ? 'handcraft' : 'garments',
      isRegistered:
        typeof parsed.isRegistered === 'boolean'
          ? parsed.isRegistered
          : DEFAULT_SETTINGS.isRegistered,
      tagline:
        typeof parsed.tagline === 'string'
          ? parsed.tagline
          : DEFAULT_SETTINGS.tagline,
      manufacturerAddress: migratedAddress,
      pdfSizeId:
        typeof parsed.pdfSizeId === 'string' && parsed.pdfSizeId.trim()
          ? parsed.pdfSizeId
          : DEFAULT_SETTINGS.pdfSizeId,
      productTypes: mergedTypes,
      customSizesByType: {
        garments: Array.isArray(parsed.customSizesByType?.garments)
          ? parsed.customSizesByType!.garments
          : [],
        handcraft: Array.isArray(parsed.customSizesByType?.handcraft)
          ? parsed.customSizesByType!.handcraft
          : [],
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: CompanySettings): void {
  try {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // ignore storage quota failures
  }
}

export function loadBatch(): SavedTagRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.batch);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBatch(items: SavedTagRecord[]): void {
  try {
    localStorage.setItem(KEYS.batch, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadHistory(): SavedTagRecord[] {
  try {
    const raw = localStorage.getItem(KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: SavedTagRecord[]): void {
  try {
    localStorage.setItem(KEYS.history, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore
  }
}

export function loadInventory(): InventoryItem[] {
  try {
    const raw = localStorage.getItem(KEYS.inventory);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInventory(items: InventoryItem[]): void {
  try {
    localStorage.setItem(KEYS.inventory, JSON.stringify(items));
  } catch {
    // ignore
  }
}
