import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  ImagePlus,
  ListPlus,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Pencil,
  Plus,
  ScanText,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import defaultMenGarmentImg from '../assets/images/default_garment_placeholder_1798629931731.jpg';
import defaultWomenGarmentImg from '../assets/images/default_women_garment_1798630082405.jpg';
import {
  CompanySettings,
  GarmentSize,
  Gender,
  InventoryItem,
  ProductTypeOption,
  SavedTagRecord,
} from '../types';
import {
  buildBarcodeValue,
  formatMrpDisplay,
  sanitizeProductCode,
} from '../utils/barcode';
import {
  COMMON_COLOURS,
  getAllKnownSizes,
  getCompanyType,
  getItemCompanyType,
  getProductTypesForCompany,
  getSizesForType,
  isJeansType,
} from '../utils/storage';
import {
  BrowserSpeechRecognition,
  getSpeechRecognitionConstructor,
  parseVoiceInventoryInput,
} from '../utils/voiceParser';
import { CameraCaptureModal } from './CameraCaptureModal';
import { MakeTagsModal, TagSelectionSource } from './MakeTagsModal';

function getDefaultGarmentImg(gender: Gender): string {
  return gender === 'women' ? defaultWomenGarmentImg : defaultMenGarmentImg;
}

interface InventoryViewProps {
  items: InventoryItem[];
  settings: CompanySettings;
  onChange: (next: InventoryItem[]) => void;
  onChangePdfSize: (pdfSizeId: string) => void;
  onSendToBatch: (records: SavedTagRecord[]) => void;
  onNotify: (message: string) => void;
}

interface FormState {
  editingId: string | null;
  name: string;
  productCode: string;
  gender: Gender;
  productTypeId: string;
  colour: string;
  costing: string;
  stitchCost: string;
  clothMeter: string;
  clothPrice: string;
  mfgYear: string;
  imageData: string;
  description: string;
  mrp: string;
  totalPieces: string;
  quantities: Partial<Record<GarmentSize, number>>;
}

interface CodeGroupSummary {
  code: string;
  gender: Gender;
  productTypeId: string;
  productTypeLabel: string;
  typeCode: string;
  names: string[];
  colours: string[];
  mfgYears: string[];
  imageData: string;
  entriesCount: number;
  totalQty: number;
  totalCost: number;
  mrp: string;
  quantities: Partial<Record<GarmentSize, number>>;
}

function getInitialForm(settings: CompanySettings): FormState {
  const defaultType =
    getProductTypesForCompany(settings, 'women')[0] ||
    getProductTypesForCompany(settings)[0] ||
    settings.productTypes[0];
  return {
    editingId: null,
    name: '',
    productCode: '',
    gender: 'women',
    productTypeId: defaultType?.id || '',
    colour: '',
    costing: '',
    stitchCost: '',
    clothMeter: '',
    clothPrice: '',
    mfgYear: '',
    imageData: '',
    description: '',
    mrp: '',
    totalPieces: '',
    quantities: {},
  };
}

function compressProductImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxSide = 320;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function prepareSlipImageForOcr(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read slip image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
        const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getSizeSum(quantities: Partial<Record<GarmentSize, number>>): number {
  return Object.values(quantities).reduce<number>(
    (sum, n) => sum + (Number(n) > 0 ? Number(n) : 0),
    0
  );
}

function getTotalQty(
  item: Pick<InventoryItem, 'quantities' | 'totalPieces'>
): number {
  const sizeSum = getSizeSum(item.quantities);
  const direct = Math.max(0, Math.floor(Number(item.totalPieces) || 0));
  return direct > 0 ? Math.max(direct, sizeSum) : sizeSum;
}

function parseMoney(raw?: string): number {
  const n = Number(String(raw ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function getUnitTotalCost(item: Pick<InventoryItem, 'costing' | 'stitchCost'>): number {
  return parseMoney(item.costing) + parseMoney(item.stitchCost);
}

export function InventoryView({
  items,
  settings,
  onChange,
  onChangePdfSize,
  onSendToBatch,
  onNotify,
}: InventoryViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(() => getInitialForm(settings));
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | Gender>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [listView, setListView] = useState<'products' | 'codes'>('products');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [tagSource, setTagSource] = useState<TagSelectionSource | null>(null);

  // Voice-to-text state (full product)
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const transcriptRef = useRef('');

  // Voice-to-text state (product description only)
  const [isDescListening, setIsDescListening] = useState(false);
  const [descInterim, setDescInterim] = useState('');
  const descRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const descBaseRef = useRef('');
  const descFinalRef = useRef('');
  const descInterimRef = useRef('');

  // Slip image OCR state
  const [isScanningSlip, setIsScanningSlip] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [scanPreview, setScanPreview] = useState('');
  const [scanSummary, setScanSummary] = useState('');
  const [scanError, setScanError] = useState('');
  const slipUploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      try {
        descRecognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  const activeCompanyType = getCompanyType(settings);
  const activeCompanyLabel =
    activeCompanyType === 'handcraft' ? 'Handcraft' : 'Garments';

  const activeItems = useMemo(
    () =>
      items.filter(
        (it) => getItemCompanyType(it, settings) === activeCompanyType
      ),
    [items, settings, activeCompanyType]
  );

  useEffect(() => {
    setTypeFilter('all');
    setExpandedId(null);
    setTagSource(null);
    setShowForm(false);
    setForm(getInitialForm(settings));
    setScanPreview('');
    setScanSummary('');
    setScanError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompanyType]);

  const formTypes: ProductTypeOption[] = useMemo(
    () => getProductTypesForCompany(settings, form.gender),
    [settings, form.gender]
  );
  const selectedType =
    formTypes.find((t) => t.id === form.productTypeId) || formTypes[0];
  const formIsJeans =
    getCompanyType(settings) !== 'handcraft' && isJeansType(selectedType);
  const formSizes: GarmentSize[] = useMemo(
    () => getSizesForType(settings, selectedType),
    [settings, selectedType]
  );

  const getOrderedSizesForEntry = (
    productTypeId: string,
    productTypeLabel: string,
    quantities: Partial<Record<GarmentSize, number>>
  ): GarmentSize[] => {
    const matched = settings.productTypes.find((t) => t.id === productTypeId);
    const base = getSizesForType(
      settings,
      matched || { id: productTypeId, label: productTypeLabel }
    );
    const seen = new Set(base.map((s) => s.toLowerCase()));
    const extras: string[] = [];
    for (const [k, v] of Object.entries(quantities)) {
      if ((Number(v) || 0) > 0 && !seen.has(k.toLowerCase())) {
        seen.add(k.toLowerCase());
        extras.push(k);
      }
    }
    return [...base, ...extras];
  };

  const summary = useMemo(() => {
    let menPieces = 0;
    let womenPieces = 0;

    for (const item of activeItems) {
      const qty = getTotalQty(item);
      if (item.gender === 'men') {
        menPieces += qty;
      } else {
        womenPieces += qty;
      }
    }

    return {
      menPieces,
      womenPieces,
      totalPieces: menPieces + womenPieces,
    };
  }, [activeItems]);

  const filterTypeOptions = useMemo(
    () =>
      getProductTypesForCompany(
        settings,
        genderFilter === 'all' ? undefined : genderFilter
      ),
    [settings, genderFilter]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeItems.filter((it) => {
      if (genderFilter !== 'all' && it.gender !== genderFilter) return false;
      if (typeFilter !== 'all') {
        const matchesId = it.productTypeId === typeFilter;
        const selectedOpt = settings.productTypes.find(
          (t) => t.id === typeFilter
        );
        const matchesCode =
          selectedOpt &&
          it.gender === selectedOpt.gender &&
          it.typeCode.toUpperCase() === selectedOpt.code.toUpperCase();
        if (!matchesId && !matchesCode) return false;
      }
      if (!q) return true;
      return (
        it.productCode.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.productTypeLabel.toLowerCase().includes(q) ||
        (it.colour || '').toLowerCase().includes(q) ||
        buildBarcodeValue(
          settings.barcodePrefix,
          it.productCode,
          it.typeCode
        )
          .toLowerCase()
          .includes(q)
      );
    });
  }, [activeItems, search, genderFilter, typeFilter, settings.barcodePrefix, settings.productTypes]);

  // Code-wise aggregated totals across matching inventory entries
  const codeGroups = useMemo<CodeGroupSummary[]>(() => {
    const map = new Map<string, CodeGroupSummary>();
    for (const it of filteredItems) {
      const codeKey = it.productCode.toUpperCase();
      const qty = getTotalQty(it);
      const cost = qty * getUnitTotalCost(it);
      const existing = map.get(codeKey);
      if (!existing) {
        map.set(codeKey, {
          code: codeKey,
          gender: it.gender,
          productTypeId: it.productTypeId,
          productTypeLabel: it.productTypeLabel,
          typeCode: it.typeCode,
          names: [it.name],
          colours: it.colour?.trim() ? [it.colour.trim()] : [],
          mfgYears: it.mfgYear?.trim() ? [it.mfgYear.trim()] : [],
          imageData: it.imageData || '',
          entriesCount: 1,
          totalQty: qty,
          totalCost: cost,
          mrp: it.mrp || '0',
          quantities: { ...it.quantities },
        });
      } else {
        existing.entriesCount += 1;
        existing.totalQty += qty;
        existing.totalCost += cost;
        if (!existing.imageData && it.imageData) {
          existing.imageData = it.imageData;
        }
        if (!existing.names.includes(it.name)) existing.names.push(it.name);
        if (
          it.colour?.trim() &&
          !existing.colours.includes(it.colour.trim())
        ) {
          existing.colours.push(it.colour.trim());
        }
        if (
          it.mfgYear?.trim() &&
          !existing.mfgYears.includes(it.mfgYear.trim())
        ) {
          existing.mfgYears.push(it.mfgYear.trim());
        }
        for (const [k, v] of Object.entries(it.quantities)) {
          const sizeKey = k as GarmentSize;
          const add = Math.max(0, Number(v) || 0);
          if (add > 0) {
            existing.quantities[sizeKey] =
              (Number(existing.quantities[sizeKey]) || 0) + add;
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.code.localeCompare(b.code, undefined, { numeric: true })
    );
  }, [filteredItems]);

  const formSizeSum = useMemo(
    () =>
      formSizes.reduce(
        (sum, s) =>
          sum + (Number(form.quantities[s]) > 0 ? Number(form.quantities[s]) : 0),
        0
      ),
    [form.quantities, formSizes]
  );

  const formTotalQty = useMemo(() => {
    const manual = Math.max(0, Math.floor(Number(form.totalPieces) || 0));
    return manual > 0 ? manual : formSizeSum;
  }, [form.totalPieces, formSizeSum]);

  const duplicateCodeMatch = useMemo(() => {
    const normalized = sanitizeProductCode(form.productCode).toUpperCase();
    if (!normalized) return null;
    return (
      activeItems.find(
        (it) =>
          it.id !== form.editingId &&
          it.gender === form.gender &&
          sanitizeProductCode(it.productCode).toUpperCase() === normalized
      ) || null
    );
  }, [activeItems, form.productCode, form.gender, form.editingId]);

  const clearScanState = () => {
    setScanPreview('');
    setScanSummary('');
    setScanError('');
  };

  const handleScanSlipFile = async (file: File) => {
    setShowForm(true);
    setShowCameraModal(false);
    setScanError('');
    setScanSummary('');
    setIsScanningSlip(true);

    try {
      const prepared = await prepareSlipImageForOcr(file);
      setScanPreview(prepared.dataUrl);

      const response = await fetch('/api/inventory/scan-slip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        data?: {
          name?: string;
          clothMeter?: string;
          clothPrice?: string;
          productCode?: string;
          colour?: string;
          stitchCost?: string;
          mrp?: string;
          costing?: string;
          mfgYear?: string;
          totalPieces?: string;
        };
        error?: string;
      };

      if (!response.ok || !payload.data) {
        throw new Error(
          payload.error || 'Could not read text from this image. Try a clearer photo.'
        );
      }

      const d = payload.data as {
        name?: string;
        clothMeter?: string;
        clothPrice?: string;
        productCode?: string;
        colour?: string;
        stitchCost?: string;
        mrp?: string;
        costing?: string;
        mfgYear?: string;
        totalPieces?: string;
        variants?: Array<{
          colour?: string;
          productCode?: string;
          name?: string;
        }>;
      };

      const targetGender = form.gender;
      const categoryLabel = targetGender === 'women' ? 'Women' : 'Men';
      const existingCodesInCategory = new Set(
        activeItems
          .filter((it) => it.gender === targetGender)
          .map((it) => sanitizeProductCode(it.productCode).toUpperCase())
          .filter(Boolean)
      );

      // Build ordered list of colour+code variants from scan result
      const rawVariants = Array.isArray(d.variants) ? d.variants : [];
      const variants: Array<{
        colour: string;
        productCode: string;
        name: string;
      }> = [];
      for (const v of rawVariants) {
        const codeRaw = v.productCode
          ? v.productCode.split(/[\n,;\/|]+/)[0]?.trim() || ''
          : '';
        const cleanVCode = codeRaw ? sanitizeProductCode(codeRaw) : '';
        const cleanVColour = v.colour
          ? v.colour.split(/[\n,;\/|&]+/)[0]?.trim() || ''
          : '';
        const cleanVName = (v.name || d.name || '').trim();
        if (cleanVCode || cleanVColour) {
          variants.push({
            colour: cleanVColour,
            productCode: cleanVCode,
            name: cleanVName,
          });
        }
      }

      if (variants.length === 0) {
        const firstCodeRaw = d.productCode
          ? d.productCode.split(/[\n,;\/|]+/)[0]?.trim() || ''
          : '';
        const cleanFirstCode = firstCodeRaw
          ? sanitizeProductCode(firstCodeRaw)
          : '';
        const cleanFirstColour = d.colour
          ? d.colour.split(/[\n,;\/|&]+/)[0]?.trim() || ''
          : '';
        if (cleanFirstCode || cleanFirstColour) {
          variants.push({
            colour: cleanFirstColour,
            productCode: cleanFirstCode,
            name: (d.name || '').trim(),
          });
        }
      }

      // Skip variants whose code is already added in this category
      const skippedCodes: string[] = [];
      let chosenVariant: {
        colour: string;
        productCode: string;
        name: string;
      } | null = null;
      let chosenIndex = -1;

      for (let i = 0; i < variants.length; i++) {
        const v = variants[i];
        const upperCode = v.productCode.toUpperCase();
        if (upperCode && existingCodesInCategory.has(upperCode)) {
          skippedCodes.push(v.productCode);
          continue;
        }
        chosenVariant = v;
        chosenIndex = i;
        break;
      }

      const allVariantsAlreadyExist =
        variants.length > 0 &&
        variants.every((v) => v.productCode) &&
        !chosenVariant;

      const cleanCode = chosenVariant?.productCode || '';
      const cleanColour = chosenVariant?.colour || '';
      const cleanName = (chosenVariant?.name || d.name || '').trim();
      const cleanPieces = d.totalPieces
        ? (() => {
            const n = Math.floor(Number(d.totalPieces) || 0);
            return n > 0 ? String(n) : '';
          })()
        : '';

      const filled: string[] = [];
      if (cleanName) filled.push('Name');
      if (d.clothMeter) filled.push('Meter');
      if (d.clothPrice) filled.push('Cloth Price');
      if (cleanCode) filled.push(`Code ${cleanCode}`);
      if (cleanColour) filled.push(`Colour ${cleanColour}`);
      if (d.stitchCost) filled.push('Stitch');
      if (d.mrp) filled.push('MRP');
      if (d.costing) filled.push('Cost');
      if (d.mfgYear) filled.push('Mfg Year');
      if (cleanPieces) filled.push(`Total Pieces ${cleanPieces}`);

      setForm((prev) => ({
        ...prev,
        name: cleanName || prev.name,
        clothMeter: d.clothMeter || prev.clothMeter,
        clothPrice: d.clothPrice || prev.clothPrice,
        productCode: allVariantsAlreadyExist
          ? prev.productCode
          : cleanCode || prev.productCode,
        colour: allVariantsAlreadyExist
          ? prev.colour
          : cleanColour || prev.colour,
        stitchCost: d.stitchCost || prev.stitchCost,
        mrp: d.mrp || prev.mrp,
        costing: d.costing || prev.costing,
        mfgYear: d.mfgYear || prev.mfgYear,
        totalPieces: cleanPieces || prev.totalPieces,
      }));

      if (allVariantsAlreadyExist) {
        const list = skippedCodes.join(', ');
        const dupMsg = `All codes from this slip (${list}) are already added in ${categoryLabel}.`;
        setScanError(dupMsg);
        onNotify(dupMsg);
      } else if (filled.length > 0) {
        const variantNote =
          variants.length > 1 && chosenIndex >= 0
            ? ` (Variant ${chosenIndex + 1} of ${variants.length})`
            : '';
        const skippedNote =
          skippedCodes.length > 0
            ? ` · Skipped already added: ${skippedCodes.join(', ')}`
            : '';
        const msg = `Filled${variantNote}: ${filled.join(', ')}${skippedNote}`;
        setScanSummary(msg);
        onNotify(
          skippedCodes.length > 0
            ? `Skipped ${skippedCodes.join(', ')} — filled next code ${cleanCode}.`
            : 'Slip scanned — review the filled fields and save.'
        );
      } else {
        setScanError(
          'No matching product details were found. Try a brighter, closer photo of the slip.'
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to read slip image. Please try again.';
      setScanError(msg);
      onNotify(msg);
    } finally {
      setIsScanningSlip(false);
    }
  };

  const openNewForm = () => {
    clearScanState();
    setForm(getInitialForm(settings));
    setShowForm(true);
  };

  const openEditForm = (item: InventoryItem) => {
    clearScanState();
    const companyTypes = getProductTypesForCompany(settings);
    const matchingType =
      companyTypes.find((t) => t.id === item.productTypeId) ||
      companyTypes.find(
        (t) =>
          t.gender === item.gender &&
          t.code.toUpperCase() === item.typeCode.toUpperCase()
      ) ||
      settings.productTypes.find((t) => t.id === item.productTypeId) ||
      companyTypes.find((t) => t.gender === item.gender);

    setForm({
      editingId: item.id,
      name: item.name,
      productCode: item.productCode,
      gender: item.gender,
      productTypeId: matchingType?.id || '',
      colour: item.colour || '',
      costing: item.costing || '',
      stitchCost: item.stitchCost || '',
      clothMeter: item.clothMeter || '',
      clothPrice: item.clothPrice || '',
      mfgYear: item.mfgYear || '',
      imageData: item.imageData || '',
      description: item.description || '',
      mrp: item.mrp || '',
      totalPieces: (() => {
        const total = getTotalQty(item);
        return total > 0 ? String(total) : '';
      })(),
      quantities: { ...item.quantities },
    });
    setShowForm(true);
  };

  const applyVoiceTranscript = (transcript: string) => {
    const companyTypes = getProductTypesForCompany(settings);
    const parsed = parseVoiceInventoryInput(transcript, companyTypes);
    setShowForm(true);
    setForm((prev) => {
      const nextGender = parsed.gender || prev.gender;
      const nextTypeId =
        parsed.productTypeId ||
        (parsed.gender && parsed.gender !== prev.gender
          ? getProductTypesForCompany(settings, parsed.gender)[0]?.id ||
            prev.productTypeId
          : prev.productTypeId);
      const nextQty: Partial<Record<GarmentSize, number>> = {
        ...prev.quantities,
        ...parsed.quantities,
      };
      const nextSizeSum = getSizeSum(nextQty);
      return {
        ...prev,
        name: parsed.name || prev.name,
        productCode: parsed.productCode || prev.productCode,
        gender: nextGender,
        productTypeId: nextTypeId,
        colour: parsed.colour || prev.colour,
        costing: parsed.costing || prev.costing,
        stitchCost: parsed.stitchCost || prev.stitchCost,
        mrp: parsed.mrp || prev.mrp,
        totalPieces:
          nextSizeSum > 0 ? String(nextSizeSum) : prev.totalPieces,
        quantities: nextQty,
      };
    });
  };

  const stopVoice = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  };

  const stopDescVoice = () => {
    try {
      descRecognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsDescListening(false);
    setDescInterim('');
  };

  const startDescVoice = () => {
    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      onNotify('Voice input is supported in Chrome, Edge, and Android Chrome.');
      return;
    }

    if (isDescListening) {
      stopDescVoice();
      return;
    }

    if (isListening) {
      stopVoice();
    }

    descBaseRef.current = form.description.trim();
    descFinalRef.current = '';
    descInterimRef.current = '';
    setDescInterim('');

    const recognition = new SpeechCtor();
    recognition.lang = 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let finalChunk = '';
      let interimChunk = '';
      for (let i = 0; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalChunk += `${text} `;
        } else {
          interimChunk += `${text} `;
        }
      }
      const cleanFinal = finalChunk.trim();
      const cleanInterim = interimChunk.trim();
      descFinalRef.current = cleanFinal;
      descInterimRef.current = cleanInterim;
      setDescInterim(cleanInterim);

      const combined = [descBaseRef.current, cleanFinal]
        .filter(Boolean)
        .join(' ');
      setForm((prev) => ({ ...prev, description: combined }));
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed') {
        onNotify('Allow microphone permission for voice-to-text.');
      } else if (event.error !== 'aborted') {
        onNotify('Voice capture stopped. Try speaking again.');
      }
      setIsDescListening(false);
      descInterimRef.current = '';
      setDescInterim('');
    };

    recognition.onend = () => {
      setIsDescListening(false);
      const pending = descInterimRef.current;
      descInterimRef.current = '';
      setDescInterim('');
      if (!descFinalRef.current && pending.trim()) {
        const combined = [descBaseRef.current, pending.trim()]
          .filter(Boolean)
          .join(' ');
        setForm((prev) => ({ ...prev, description: combined }));
      }
    };

    descRecognitionRef.current = recognition;
    try {
      recognition.start();
      setIsDescListening(true);
    } catch {
      setIsDescListening(false);
      onNotify('Could not start microphone.');
    }
  };

  const startVoice = () => {
    const SpeechCtor = getSpeechRecognitionConstructor();
    if (!SpeechCtor) {
      onNotify('Voice input is supported in Chrome, Edge, and Android Chrome.');
      return;
    }

    if (isListening) {
      stopVoice();
      return;
    }

    if (isDescListening) {
      stopDescVoice();
    }

    setShowForm(true);
    setLiveTranscript('');
    transcriptRef.current = '';

    const recognition = new SpeechCtor();
    recognition.lang = 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let full = '';
      for (let i = 0; i < event.results.length; i++) {
        full += `${event.results[i][0].transcript} `;
      }
      const clean = full.trim();
      transcriptRef.current = clean;
      setLiveTranscript(clean);
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed') {
        onNotify('Allow microphone permission to add products by voice.');
      } else if (event.error !== 'aborted') {
        onNotify('Voice capture stopped. Try speaking again.');
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      const spoken = transcriptRef.current.trim();
      if (spoken) {
        applyVoiceTranscript(spoken);
        onNotify('Voice text filled into form — review and save.');
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      onNotify('Could not start microphone.');
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    const cleanCode = sanitizeProductCode(form.productCode);
    if (!cleanName) {
      onNotify('Enter a product name.');
      return;
    }
    if (!cleanCode) {
      onNotify('Enter a product code.');
      return;
    }
    const duplicateInCategory = activeItems.find(
      (it) =>
        it.id !== form.editingId &&
        it.gender === form.gender &&
        sanitizeProductCode(it.productCode).toUpperCase() ===
          cleanCode.toUpperCase()
    );
    if (duplicateInCategory) {
      const catLabel = form.gender === 'women' ? 'Women' : 'Men';
      onNotify(
        `Product code ${cleanCode} already exists in ${catLabel} (${duplicateInCategory.name}).`
      );
      return;
    }
    if (!selectedType) {
      onNotify('Select a product type.');
      return;
    }

    const cleanedQty: Partial<Record<GarmentSize, number>> = {};
    for (const s of formSizes) {
      const n = Math.max(0, Math.floor(Number(form.quantities[s]) || 0));
      if (n > 0) cleanedQty[s] = n;
    }

    const cleanedSizeSum = getSizeSum(cleanedQty);
    const parsedTotalPieces = Math.max(
      0,
      Math.floor(Number(form.totalPieces) || 0)
    );
    if (parsedTotalPieces <= 0) {
      onNotify('Enter total pieces (must be at least 1).');
      return;
    }
    if (cleanedSizeSum > 0 && parsedTotalPieces < cleanedSizeSum) {
      onNotify(
        `Total pieces cannot be less than the size sum (${cleanedSizeSum}).`
      );
      return;
    }

    const record: InventoryItem = {
      id:
        form.editingId ||
        `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyType: activeCompanyType,
      name: cleanName,
      productCode: cleanCode,
      gender: form.gender,
      productTypeId: selectedType.id,
      productTypeLabel: selectedType.label,
      typeCode: selectedType.code,
      colour: form.colour.trim(),
      costing: form.costing.trim(),
      stitchCost: form.stitchCost.trim(),
      clothMeter: form.clothMeter.trim(),
      clothPrice: form.clothPrice.trim(),
      mfgYear: form.mfgYear.trim(),
      imageData: form.imageData || undefined,
      description: form.description.trim() || undefined,
      mrp: form.mrp.trim(),
      totalPieces: parsedTotalPieces,
      quantities: cleanedQty,
      updatedAt: Date.now(),
    };

    if (form.editingId) {
      onChange(items.map((it) => (it.id === form.editingId ? record : it)));
      onNotify(`Updated ${cleanName}`);
    } else {
      onChange([record, ...items]);
      onNotify(`Added ${cleanName} to inventory`);
    }

    if (isListening) stopVoice();
    if (isDescListening) stopDescVoice();
    clearScanState();
    setShowForm(false);
    setLiveTranscript('');
    setForm(getInitialForm(settings));
  };

  const handleQuickAdjust = (id: string, size: GarmentSize, delta: number) => {
    onChange(
      items.map((it) => {
        if (it.id !== id) return it;
        const curr = Number(it.quantities[size]) || 0;
        const nextVal = Math.max(0, curr + delta);
        const appliedDelta = nextVal - curr;
        const nextQty = { ...it.quantities };
        if (nextVal === 0) {
          delete nextQty[size];
        } else {
          nextQty[size] = nextVal;
        }
        const prevTotal = getTotalQty(it);
        const nextSizeSum = getSizeSum(nextQty);
        const nextTotal = Math.max(nextSizeSum, prevTotal + appliedDelta);
        return {
          ...it,
          quantities: nextQty,
          totalPieces: nextTotal,
          updatedAt: Date.now(),
        };
      })
    );
  };

  const handleDelete = (item: InventoryItem) => {
    onChange(items.filter((it) => it.id !== item.id));
    onNotify(`Removed ${item.name}`);
  };

  const openTagPickerForItem = (item: InventoryItem) => {
    setTagSource({
      title: item.name,
      productCode: item.productCode,
      gender: item.gender,
      productTypeId: item.productTypeId,
      productTypeLabel: item.productTypeLabel,
      typeCode: item.typeCode,
      colour: item.colour || '',
      mfgYear: item.mfgYear || '',
      mrp: item.mrp || '0',
      quantities: item.quantities,
    });
  };

  const openTagPickerForCodeGroup = (group: CodeGroupSummary) => {
    setTagSource({
      title:
        group.names.length === 1
          ? group.names[0]
          : `Code ${group.code} (${group.entriesCount} entries)`,
      productCode: group.code,
      gender: group.gender,
      productTypeId: group.productTypeId,
      productTypeLabel: group.productTypeLabel,
      typeCode: group.typeCode,
      colour: group.colours.length === 1 ? group.colours[0] : '',
      mfgYear: group.mfgYears.length === 1 ? group.mfgYears[0] : '',
      mrp: group.mrp || '0',
      quantities: group.quantities,
    });
  };

  const handleExportCsv = () => {
    if (activeItems.length === 0) return;
    const knownSizes = getAllKnownSizes(settings);
    const seenSizes = new Set(knownSizes.map((s) => s.toLowerCase()));
    const extraSizes: string[] = [];
    for (const it of activeItems) {
      for (const [k, v] of Object.entries(it.quantities)) {
        if ((Number(v) || 0) > 0 && !seenSizes.has(k.toLowerCase())) {
          seenSizes.add(k.toLowerCase());
          extraSizes.push(k);
        }
      }
    }
    const allSizes = [...knownSizes, ...extraSizes];
    const header = [
      'Product Name',
      'Product Code',
      'Barcode',
      'Category',
      'Product Type',
      'Colour',
      'Mfg Year',
      'Costing',
      'Stitch Cost',
      'Total Unit Cost',
      'Total Cloth Meter',
      'Total Cloth Price',
      'MRP',
      'Total Qty',
      'Stock Value (Cost)',
      ...allSizes,
    ];

    const escape = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const rows = activeItems.map((it) => {
      const total = getTotalQty(it);
      const barcode = buildBarcodeValue(
        settings.barcodePrefix,
        it.productCode,
        it.typeCode
      );
      const unitTotal = getUnitTotalCost(it);
      const value = total * unitTotal;
      return [
        it.name,
        it.productCode,
        barcode,
        it.gender === 'women' ? 'Women' : 'Men',
        it.productTypeLabel,
        it.colour || '',
        it.mfgYear || '',
        it.costing || '0',
        it.stitchCost || '0',
        unitTotal.toFixed(2),
        it.clothMeter || '',
        it.clothPrice || '',
        it.mrp || '0',
        total,
        value.toFixed(2),
        ...allSizes.map((s) => it.quantities[s] || 0),
      ]
        .map(escape)
        .join(',');
    });

    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `La-Trendzo-Inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify('Exported inventory CSV');
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <section className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="grid grid-cols-3 gap-x-6 sm:gap-x-10 gap-y-2">
            <div>
              <div className="text-xs text-zinc-500">Men Inventory</div>
              <div className="text-xl font-bold text-zinc-900 font-mono tabular-nums mt-0.5">
                {summary.menPieces.toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Women Inventory</div>
              <div className="text-xl font-bold text-zinc-900 font-mono tabular-nums mt-0.5">
                {summary.womenPieces.toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500">Total Pieces</div>
              <div className="text-xl font-bold text-zinc-900 font-mono tabular-nums mt-0.5">
                {summary.totalPieces.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={slipUploadInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleScanSlipFile(file);
            }}
          />

          <button
            type="button"
            disabled={isScanningSlip}
            onClick={() => slipUploadInputRef.current?.click()}
            className="min-h-[42px] px-3.5 rounded-lg border border-zinc-900 bg-white text-zinc-900 text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:bg-zinc-100 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            {isScanningSlip ? (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
            ) : (
              <ScanText className="w-4 h-4 shrink-0" />
            )}
            Scan Slip
          </button>

          <button
            type="button"
            onClick={startVoice}
            className={`min-h-[42px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              isListening
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-4 h-4 shrink-0" />
                Stop Voice
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 shrink-0" />
                Voice Add
              </>
            )}
          </button>

          {activeItems.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[42px] px-3.5 rounded-lg border border-zinc-200 bg-white text-zinc-800 text-xs sm:text-sm font-medium flex items-center gap-1.5 hover:bg-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              Export CSV
            </button>
          )}

          <button
            type="button"
            onClick={openNewForm}
            className="min-h-[42px] px-4 rounded-lg bg-[#111111] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            Add Product
          </button>
          </div>
        </div>
      </section>

      {/* Add / Edit Product Form */}
      {showForm && (
        <form
          onSubmit={handleSaveForm}
          className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-100">
            <h2
              className="text-lg font-bold text-zinc-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {form.editingId ? 'Edit Inventory Product' : 'Add Inventory Product'}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={startVoice}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isListening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Stop &amp; Fill
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Speak Product
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isListening) stopVoice();
                  if (isDescListening) stopDescVoice();
                  setShowForm(false);
                }}
                aria-label="Close form"
                className="w-9 h-9 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Scan Slip Image to Auto-Fill */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <ScanText className="w-3.5 h-3.5 shrink-0" />
                  Auto-Fill from Slip Image
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Reads product name (splits multi-colour / &ldquo;and&rdquo;
                  names), meter × price, Selai amount × piece (Stitch &amp;
                  Total Pieces), Tag (MRP), after-GST Cost, and picks the next
                  unadded Colour &amp; Code.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isScanningSlip}
                  onClick={() => slipUploadInputRef.current?.click()}
                  className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-900 hover:bg-zinc-100 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  Upload Image
                </button>
                <button
                  type="button"
                  disabled={isScanningSlip}
                  onClick={() => setShowCameraModal(true)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:bg-zinc-800 flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  Capture Photo
                </button>
              </div>
            </div>

            {isScanningSlip && (
              <div className="flex items-center gap-2.5 text-xs font-medium text-zinc-800 pt-1">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                Reading slip text and filling fields...
              </div>
            )}

            {!isScanningSlip && (scanSummary || scanError) && (
              <div className="flex items-start gap-3 pt-1 border-t border-zinc-200/80">
                {scanPreview && (
                  <img
                    src={scanPreview}
                    alt="Scanned slip preview"
                    className="w-12 h-12 rounded-md border border-zinc-200 object-cover shrink-0 bg-white"
                  />
                )}
                <div className="min-w-0 flex-1">
                  {scanSummary && (
                    <p className="text-xs font-medium text-zinc-800">
                      {scanSummary}
                    </p>
                  )}
                  {scanError && (
                    <p className="text-xs font-medium text-red-700">
                      {scanError}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={clearScanState}
                  aria-label="Dismiss scan status"
                  className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/70 shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Voice Live Transcript Box */}
          {(isListening || liveTranscript) && (
            <div
              className={`p-3.5 rounded-lg border text-xs space-y-1.5 ${
                isListening
                  ? 'bg-red-50/70 border-red-200 text-zinc-900'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>
                  {isListening
                    ? 'Listening... speak product details, then tap Stop & Fill'
                    : 'Last voice input:'}
                </span>
                {!isListening && liveTranscript && (
                  <button
                    type="button"
                    onClick={() => applyVoiceTranscript(liveTranscript)}
                    className="text-zinc-900 underline cursor-pointer"
                  >
                    Re-apply
                  </button>
                )}
              </div>
              <p className="text-sm font-medium text-zinc-800">
                {liveTranscript ||
                  'Example: "Cotton Kurti code 123 navy blue cost 320 MRP 999 small 5 medium 10 large 8"'}
              </p>
            </div>
          )}

          {/* Optional Product Image Upload */}
          <div className="flex items-center gap-4 pb-1">
            <div className="w-18 h-18 rounded-lg border border-zinc-200 bg-[#F4F4F5] overflow-hidden shrink-0 flex items-center justify-center">
              <img
                src={form.imageData || getDefaultGarmentImg(form.gender)}
                alt={form.name || 'Product preview'}
                className={`w-full h-full object-cover ${
                  form.imageData ? 'opacity-100' : 'opacity-35'
                }`}
              />
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-semibold text-zinc-700">
                Product Image{' '}
                <span className="font-normal text-zinc-400">(optional)</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[38px] px-3 rounded-lg border border-zinc-300 bg-white text-xs font-semibold text-zinc-800 hover:bg-zinc-50 flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 shrink-0" />
                  {form.imageData ? 'Change Photo' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const dataUrl = await compressProductImage(file);
                        setForm((prev) => ({ ...prev, imageData: dataUrl }));
                      } catch {
                        onNotify('Could not load that image. Try another photo.');
                      }
                    }}
                  />
                </label>
                {form.imageData && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, imageData: '' }))}
                    className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <label
                htmlFor="inv-name"
                className="block text-xs font-semibold text-zinc-700"
              >
                Product Name
              </label>
              <input
                id="inv-name"
                type="text"
                required
                placeholder="e.g. Cotton Printed Kurti"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-code"
                className="block text-xs font-semibold text-zinc-700"
              >
                Product Code
              </label>
              <input
                id="inv-code"
                type="text"
                required
                autoCapitalize="characters"
                placeholder="e.g. 123"
                value={form.productCode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    productCode: sanitizeProductCode(e.target.value),
                  })
                }
                className={`w-full min-h-[44px] px-3.5 rounded-lg border font-mono text-sm font-semibold text-zinc-900 focus:outline-none focus:ring-2 ${
                  duplicateCodeMatch
                    ? 'border-red-500 focus:ring-red-500'
                    : 'border-zinc-300 focus:ring-[#111111]'
                }`}
              />
              {duplicateCodeMatch && (
                <p className="text-[11px] font-medium text-red-700">
                  Already exists in {form.gender === 'women' ? 'Women' : 'Men'}:{' '}
                  {duplicateCodeMatch.name}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-colour"
                className="block text-xs font-semibold text-zinc-700"
              >
                Colour{' '}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="inv-colour"
                type="text"
                list="inv-colour-suggestions"
                placeholder="e.g. Navy Blue"
                value={form.colour}
                onChange={(e) => setForm({ ...form, colour: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
              />
              <datalist id="inv-colour-suggestions">
                {COMMON_COLOURS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-gender"
                className="block text-xs font-semibold text-zinc-700"
              >
                Category
              </label>
              <select
                id="inv-gender"
                value={form.gender}
                onChange={(e) => {
                  const g = e.target.value as Gender;
                  const nextType = getProductTypesForCompany(settings, g)[0];
                  setForm({
                    ...form,
                    gender: g,
                    productTypeId: nextType?.id || '',
                  });
                }}
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 bg-white text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
              >
                <option value="women">Women (W)</option>
                <option value="men">Men (M)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-type"
                className="block text-xs font-semibold text-zinc-700"
              >
                Product Type
              </label>
              <select
                id="inv-type"
                value={selectedType?.id || ''}
                onChange={(e) =>
                  setForm({ ...form, productTypeId: e.target.value })
                }
                className="w-full min-h-[44px] px-3 rounded-lg border border-zinc-300 bg-white text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
              >
                {formTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:col-span-2 lg:col-span-1">
              <div className="space-y-1.5">
                <label
                  htmlFor="inv-costing"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Cost ({settings.currencySymbol})
                </label>
                <input
                  id="inv-costing"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="320"
                  value={form.costing}
                  onChange={(e) =>
                    setForm({ ...form, costing: e.target.value })
                  }
                  className="w-full min-h-[44px] px-2.5 rounded-lg border border-zinc-300 font-mono text-sm font-semibold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inv-stitch"
                  className="block text-xs font-semibold text-zinc-700 whitespace-nowrap"
                >
                  Stitch ({settings.currencySymbol})
                </label>
                <input
                  id="inv-stitch"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="80"
                  value={form.stitchCost}
                  onChange={(e) =>
                    setForm({ ...form, stitchCost: e.target.value })
                  }
                  className="w-full min-h-[44px] px-2.5 rounded-lg border border-zinc-300 font-mono text-sm font-semibold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="inv-mrp"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  MRP ({settings.currencySymbol})
                </label>
                <input
                  id="inv-mrp"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  placeholder="999"
                  value={form.mrp}
                  onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                  className="w-full min-h-[44px] px-2.5 rounded-lg border border-zinc-300 font-mono text-sm font-semibold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-cloth-meter"
                className="block text-xs font-semibold text-zinc-700"
              >
                Total Cloth Meter{' '}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="inv-cloth-meter"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="e.g. 25"
                value={form.clothMeter}
                onChange={(e) =>
                  setForm({ ...form, clothMeter: e.target.value })
                }
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 font-mono text-sm font-semibold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-cloth-price"
                className="block text-xs font-semibold text-zinc-700"
              >
                Total Cloth Price ({settings.currencySymbol}){' '}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="inv-cloth-price"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="e.g. 4500"
                value={form.clothPrice}
                onChange={(e) =>
                  setForm({ ...form, clothPrice: e.target.value })
                }
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 font-mono text-sm font-semibold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inv-mfg-year"
                className="block text-xs font-semibold text-zinc-700"
              >
                Mfg Year{' '}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="inv-mfg-year"
                type="text"
                inputMode="text"
                placeholder="e.g. 2026"
                value={form.mfgYear}
                onChange={(e) => setForm({ ...form, mfgYear: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 font-mono text-sm text-zinc-900 placeholder:text-zinc-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#111111]"
              />
            </div>
          </div>

          {/* Total Pieces (required) & Size-Wise Quantity Grid */}
          <div className="space-y-3 pt-2 border-t border-zinc-100">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1.5 w-full sm:w-52">
                <label
                  htmlFor="inv-total-pieces"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Total Pieces <span className="text-red-600">*</span>
                </label>
                <input
                  id="inv-total-pieces"
                  type="number"
                  inputMode="numeric"
                  required
                  min="1"
                  step="1"
                  placeholder="e.g. 20"
                  value={form.totalPieces}
                  onChange={(e) =>
                    setForm({ ...form, totalPieces: e.target.value })
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-zinc-300 font-mono text-sm font-bold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                />
              </div>

              <span className="text-xs font-mono text-zinc-600 tabular-nums pb-2">
                Total: <strong>{formTotalQty}</strong> pcs
                {formSizeSum > 0 && formSizeSum !== formTotalQty && (
                  <>
                    {' '}
                    (Sizes: <strong>{formSizeSum}</strong>)
                  </>
                )}{' '}
                · Unit Cost:{' '}
                <strong>
                  {formatMrpDisplay(
                    String(Math.round(parseMoney(form.costing) + parseMoney(form.stitchCost))),
                    settings.currencySymbol
                  )}
                </strong>{' '}
                · Value:{' '}
                <strong>
                  {formatMrpDisplay(
                    String(
                      Math.round(
                        formTotalQty *
                          (parseMoney(form.costing) + parseMoney(form.stitchCost))
                      )
                    ),
                    settings.currencySymbol
                  )}
                </strong>
              </span>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-zinc-700">
                {formIsJeans
                  ? 'Size-Wise Quantity (Jeans Waist Inches)'
                  : 'Size-Wise Quantity'}{' '}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>

              <div
                className={`grid gap-2.5 ${
                  formIsJeans
                    ? 'grid-cols-4 sm:grid-cols-8'
                    : 'grid-cols-5 sm:grid-cols-10'
                }`}
              >
                {formSizes.map((size) => (
                  <div key={size} className="space-y-1">
                    <label
                      htmlFor={`inv-qty-${size}`}
                      className="block text-center text-[11px] font-mono font-bold text-zinc-700"
                    >
                      {size === 'FREE' ? 'Free' : size}
                    </label>
                    <input
                      id={`inv-qty-${size}`}
                      type="number"
                      inputMode="numeric"
                      min="0"
                      placeholder="0"
                      value={form.quantities[size] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextQuantities = {
                          ...form.quantities,
                          [size]:
                            val === ''
                              ? undefined
                              : Math.max(0, parseInt(val, 10) || 0),
                        };
                        const nextSum = getSizeSum(nextQuantities);
                        setForm({
                          ...form,
                          quantities: nextQuantities,
                          totalPieces:
                            nextSum > 0 ? String(nextSum) : form.totalPieces,
                        });
                      }}
                      className="w-full min-h-[42px] px-1.5 text-center rounded-lg border border-zinc-300 font-mono text-sm font-semibold tabular-nums text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Optional Product Description with separate Voice-to-Text */}
          <div className="space-y-2 pt-2 border-t border-zinc-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="inv-description"
                className="text-xs font-semibold text-zinc-700"
              >
                Product Description{' '}
                <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <button
                type="button"
                onClick={startDescVoice}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isDescListening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                {isDescListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5 shrink-0" />
                    Stop Voice
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 shrink-0" />
                    Voice to Text
                  </>
                )}
              </button>
            </div>
            <textarea
              id="inv-description"
              rows={3}
              placeholder="Write or speak product notes (fabric, design, supplier, care, etc.)..."
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-zinc-300 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#111111] resize-y"
            />
            {isDescListening && (
              <p className="text-xs text-red-700">
                {descInterim
                  ? `Listening: ${descInterim}`
                  : 'Listening... speak your description, then tap Stop Voice.'}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                if (isListening) stopVoice();
                if (isDescListening) stopDescVoice();
                setShowForm(false);
              }}
              className="min-h-[42px] px-4 rounded-lg border border-zinc-200 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {form.editingId ? 'Save Changes' : 'Save Product'}
            </button>
          </div>
        </form>
      )}

      {/* View Mode Switcher, Search by Product Code, Category & Product Type */}
      {activeItems.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1 p-1 bg-zinc-200/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setListView('products')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    listView === 'products'
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Products ({filteredItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListView('codes')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    listView === 'codes'
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Code-Wise Total ({codeGroups.length})
                </button>
              </div>

              <div className="flex items-center gap-1 p-1 bg-zinc-200/80 rounded-lg">
                {(['all', 'women', 'men'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setGenderFilter(f);
                      setTypeFilter('all');
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      genderFilter === f
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {f === 'all' ? 'All Categories' : f}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <select
                value={typeFilter}
                aria-label="Filter by product type"
                onChange={(e) => setTypeFilter(e.target.value)}
                className="min-h-[42px] px-3 rounded-lg border border-zinc-200 bg-white text-xs sm:text-sm font-medium text-zinc-800 focus:outline-none focus:ring-2 focus:ring-[#111111]"
              >
                <option value="all">All Product Types</option>
                {filterTypeOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} ({t.code})
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="Product code, name, type..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-zinc-200 bg-white text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                />
              </div>

              {(search || genderFilter !== 'all' || typeFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setGenderFilter('all');
                    setTypeFilter('all');
                  }}
                  className="min-h-[42px] px-3 rounded-lg text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/70 whitespace-nowrap cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inventory List / Code-Wise Summary / Empty State */}
      {activeItems.length === 0 && !showForm ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 sm:p-14 text-center max-w-2xl mx-auto">
          <h2
            className="text-xl font-bold text-zinc-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            No {activeCompanyLabel.toLowerCase()} inventory products yet
          </h2>
          <p className="text-sm text-zinc-600 mt-2 max-w-md mx-auto">
            Showing inventory for <strong>{activeCompanyLabel}</strong>. Add
            products manually, by voice, or by scanning a slip—switch Company
            Type in Settings anytime to view the other inventory.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={startVoice}
              className="min-h-[44px] px-4 rounded-lg border border-zinc-900 bg-white text-zinc-900 text-sm font-semibold flex items-center gap-1.5 hover:bg-zinc-100 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Add by Voice
            </button>
            <button
              type="button"
              onClick={openNewForm}
              className="min-h-[44px] px-5 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Add First Product
            </button>
          </div>
        </div>
      ) : activeItems.length > 0 && listView === 'codes' ? (
        /* CODE-WISE TOTAL QUANTITY VIEW */
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden divide-y divide-zinc-100">
          {codeGroups.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No product codes match your search.
            </div>
          ) : (
            codeGroups.map((group) => {
              const barcode = buildBarcodeValue(
                settings.barcodePrefix,
                group.code,
                group.typeCode
              );
              const sizeList = getOrderedSizesForEntry(
                group.productTypeId,
                group.productTypeLabel,
                group.quantities
              );
              const activeSizes = sizeList.filter(
                (s) => (Number(group.quantities[s]) || 0) > 0
              );

              return (
                <div
                  key={group.code}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-lg border border-zinc-200 bg-[#F4F4F5] overflow-hidden shrink-0">
                      <img
                        src={group.imageData || getDefaultGarmentImg(group.gender)}
                        alt={group.names[0] || `Code ${group.code}`}
                        className={`w-full h-full object-cover ${
                          group.imageData ? 'opacity-100' : 'opacity-35'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono text-base font-extrabold text-zinc-900">
                        Code {group.code}
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-xs font-semibold text-zinc-600">
                        {barcode}
                      </span>
                      <span className="text-zinc-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-zinc-500">
                        {group.entriesCount}{' '}
                        {group.entriesCount === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-600 mt-1">
                      {group.names.join(', ')}
                      {group.colours.length > 0 && (
                        <>
                          {' '}
                          · <span className="text-zinc-500">{group.colours.join(', ')}</span>
                        </>
                      )}
                    </div>

                    <div className="text-xs font-mono text-zinc-600 mt-1.5 tabular-nums">
                      {activeSizes.length > 0 ? (
                        activeSizes.map((s, idx) => (
                          <span key={s}>
                            {idx > 0 && (
                              <span className="text-zinc-300 mx-1.5">·</span>
                            )}
                            <span className="text-zinc-500">
                              {s === 'FREE' ? 'Free' : s}:
                            </span>{' '}
                            <strong className="text-zinc-900">
                              {group.quantities[s]}
                            </strong>
                          </span>
                        ))
                      ) : (
                        <span className="text-zinc-400">No stock added</span>
                      )}
                    </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="text-left lg:text-right pr-3 border-r border-zinc-200 tabular-nums">
                      <div className="font-mono text-base font-extrabold text-zinc-900">
                        {group.totalQty} pcs total
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        Cost:{' '}
                        {formatMrpDisplay(
                          String(Math.round(group.totalCost)),
                          settings.currencySymbol
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openTagPickerForCodeGroup(group)}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#111111] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ListPlus className="w-3.5 h-3.5 shrink-0" />
                      Make Tags
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : activeItems.length > 0 ? (
        /* INDIVIDUAL PRODUCTS LIST VIEW */
        <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden divide-y divide-zinc-100">
          {filteredItems.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No products match your search.
            </div>
          ) : (
            filteredItems.map((item) => {
              const totalQty = getTotalQty(item);
              const unitTotalCost = getUnitTotalCost(item);
              const stockValue = totalQty * unitTotalCost;
              const barcode = buildBarcodeValue(
                settings.barcodePrefix,
                item.productCode,
                item.typeCode
              );
              const sizeList = getOrderedSizesForEntry(
                item.productTypeId,
                item.productTypeLabel,
                item.quantities
              );
              const activeSizes = sizeList.filter(
                (s) => (Number(item.quantities[s]) || 0) > 0
              );
              const isExpanded = expandedId === item.id;

              return (
                <div key={item.id} className="p-4 sm:px-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg border border-zinc-200 bg-[#F4F4F5] overflow-hidden shrink-0">
                        <img
                          src={item.imageData || getDefaultGarmentImg(item.gender)}
                          alt={item.name}
                          className={`w-full h-full object-cover ${
                            item.imageData ? 'opacity-100' : 'opacity-35'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-zinc-900 text-[15px]">
                          {item.name}
                        </span>
                        <span className="text-zinc-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs font-semibold text-zinc-700">
                          {barcode}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span>
                          {item.gender === 'women' ? 'Women' : 'Men'} ·{' '}
                          {item.productTypeLabel}
                        </span>
                        {item.colour && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.colour}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>
                          Cost:{' '}
                          <strong className="text-zinc-800 font-mono">
                            {formatMrpDisplay(
                              item.costing || '0',
                              settings.currencySymbol
                            )}
                          </strong>
                        </span>
                        {parseMoney(item.stitchCost) > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Stitch:{' '}
                              <strong className="text-zinc-800 font-mono">
                                {formatMrpDisplay(
                                  item.stitchCost || '0',
                                  settings.currencySymbol
                                )}
                              </strong>
                            </span>
                          </>
                        )}
                        {item.mrp && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              MRP:{' '}
                              <strong className="text-zinc-800 font-mono">
                                {formatMrpDisplay(
                                  item.mrp,
                                  settings.currencySymbol
                                )}
                              </strong>
                            </span>
                          </>
                        )}
                        {(parseMoney(item.clothMeter) > 0 ||
                          parseMoney(item.clothPrice) > 0) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Cloth:{' '}
                              <strong className="text-zinc-800 font-mono">
                                {parseMoney(item.clothMeter) > 0
                                  ? `${item.clothMeter} m`
                                  : ''}
                                {parseMoney(item.clothMeter) > 0 &&
                                parseMoney(item.clothPrice) > 0
                                  ? ' · '
                                  : ''}
                                {parseMoney(item.clothPrice) > 0
                                  ? formatMrpDisplay(
                                      item.clothPrice || '0',
                                      settings.currencySymbol
                                    )
                                  : ''}
                              </strong>
                            </span>
                          </>
                        )}
                        {item.mfgYear?.trim() && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              MFG Year:{' '}
                              <strong className="text-zinc-800 font-mono">
                                {item.mfgYear.trim()}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>

                      <div className="text-xs font-mono text-zinc-600 mt-1.5 tabular-nums">
                        {activeSizes.length > 0 ? (
                          activeSizes.map((s, idx) => (
                            <span key={s}>
                              {idx > 0 && (
                                <span className="text-zinc-300 mx-1.5">·</span>
                              )}
                              <span className="text-zinc-500">
                                {s === 'FREE' ? 'Free' : s}:
                              </span>{' '}
                              <strong className="text-zinc-900">
                                {item.quantities[s]}
                              </strong>
                            </span>
                          ))
                        ) : (
                          <span className="text-zinc-400">No stock added</span>
                        )}
                      </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="text-left lg:text-right pr-2 border-r border-zinc-200 tabular-nums">
                        <div className="font-mono text-sm font-bold text-zinc-900">
                          {totalQty} pcs
                        </div>
                        <div className="font-mono text-[11px] text-zinc-500">
                          {formatMrpDisplay(
                            String(Math.round(stockValue)),
                            settings.currencySymbol
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openTagPickerForItem(item)}
                          title="Choose sizes to print barcode tags"
                          className="min-h-[38px] px-3 rounded-lg bg-[#111111] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <ListPlus className="w-3.5 h-3.5 shrink-0" />
                          Make Tags
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : item.id)
                          }
                          title="Adjust size quantities"
                          className="min-h-[38px] px-2.5 rounded-lg border border-zinc-200 bg-white text-zinc-700 text-xs font-medium flex items-center gap-1 hover:bg-zinc-50 cursor-pointer"
                        >
                          Stock
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          aria-label={`Edit ${item.name}`}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          aria-label={`Delete ${item.name}`}
                          className="w-9 h-9 flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-zinc-100">
                      <div
                        className={`grid gap-2 ${
                          sizeList.length === 8
                            ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8'
                            : 'grid-cols-2 sm:grid-cols-5 lg:grid-cols-10'
                        }`}
                      >
                        {sizeList.map((s) => {
                          const qty = Number(item.quantities[s]) || 0;
                          return (
                            <div
                              key={s}
                              className="p-2 rounded-lg bg-zinc-50 flex flex-col items-center gap-1.5"
                            >
                              <span className="text-[11px] font-mono font-bold text-zinc-700">
                                {s === 'FREE' ? 'Free' : s}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Decrease ${item.name} size ${s}`}
                                  onClick={() =>
                                    handleQuickAdjust(item.id, s, -1)
                                  }
                                  className="w-7 h-7 flex items-center justify-center rounded bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-7 text-center font-mono text-xs font-bold tabular-nums text-zinc-900">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Increase ${item.name} size ${s}`}
                                  onClick={() =>
                                    handleQuickAdjust(item.id, s, 1)
                                  }
                                  className="w-7 h-7 flex items-center justify-center rounded bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : null}

      {/* Selective Size Picker Modal for Make Tags */}
      <MakeTagsModal
        source={tagSource}
        settings={settings}
        onChangePdfSize={onChangePdfSize}
        onClose={() => setTagSource(null)}
        onSendToBatch={onSendToBatch}
        onNotify={onNotify}
      />

      {/* Live Camera Capture Modal for Slip Scanning */}
      {showCameraModal && (
        <CameraCaptureModal
          onCapture={(file) => void handleScanSlipFile(file)}
          onClose={() => setShowCameraModal(false)}
        />
      )}
    </div>
  );
}
