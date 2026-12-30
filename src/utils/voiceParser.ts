import { GarmentSize, Gender, ProductTypeOption } from '../types';
import { sanitizeProductCode } from './barcode';
import { COMMON_COLOURS, isJeansType } from './storage';

export interface ParsedVoiceProduct {
  name?: string;
  productCode?: string;
  gender?: Gender;
  productTypeId?: string;
  colour?: string;
  costing?: string;
  stitchCost?: string;
  mrp?: string;
  quantities: Partial<Record<GarmentSize, number>>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
  length: number;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function getSpeechRecognitionConstructor():
  | (new () => BrowserSpeechRecognition)
  | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const SIZE_WORD_PATTERNS: { size: GarmentSize; regex: RegExp }[] = [
  { size: 'XXS', regex: /\b(?:xxs|double\s*extra\s*small|2xs)\b/i },
  { size: 'XS', regex: /\b(?:xs|extra\s*small)\b/i },
  { size: 'XXL', regex: /\b(?:xxl|double\s*xl|2xl|two\s*xl)\b/i },
  { size: '3XL', regex: /\b(?:3xl|xxxl|triple\s*xl|three\s*xl)\b/i },
  { size: '4XL', regex: /\b(?:4xl|xxxxl|four\s*xl)\b/i },
  { size: 'XL', regex: /\b(?:xl|extra\s*large)\b/i },
  { size: 'S', regex: /\b(?:small|size\s*s)\b/i },
  { size: 'M', regex: /\b(?:medium|size\s*m)\b/i },
  { size: 'L', regex: /\b(?:large|size\s*l)\b/i },
  { size: 'FREE', regex: /\b(?:free\s*size|free)\b/i },
];

export function parseVoiceInventoryInput(
  rawTranscript: string,
  productTypes: ProductTypeOption[]
): ParsedVoiceProduct {
  const text = rawTranscript.replace(/\s+/g, ' ').trim();
  const lower = text.toLowerCase();
  const result: ParsedVoiceProduct = { quantities: {} };
  if (!text) return result;

  // 1. Gender
  if (/\b(?:men|mens|men's|gents|male|boy|boys)\b/i.test(lower)) {
    result.gender = 'men';
  } else if (/\b(?:women|womens|women's|ladies|female|girl|girls)\b/i.test(lower)) {
    result.gender = 'women';
  }

  // 2. Product Type matching (prefer longest label first e.g. "T-Shirt" before "Shirt")
  const sortedTypes = [...productTypes].sort(
    (a, b) => b.label.length - a.label.length
  );
  let matchedType: ProductTypeOption | undefined;
  for (const t of sortedTypes) {
    const normalizedLabel = t.label.toLowerCase().replace(/-/g, '[-\\s]?');
    const re = new RegExp(`\\b${normalizedLabel}s?\\b`, 'i');
    if (re.test(lower)) {
      if (!result.gender || t.gender === result.gender) {
        matchedType = t;
        break;
      }
      if (!matchedType) matchedType = t;
    }
  }
  if (matchedType) {
    result.productTypeId = matchedType.id;
    if (!result.gender) result.gender = matchedType.gender;
  }

  // 3. Product Code: "code 123", "product code ab12", "style 45"
  const codeMatch = text.match(
    /\b(?:product\s*code|item\s*code|style\s*code|code|sku)\s*(?:is|number|no\.?)?\s*[:#-]?\s*([a-z0-9-]{1,14})/i
  );
  if (codeMatch?.[1]) {
    result.productCode = sanitizeProductCode(codeMatch[1]);
  }

  // 4. Costing: "cost 320", "costing 320", "purchase 320", "rate 320"
  const costMatch = text.match(
    /\b(?:costing|cost\s*price|cost|purchase|cp)\s*(?:is|rs\.?|rupees|₹)?\s*(\d+(?:\.\d{1,2})?)/i
  );
  if (costMatch?.[1]) {
    result.costing = costMatch[1];
  }

  // 4b. Stitch Cost: "stitch 80", "stitch cost 80", "stitching 80"
  const stitchMatch = text.match(
    /\b(?:stitching\s*cost|stitch\s*cost|stitching|stitch)\s*(?:is|rs\.?|rupees|₹)?\s*(\d+(?:\.\d{1,2})?)/i
  );
  if (stitchMatch?.[1]) {
    result.stitchCost = stitchMatch[1];
  }

  // 5. MRP: "mrp 999", "price 999", "selling 999"
  const mrpMatch = text.match(
    /\b(?:mrp|selling\s*price|sale\s*price|price)\s*(?:is|rs\.?|rupees|₹)?\s*(\d+(?:\.\d{1,2})?)/i
  );
  if (mrpMatch?.[1]) {
    result.mrp = mrpMatch[1];
  }

  // 6. Colour (longest match first so "Navy Blue" wins over "Blue")
  const colours = [...COMMON_COLOURS, 'Blue', 'Green', 'Cream', 'Purple', 'Orange', 'Teal', 'Gold', 'Silver', 'Denim'].sort(
    (a, b) => b.length - a.length
  );
  for (const c of colours) {
    const re = new RegExp(`\\b${c.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (re.test(text)) {
      result.colour = c;
      break;
    }
  }

  // 7. Size-wise quantities
  const isJeans = isJeansType(matchedType);
  if (isJeans) {
    const jeansSizes: GarmentSize[] = ['26', '28', '30', '32', '34', '36', '38', '40'];
    for (const s of jeansSizes) {
      // Matches "28 5", "28: 5", "size 28 5 pcs", "28 five"
      const re = new RegExp(`\\b${s}\\s*(?:qty|quantity|pcs|pieces|piece|:|-)?\\s+(\\d{1,3})\\b`, 'i');
      const m = text.match(re);
      if (m?.[1]) {
        result.quantities[s] = Math.max(0, parseInt(m[1], 10));
      }
    }
  } else {
    // Handle written-out + shorthand sizes cleanly
    const sizeTokens: { size: GarmentSize; pat: string }[] = [
      { size: 'XXS', pat: 'xxs|double\\s*extra\\s*small|2xs' },
      { size: 'XS', pat: 'xs|extra\\s*small' },
      { size: 'XXL', pat: 'xxl|double\\s*xl|2xl|two\\s*xl' },
      { size: '3XL', pat: '3xl|xxxl|triple\\s*xl|three\\s*xl' },
      { size: '4XL', pat: '4xl|xxxxl|four\\s*xl' },
      { size: 'XL', pat: 'xl|extra\\s*large' },
      { size: 'FREE', pat: 'free\\s*size|free' },
      { size: 'S', pat: 'small|s' },
      { size: 'M', pat: 'medium|m' },
      { size: 'L', pat: 'large|l' },
    ];

    // Mask out matched code/mrp/cost segments so single letters don't misfire
    let cleanedForSizes = ` ${text} `;
    if (codeMatch?.[0]) cleanedForSizes = cleanedForSizes.replace(codeMatch[0], ' ');
    if (costMatch?.[0]) cleanedForSizes = cleanedForSizes.replace(costMatch[0], ' ');
    if (stitchMatch?.[0]) cleanedForSizes = cleanedForSizes.replace(stitchMatch[0], ' ');
    if (mrpMatch?.[0]) cleanedForSizes = cleanedForSizes.replace(mrpMatch[0], ' ');

    for (const { size, pat } of sizeTokens) {
      const re = new RegExp(
        `(?:^|\\s)(?:size\\s+)?(?:${pat})\\s*(?:qty|quantity|pcs|pieces|piece|:|-)?\\s+(\\d{1,3})(?=\\s|$|[,.;])`,
        'gi'
      );
      const match = re.exec(cleanedForSizes);
      if (match?.[1]) {
        const qty = parseInt(match[1], 10);
        if (qty > 0 && qty <= 999) {
          result.quantities[size] = qty;
          cleanedForSizes = cleanedForSizes.replace(match[0], ' ');
        }
      }
    }
  }

  // 8. Derive Product Name from leading phrase before keywords (code / cost / mrp / size qty)
  let nameCandidate = text;
  const cutKeywords = [
    /\b(?:product\s*code|item\s*code|style\s*code|code|sku)\b/i,
    /\b(?:costing|cost\s*price|cost|stitching|stitch|purchase|mrp|price)\b/i,
    /\b(?:qty|quantity)\b/i,
    ...SIZE_WORD_PATTERNS.map(
      (p) => new RegExp(`${p.regex.source}\\s+\\d+`, 'i')
    ),
  ];
  for (const re of cutKeywords) {
    const idx = nameCandidate.search(re);
    if (idx > 0) {
      nameCandidate = nameCandidate.slice(0, idx);
    }
  }
  nameCandidate = nameCandidate.replace(/[,:;-]+$/g, '').trim();
  if (nameCandidate.length >= 2) {
    // Cleanly capitalize each word
    result.name = nameCandidate
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
      .slice(0, 60);
  }

  return result;
}
