import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function cleanNumberString(value: unknown): string {
  if (value === null || value === undefined) return '';
  const raw = String(value).replace(/,/g, '').trim();
  const match = raw.match(/\d+(?:\.\d+)?/);
  return match ? match[0] : '';
}

function cleanTextString(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

const SLIP_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    name: {
      type: 'string',
      description:
        'Product name written at the top of the slip/image. Empty string if not found.',
    },
    clothMeter: {
      type: 'string',
      description:
        'The meter quantity number from the "meter * price" line (left side before *, x, or ×). Numeric digits/decimal only, no unit. Empty string if not found.',
    },
    clothPrice: {
      type: 'string',
      description:
        'The price number from the "meter * price" line (right side after *, x, or ×). Numeric digits/decimal only, no currency symbol. Empty string if not found.',
    },
    productCode: {
      type: 'string',
      description:
        'Product code value labeled "Code" or similar. Letters/digits/hyphens only without the word Code. Empty string if not found.',
    },
    colour: {
      type: 'string',
      description:
        'Color/colour name if written anywhere in the image. Empty string if not found.',
    },
    stitchCost: {
      type: 'string',
      description:
        'Stitching cost labeled "Selai", "Silai", "Selaai", "Stitch", or "Stitching". Numeric digits/decimal only. Empty string if not found.',
    },
    mrp: {
      type: 'string',
      description:
        'MRP / tag price labeled "Tag", "TAG", or "MRP". Numeric digits/decimal only. Empty string if not found.',
    },
    costing: {
      type: 'string',
      description:
        'Final cost amount after GST (e.g. labeled "After GST", "GST", "With GST", "Total after GST", or the final total amount directly after adding GST). Numeric digits/decimal only. Empty string if not found.',
    },
    mfgYear: {
      type: 'string',
      description:
        'Manufacturing year if explicitly written (e.g. 2026). Empty string if not found.',
    },
    totalPieces: {
      type: 'string',
      description:
        'Total piece / quantity count. IMPORTANT: if "Selai / Selaai / Stitch" is written as "amount * piece" (e.g. "Selai 80 * 12" or "Selaai 120 x 10"), take the right-side piece number ("12" / "10") as totalPieces. Otherwise look for "Pcs", "Piece", "Qty", "Quantity", "Total Qty", or "Total Pcs". Digits only. Empty string if not found.',
    },
    variants: {
      type: 'array',
      description:
        'Ordered list of every product colour + code entry found on the slip (e.g. from "Code: Firozi 136, Red 137", stacked lines, or a product name containing "and" / multiple colours). Keep the exact order shown on the slip.',
      items: {
        type: 'object',
        properties: {
          colour: {
            type: 'string',
            description:
              'Single colour/color name for this variant (e.g. "Firozi", "Red", "Black"). Empty string if none.',
          },
          productCode: {
            type: 'string',
            description:
              'Single product code for this variant (e.g. "136", "137"). Letters/digits/hyphens only without the word Code. Empty string if none.',
          },
          name: {
            type: 'string',
            description:
              'Product name for this specific variant. If the top heading mentions multiple products or colours joined by "and" / "," / "&" (e.g. "Cotton Kurti Firozi and Red" or "Kurti and Palazzo"), put the clean single product name for this variant without mashing the other colour/product into it (e.g. "Cotton Kurti" or "Kurti" / "Palazzo").',
          },
        },
        required: ['colour', 'productCode', 'name'],
      },
    },
  },
  required: [
    'name',
    'clothMeter',
    'clothPrice',
    'productCode',
    'colour',
    'stitchCost',
    'mrp',
    'costing',
    'mfgYear',
    'totalPieces',
    'variants',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/inventory/scan-slip', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};

      if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 20) {
        res.status(400).json({ error: 'Please provide a valid image.' });
        return;
      }

      const cleanMime =
        typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : '';
      if (!ALLOWED_IMAGE_MIME.has(cleanMime)) {
        res.status(400).json({
          error:
            'Unsupported image format. Upload a JPEG, PNG, WebP, or HEIC image.',
        });
        return;
      }

      const strippedBase64 = imageBase64.replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ''
      );

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an accurate OCR and data extraction assistant for handwritten and printed garment costing slips in India. ' +
          'Read the slip carefully and map fields strictly according to these rules:\n' +
          '- Top line/heading is the product name (name). If the heading contains "and", "&", ",", or multiple colours (e.g. "Cotton Kurti Firozi and Red" or "Printed Kurti and Palazzo"), ' +
          'recognize that it represents MULTIPLE products and map each one into the "variants" array paired with its matching colour and code in order. ' +
          'For each variant\'s "name", keep only that variant\'s clean product name (strip the trailing list of all colours if they are already in "colour").\n' +
          '- The "meter * price" (or meter x price / meter × price) line must be split into TWO separate numbers: ' +
          'the first number (before *) goes to clothMeter, and the second number (after *) goes to clothPrice.\n' +
          '- "Selai" / "Selaai" / "Silai" / "Stitch" line: ' +
          'If written as "amount * piece" (e.g. "Selai 80 * 12", "Selaai 100 x 15", "Stitch 90 × 8 = 720"), ' +
          'put the LEFT number (per-piece amount, e.g. "80") into stitchCost, AND put the RIGHT number (piece count, e.g. "12") into totalPieces. ' +
          'If only a single Selai number is written, put it into stitchCost and look for "Pcs" / "Piece" / "Qty" / "Quantity" elsewhere for totalPieces.\n' +
          '- Code and Colour variants: Extract EVERY colour+code pair in the exact order shown on the slip into "variants" ' +
          '(e.g. if the slip shows "Firozi 136, Red 137" or stacked lines "Firozi 136" then "Red 137", return ' +
          'variants=[{colour:"Firozi", productCode:"136", name:"..."}, {colour:"Red", productCode:"137", name:"..."}]). ' +
          'Also set top-level colour and productCode to the FIRST variant only.\n' +
          '- "Tag" / "MRP" is mrp.\n' +
          '- The amount after GST (e.g. "GST", "After GST", "+ GST =", or the total computed after applying GST percentage) is costing. ' +
          'If a GST percentage is written with a subtotal and no final number is printed, calculate the after-GST amount accurately.\n' +
          '- Strip currency symbols (₹, Rs, /-, m, mtr, pcs, qty) from all numeric fields. ' +
          'Return empty string "" for any field that is clearly not present in the image. Never guess or invent values.',
        input: [
          {
            type: 'image',
            mime_type: cleanMime,
            data: strippedBase64,
          },
          {
            type: 'text',
            text:
              'Read this garment slip image and extract name, clothMeter, clothPrice, productCode (first code), colour (first colour), stitchCost (left side of Selai/Selaai amount * piece), totalPieces (right side of Selai/Selaai amount * piece, or explicit Pcs/Qty), mrp, costing (after GST amount), mfgYear, and ALL ordered product variants [{colour, productCode, name}] as JSON.',
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SLIP_EXTRACTION_SCHEMA,
        },
      });

      const rawOutput = interaction.output_text?.trim() || '{}';
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(rawOutput);
      } catch {
        const jsonMatch = rawOutput.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          res.status(502).json({
            error:
              'Could not read structured text from this image. Please try a clearer photo.',
          });
          return;
        }
        parsed = JSON.parse(jsonMatch[0]);
      }

      const rawName = cleanTextString(parsed.name);

      const cleanSingleCode = (val: unknown) =>
        cleanTextString(val)
          .replace(/^code[:\s#-]*/i, '')
          .split(/[\n,;\/|]+/)[0]
          ?.trim() || '';

      const cleanSingleColour = (val: unknown) =>
        cleanTextString(val).split(/[\n,;\/|&]+/)[0]?.trim() || '';

      const rawVariants = Array.isArray(parsed.variants) ? parsed.variants : [];
      const seenVariantKeys = new Set<string>();
      const variants: Array<{
        colour: string;
        productCode: string;
        name: string;
      }> = [];

      for (const v of rawVariants) {
        if (!v || typeof v !== 'object') continue;
        const rec = v as Record<string, unknown>;
        const colour = cleanSingleColour(rec.colour);
        const productCode = cleanSingleCode(rec.productCode);
        const vName = cleanTextString(rec.name) || rawName;
        if (!colour && !productCode) continue;
        const key = `${productCode.toUpperCase()}|${colour.toLowerCase()}`;
        if (seenVariantKeys.has(key)) continue;
        seenVariantKeys.add(key);
        variants.push({ colour, productCode, name: vName });
      }

      const firstCode =
        variants[0]?.productCode || cleanSingleCode(parsed.productCode);
      const firstColour =
        variants[0]?.colour || cleanSingleColour(parsed.colour);

      if (variants.length === 0 && (firstCode || firstColour)) {
        variants.push({
          colour: firstColour,
          productCode: firstCode,
          name: rawName,
        });
      }

      const rawPieces = cleanNumberString(parsed.totalPieces);
      const cleanPieces = rawPieces
        ? String(Math.max(0, Math.floor(Number(rawPieces) || 0)) || '')
        : '';

      const result = {
        name: rawName,
        clothMeter: cleanNumberString(parsed.clothMeter),
        clothPrice: cleanNumberString(parsed.clothPrice),
        productCode: firstCode,
        colour: firstColour,
        stitchCost: cleanNumberString(parsed.stitchCost),
        mrp: cleanNumberString(parsed.mrp),
        costing: cleanNumberString(parsed.costing),
        mfgYear: cleanTextString(parsed.mfgYear),
        totalPieces: cleanPieces,
        variants,
      };

      res.json({ data: result });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to read text from image. Please try again.';
      console.error('Slip scan error:', err);

      if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(message)) {
        res.status(403).json({
          error:
            'Please check your Gemini API key in the Settings > Secrets panel.',
        });
        return;
      }
      if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
        res.status(429).json({
          error:
            'Request limit reached right now. Please wait a moment and try again.',
        });
        return;
      }
      res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
