export type Gender = 'women' | 'men';
export type CompanyType = 'garments' | 'handcraft';

export type GarmentSize = string;

export interface ProductTypeOption {
  id: string;
  gender: Gender;
  label: string;
  code: string;
  companyType?: CompanyType;
}

export interface TagDraft {
  gender: Gender;
  productTypeId: string;
  size: GarmentSize;
  mrp: string;
  productCode: string;
  colour: string;
  mfgYear: string;
  copies: number;
}

export interface SavedTagRecord {
  id: string;
  gender: Gender;
  productTypeId: string;
  productTypeLabel: string;
  typeCode: string;
  size: GarmentSize;
  mrp: string;
  productCode: string;
  colour?: string;
  mfgYear?: string;
  barcode: string;
  copies: number;
  createdAt: number;
}

export interface InventoryItem {
  id: string;
  companyType?: CompanyType;
  name: string;
  productCode: string;
  gender: Gender;
  productTypeId: string;
  productTypeLabel: string;
  typeCode: string;
  colour: string;
  costing: string;
  stitchCost?: string;
  clothMeter?: string;
  clothPrice?: string;
  mfgYear?: string;
  imageData?: string;
  description?: string;
  mrp: string;
  totalPieces?: number;
  quantities: Partial<Record<GarmentSize, number>>;
  updatedAt: number;
}

export type PrintRotation = 'cw90' | 'ccw90' | 'none';
export type TagSizePreset = '2x3' | '2x4';

export interface CompanySettings {
  companyName: string;
  companyType?: CompanyType;
  isRegistered: boolean;
  tagline: string;
  barcodePrefix: string;
  manufacturerAddress: string;
  originLine: string;
  showTaxNote: boolean;
  showBorderFrame: boolean;
  showGenderLabel: boolean;
  currencySymbol: string;
  labelStyle: 'classic' | 'compact';
  printRotation: PrintRotation;
  tagSize: TagSizePreset;
  pdfSizeId?: string;
  productTypes: ProductTypeOption[];
  customSizesByType?: Record<CompanyType, string[]>;
}

export type ActiveTab = 'generator' | 'batch' | 'inventory' | 'history' | 'settings';
