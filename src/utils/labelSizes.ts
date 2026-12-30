export type LabelSizeGroup =
  | 'Square'
  | 'Round Labels'
  | 'Vertical Tags'
  | 'Roll Output (Rotated)'
  | 'Large Tags';

export type LabelShape = 'rect' | 'round';

export interface LabelSizeOption {
  id: string;
  label: string;
  shortLabel: string;
  widthIn: number;
  heightIn: number;
  artWidthIn: number;
  artHeightIn: number;
  isRollRotated: boolean;
  shape: LabelShape;
  group: LabelSizeGroup;
}

export const PDF_LABEL_SIZES: LabelSizeOption[] = [
  // Square
  {
    id: '2x2',
    label: '2" × 2" — Square',
    shortLabel: '2×2"',
    widthIn: 2,
    heightIn: 2,
    artWidthIn: 2,
    artHeightIn: 2,
    isRollRotated: false,
    shape: 'rect',
    group: 'Square',
  },
  {
    id: '3x3',
    label: '3" × 3" — Square',
    shortLabel: '3×3"',
    widthIn: 3,
    heightIn: 3,
    artWidthIn: 3,
    artHeightIn: 3,
    isRollRotated: false,
    shape: 'rect',
    group: 'Square',
  },
  {
    id: '4x4',
    label: '4" × 4" — Square',
    shortLabel: '4×4"',
    widthIn: 4,
    heightIn: 4,
    artWidthIn: 4,
    artHeightIn: 4,
    isRollRotated: false,
    shape: 'rect',
    group: 'Square',
  },

  // Round Labels
  {
    id: '1x1-round',
    label: '1" × 1" — Round',
    shortLabel: '1×1" Round',
    widthIn: 1,
    heightIn: 1,
    artWidthIn: 1,
    artHeightIn: 1,
    isRollRotated: false,
    shape: 'round',
    group: 'Round Labels',
  },
  {
    id: '2x2-round',
    label: '2" × 2" — Round',
    shortLabel: '2×2" Round',
    widthIn: 2,
    heightIn: 2,
    artWidthIn: 2,
    artHeightIn: 2,
    isRollRotated: false,
    shape: 'round',
    group: 'Round Labels',
  },
  {
    id: '3x3-round',
    label: '3" × 3" — Round',
    shortLabel: '3×3" Round',
    widthIn: 3,
    heightIn: 3,
    artWidthIn: 3,
    artHeightIn: 3,
    isRollRotated: false,
    shape: 'round',
    group: 'Round Labels',
  },
  {
    id: '4x4-round',
    label: '4" × 4" — Round',
    shortLabel: '4×4" Round',
    widthIn: 4,
    heightIn: 4,
    artWidthIn: 4,
    artHeightIn: 4,
    isRollRotated: false,
    shape: 'round',
    group: 'Round Labels',
  },

  // Vertical Tags
  {
    id: '2x3',
    label: '2" × 3" — Vertical Tag',
    shortLabel: '2×3"',
    widthIn: 2,
    heightIn: 3,
    artWidthIn: 2,
    artHeightIn: 3,
    isRollRotated: false,
    shape: 'rect',
    group: 'Vertical Tags',
  },
  {
    id: '2x4',
    label: '2" × 4" — Tall Tag',
    shortLabel: '2×4"',
    widthIn: 2,
    heightIn: 4,
    artWidthIn: 2,
    artHeightIn: 4,
    isRollRotated: false,
    shape: 'rect',
    group: 'Vertical Tags',
  },
  {
    id: '2.5x3.5',
    label: '2.5" × 3.5" — Standard Tag',
    shortLabel: '2.5×3.5"',
    widthIn: 2.5,
    heightIn: 3.5,
    artWidthIn: 2.5,
    artHeightIn: 3.5,
    isRollRotated: false,
    shape: 'rect',
    group: 'Vertical Tags',
  },
  {
    id: '3x4',
    label: '3" × 4" — Medium Tag',
    shortLabel: '3×4"',
    widthIn: 3,
    heightIn: 4,
    artWidthIn: 3,
    artHeightIn: 4,
    isRollRotated: false,
    shape: 'rect',
    group: 'Vertical Tags',
  },
  {
    id: '3x5',
    label: '3" × 5" — Large Tag',
    shortLabel: '3×5"',
    widthIn: 3,
    heightIn: 5,
    artWidthIn: 3,
    artHeightIn: 5,
    isRollRotated: false,
    shape: 'rect',
    group: 'Vertical Tags',
  },

  // Roll Output (Rotated for horizontal thermal rolls)
  {
    id: '3x2',
    label: '3" × 2" Roll (2×3" Rotated)',
    shortLabel: '2×3" Rotated',
    widthIn: 3,
    heightIn: 2,
    artWidthIn: 2,
    artHeightIn: 3,
    isRollRotated: true,
    shape: 'rect',
    group: 'Roll Output (Rotated)',
  },
  {
    id: '4x2',
    label: '4" × 2" Roll (2×4" Rotated)',
    shortLabel: '2×4" Rotated',
    widthIn: 4,
    heightIn: 2,
    artWidthIn: 2,
    artHeightIn: 4,
    isRollRotated: true,
    shape: 'rect',
    group: 'Roll Output (Rotated)',
  },
  {
    id: '4x3',
    label: '4" × 3" Roll (3×4" Rotated)',
    shortLabel: '3×4" Rotated',
    widthIn: 4,
    heightIn: 3,
    artWidthIn: 3,
    artHeightIn: 4,
    isRollRotated: true,
    shape: 'rect',
    group: 'Roll Output (Rotated)',
  },
  {
    id: '5x4',
    label: '5" × 4" Roll (4×5" Rotated)',
    shortLabel: '4×5" Rotated',
    widthIn: 5,
    heightIn: 4,
    artWidthIn: 4,
    artHeightIn: 5,
    isRollRotated: true,
    shape: 'rect',
    group: 'Roll Output (Rotated)',
  },

  // Large Tags
  {
    id: '4x5',
    label: '4" × 5" — Large Vertical',
    shortLabel: '4×5"',
    widthIn: 4,
    heightIn: 5,
    artWidthIn: 4,
    artHeightIn: 5,
    isRollRotated: false,
    shape: 'rect',
    group: 'Large Tags',
  },
  {
    id: '4x6',
    label: '4" × 6" — XL / Shipping Tag',
    shortLabel: '4×6"',
    widthIn: 4,
    heightIn: 6,
    artWidthIn: 4,
    artHeightIn: 6,
    isRollRotated: false,
    shape: 'rect',
    group: 'Large Tags',
  },
];

export const LABEL_SIZE_GROUPS: LabelSizeGroup[] = [
  'Square',
  'Round Labels',
  'Vertical Tags',
  'Roll Output (Rotated)',
  'Large Tags',
];

export function getLabelSizeOption(id?: string): LabelSizeOption {
  return (
    PDF_LABEL_SIZES.find((opt) => opt.id === id) ||
    PDF_LABEL_SIZES.find((opt) => opt.id === '2x3')!
  );
}
