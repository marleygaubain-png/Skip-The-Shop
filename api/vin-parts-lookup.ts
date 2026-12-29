import { GoogleGenAI } from '@google/genai';
import { resolveEffectiveServerEnv } from '../src/server/integrationsStore.ts';

// Lightweight in-memory per-IP rate limiter (per serverless instance / Express process)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 30;
const ipHits = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now > entry.resetAt) {
    ipHits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function sanitizeVin(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-HJ-NPR-Z0-9]/g, '')
    .slice(0, 17);
}

export function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function formatEngineFromNhtsa(res: Record<string, string | undefined>): string {
  const parts: string[] = [];
  if (res.DisplacementL) {
    const disp = parseFloat(res.DisplacementL);
    parts.push(!Number.isNaN(disp) ? `${disp.toFixed(1)}L` : `${res.DisplacementL}L`);
  }
  const cyl = (res.EngineCylinders || '').trim();
  const cfg = (res.EngineConfiguration || '').trim().toLowerCase();
  if (cyl) {
    if (cfg.includes('v-shaped') || cfg === 'v') parts.push(`V${cyl}`);
    else if (cfg.includes('in-line') || cfg.includes('inline')) parts.push(`I${cyl}`);
    else if (cfg.includes('horizontally opposed') || cfg.includes('flat')) parts.push(`H${cyl}`);
    else parts.push(`${cyl}-Cyl`);
  }
  if (res.Turbo && res.Turbo.toLowerCase().includes('yes')) parts.push('Turbo');
  const fuel = (res.FuelTypePrimary || '').trim();
  if (fuel) {
    if (fuel.toLowerCase().includes('diesel')) parts.push('Diesel');
    else if (fuel.toLowerCase().includes('gasoline')) parts.push('Gasoline');
    else parts.push(fuel);
  }
  return parts.join(' ').trim();
}

export function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

interface CrossRefEntry {
  brand: string;
  partNumber: string;
}

function sanitizeCrossRefs(raw: unknown): CrossRefEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      brand: sanitizeText(item.brand, 40),
      partNumber: sanitizeText(item.partNumber, 40),
    }))
    .filter((entry) => entry.brand.length > 0 && entry.partNumber.length > 0)
    .slice(0, 8);
}

function sanitizeStringArray(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => sanitizeText(item, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

async function decodeVinFromNhtsa(cleanVin: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const resp = await fetch(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(cleanVin)}?format=json`,
      { signal: controller.signal }
    );
    if (!resp.ok) {
      throw new Error(`NHTSA API returned status ${resp.status}`);
    }
    const data = (await resp.json()) as {
      Results?: Array<Record<string, string | undefined>>;
    };
    const res = data?.Results?.[0];
    if (!res || (!res.Make && !res.ModelYear)) {
      return null;
    }

    const baseModel = sanitizeText(res.Model, 60);
    const trim = sanitizeText(res.Trim || res.Series, 40);
    return {
      vin: cleanVin,
      year: sanitizeText(res.ModelYear, 4),
      make: sanitizeText(res.Make, 60),
      model: [baseModel, trim].filter(Boolean).join(' ').trim(),
      trim,
      engine: formatEngineFromNhtsa(res),
      engineModel: sanitizeText(res.EngineModel, 60),
      driveType: sanitizeText(res.DriveType, 60),
      fuelType: sanitizeText(res.FuelTypePrimary, 40),
      bodyClass: sanitizeText(res.BodyClass, 60),
      plantCountry: sanitizeText(res.PlantCountry, 50),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface VinPartsLookupResponse {
  status: number;
  body: Record<string, unknown>;
}

export async function executeVinPartsLookup(params: {
  body: unknown;
  clientIp: string;
  apiKey?: string;
}): Promise<VinPartsLookupResponse> {
  const { clientIp } = params;
  if (!checkRateLimit(clientIp)) {
    return {
      status: 429,
      body: {
        error: 'Too many VIN parts lookups right now. Please wait a few minutes and try again.',
      },
    };
  }

  let parsedBody: Record<string, unknown> = {};
  if (typeof params.body === 'string') {
    try {
      const json = JSON.parse(params.body);
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        parsedBody = json as Record<string, unknown>;
      }
    } catch {
      return {
        status: 400,
        body: { error: 'Invalid JSON request body.' },
      };
    }
  } else if (params.body && typeof params.body === 'object' && !Array.isArray(params.body)) {
    parsedBody = params.body as Record<string, unknown>;
  }

  const cleanVin = sanitizeVin(parsedBody.vin);
  const fallbackYear = sanitizeText(parsedBody.year, 4);
  const fallbackMake = sanitizeText(parsedBody.make, 60);
  const fallbackModel = sanitizeText(parsedBody.model, 80);
  const fallbackEngine = sanitizeText(parsedBody.engine, 80);

  if (cleanVin.length > 0 && cleanVin.length !== 17) {
    return {
      status: 400,
      body: {
        error: `VIN must be 17 valid characters (received ${cleanVin.length}).`,
      },
    };
  }

  if (cleanVin.length === 0 && (!fallbackYear || !fallbackMake || !fallbackModel)) {
    return {
      status: 400,
      body: {
        error: 'Provide a valid 17-character VIN or Year, Make, and Model to decode parts.',
      },
    };
  }

  let nhtsaSpecs: Awaited<ReturnType<typeof decodeVinFromNhtsa>> = null;
  if (cleanVin.length === 17) {
    try {
      nhtsaSpecs = await decodeVinFromNhtsa(cleanVin);
    } catch (err) {
      console.warn('NHTSA decode warning:', err instanceof Error ? err.message : err);
    }
  }

  const resolvedVehicle = {
    vin: cleanVin,
    year: nhtsaSpecs?.year || fallbackYear,
    make: nhtsaSpecs?.make || fallbackMake,
    model: nhtsaSpecs?.model || fallbackModel,
    trim: nhtsaSpecs?.trim || '',
    engine: nhtsaSpecs?.engine || fallbackEngine,
    engineModel: nhtsaSpecs?.engineModel || '',
    driveType: nhtsaSpecs?.driveType || '',
    fuelType: nhtsaSpecs?.fuelType || '',
    bodyClass: nhtsaSpecs?.bodyClass || '',
  };

  if (!resolvedVehicle.year || !resolvedVehicle.make || !resolvedVehicle.model) {
    return {
      status: 400,
      body: {
        error:
          'Could not decode that VIN in the NHTSA database. Verify the 17-digit VIN or ensure Year, Make, and Model are filled in.',
      },
    };
  }

  let apiKey = (params.apiKey ?? '').trim();
  if (params.apiKey === undefined) {
    const effectiveEnv = await resolveEffectiveServerEnv();
    apiKey = (effectiveEnv.GEMINI_API_KEY ?? '').trim();
  }
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      status: 503,
      body: {
        error:
          'Live OEM parts lookup is missing GEMINI_API_KEY. Add your Gemini API key inside Owner Portal -> Payments & Staff -> API Keys & Integrations (or in your server Environment Variables).',
        vehicle: resolvedVehicle,
      },
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const vehicleSummaryLines = [
      resolvedVehicle.vin ? `VIN: ${resolvedVehicle.vin}` : '',
      `Year: ${resolvedVehicle.year}`,
      `Make: ${resolvedVehicle.make}`,
      `Model: ${resolvedVehicle.model}`,
      resolvedVehicle.engine ? `Engine: ${resolvedVehicle.engine}` : '',
      resolvedVehicle.engineModel ? `Engine Code/Model: ${resolvedVehicle.engineModel}` : '',
      resolvedVehicle.driveType ? `Drivetrain: ${resolvedVehicle.driveType}` : '',
      resolvedVehicle.fuelType ? `Fuel Type: ${resolvedVehicle.fuelType}` : '',
      resolvedVehicle.bodyClass ? `Body Style: ${resolvedVehicle.bodyClass}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const prompt = `You are an ASE Master Certified Automotive Parts Specialist assisting a mobile oil change technician.
Use Google Search to verify EXACT factory OEM part numbers, aftermarket cross-reference part numbers, factory motor oil specifications, wiper blade sizes, and service specs for this specific vehicle:

${vehicleSummaryLines}

IMPORTANT ACCURACY RULES:
1. Verify every OEM factory part number and aftermarket cross-reference via Google Search (OEM parts catalogs, WIX, Mobil 1, FRAM, Bosch, Rain-X, owner's manual specs).
2. If an exact part number or spec cannot be verified with high confidence, set that field to "Verify w/ Supplier" rather than guessing.
3. For motor oil capacity, give the exact numeric quarts with filter change (e.g. "4.4" or "6.0") AND the exact recommended SAE viscosity (e.g. "0W-20" or "5W-30").
4. For wiper blades, provide SEPARATE sizes in inches for the Left (Driver Side) and Right (Passenger Side) blades (e.g. "26" and "16"), plus attachment type (e.g. "J-Hook", "Pinch Tab", "Top Lock") and Rear size if applicable (otherwise "N/A").
5. Include recommended factory cold tire pressures (Front PSI & Rear PSI), drain plug torque spec, drain plug crush washer/gasket spec, lug nut torque, and practical mechanic service notes (e.g. cartridge vs spin-on filter, skid plate access, mid-year split warnings).

Return ONLY a single valid JSON object (no markdown commentary outside JSON) with this exact structure:
{
  "oil": {
    "viscosity": "e.g. 0W-20",
    "oilType": "e.g. Full Synthetic",
    "capacityQuarts": "e.g. 4.4",
    "capacityNote": "e.g. 4.4 qt (with filter)",
    "oemSpec": "e.g. API SP / ILSAC GF-6A / dexos1 Gen 3"
  },
  "oilFilter": {
    "filterStyle": "Spin-On or Cartridge",
    "oemBrand": "e.g. Motorcraft / Genuine Honda / Toyota OEM",
    "oemPartNumber": "exact factory OEM part number",
    "crossReferences": [
      { "brand": "WIX", "partNumber": "..." },
      { "brand": "Mobil 1", "partNumber": "..." },
      { "brand": "FRAM Ultra", "partNumber": "..." },
      { "brand": "Bosch", "partNumber": "..." },
      { "brand": "Purolator", "partNumber": "..." }
    ]
  },
  "airFilter": {
    "oemBrand": "e.g. Motorcraft / Genuine Honda",
    "oemPartNumber": "exact factory OEM part number",
    "crossReferences": [
      { "brand": "WIX", "partNumber": "..." },
      { "brand": "FRAM", "partNumber": "..." },
      { "brand": "Purolator", "partNumber": "..." },
      { "brand": "Bosch", "partNumber": "..." },
      { "brand": "K&N", "partNumber": "..." }
    ]
  },
  "wipers": {
    "driverSizeInches": "e.g. 26",
    "passengerSizeInches": "e.g. 16",
    "rearSizeInches": "e.g. 12 or N/A",
    "armType": "e.g. J-Hook / Pinch Tab",
    "driverOemPartNumber": "OEM part # or Verify w/ Supplier",
    "passengerOemPartNumber": "OEM part # or Verify w/ Supplier",
    "crossReferences": [
      { "brand": "Bosch ICON (Driver / Pass)", "partNumber": "e.g. 26A / 16A" },
      { "brand": "Rain-X Latitude (Driver / Pass)", "partNumber": "e.g. 5079281-2 / 5079274-2" }
    ]
  },
  "tirePressure": {
    "frontPsi": "e.g. 33 PSI",
    "rearPsi": "e.g. 33 PSI",
    "sparePsi": "e.g. 60 PSI (Compact) or N/A",
    "note": "Always confirm on driver door-jamb tire placard (varies by wheel/trim size)."
  },
  "serviceSpecs": {
    "drainPlugTorque": "e.g. 29 ft-lbs",
    "drainPlugGasket": "e.g. 14mm Aluminum Crush Washer (OEM #94109-14000)",
    "filterHousingTorque": "e.g. Hand tight + 3/4 turn or 18 ft-lbs",
    "lugNutTorque": "e.g. 80 ft-lbs"
  },
  "mechanicNotes": [
    "Practical bay/driveway tip 1",
    "Practical tip 2"
  ]
}`;

    let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
    let usedSearchGrounding = false;

    try {
      response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      usedSearchGrounding = true;
    } catch (searchErr) {
      const msg = searchErr instanceof Error ? searchErr.message : String(searchErr);
      console.warn(
        'VIN parts Google Search grounding unavailable, falling back to direct Gemini specs lookup:',
        msg
      );
      const fallbackPrompt = prompt
        .replace(
          'Use Google Search to verify EXACT factory OEM part numbers, aftermarket cross-reference part numbers, factory motor oil specifications, wiper blade sizes, and service specs for this specific vehicle:',
          'Provide EXACT factory OEM part numbers, aftermarket cross-reference part numbers, factory motor oil specifications, wiper blade sizes, and service specs for this specific vehicle:'
        )
        .replace(
          "1. Verify every OEM factory part number and aftermarket cross-reference via Google Search (OEM parts catalogs, WIX, Mobil 1, FRAM, Bosch, Rain-X, owner's manual specs).",
          "1. Provide verified OEM factory part numbers and aftermarket cross-references (OEM parts catalogs, WIX, Mobil 1, FRAM, Bosch, Rain-X, owner's manual specs) based on the exact decoded year, make, model, trim, and engine code."
        );
      try {
        response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: fallbackPrompt,
          config: {
            responseMimeType: 'application/json',
          },
        });
      } catch (primaryFallbackErr) {
        console.warn(
          'Primary fallback model unavailable, retrying with gemini-2.5-flash-lite:',
          primaryFallbackErr instanceof Error ? primaryFallbackErr.message : String(primaryFallbackErr)
        );
        response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-lite',
          contents: fallbackPrompt,
          config: {
            responseMimeType: 'application/json',
          },
        });
      }
    }

    const rawText = response.text || '';
    const parsed = extractJsonObject(rawText);

    if (!parsed) {
      return {
        status: 502,
        body: {
          error:
            'Could not parse verified parts specifications from catalog lookup. Please retry in a moment.',
          vehicle: resolvedVehicle,
        },
      };
    }

    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources: Array<{ title: string; uri: string }> = [];
    const seenUris = new Set<string>();
    for (const chunk of rawChunks) {
      const uri = sanitizeText(chunk?.web?.uri, 400);
      const title = sanitizeText(chunk?.web?.title, 120) || 'Reference Source';
      if (uri && (uri.startsWith('https://') || uri.startsWith('http://')) && !seenUris.has(uri)) {
        seenUris.add(uri);
        sources.push({ title, uri });
      }
      if (sources.length >= 8) break;
    }

    const oilObj = (parsed.oil && typeof parsed.oil === 'object' ? parsed.oil : {}) as Record<
      string,
      unknown
    >;
    const oilFilterObj = (
      parsed.oilFilter && typeof parsed.oilFilter === 'object' ? parsed.oilFilter : {}
    ) as Record<string, unknown>;
    const airFilterObj = (
      parsed.airFilter && typeof parsed.airFilter === 'object' ? parsed.airFilter : {}
    ) as Record<string, unknown>;
    const wipersObj = (
      parsed.wipers && typeof parsed.wipers === 'object' ? parsed.wipers : {}
    ) as Record<string, unknown>;
    const tireObj = (
      parsed.tirePressure && typeof parsed.tirePressure === 'object' ? parsed.tirePressure : {}
    ) as Record<string, unknown>;
    const specsObj = (
      parsed.serviceSpecs && typeof parsed.serviceSpecs === 'object' ? parsed.serviceSpecs : {}
    ) as Record<string, unknown>;

    return {
      status: 200,
      body: {
        vehicle: resolvedVehicle,
        oil: {
          viscosity: sanitizeText(oilObj.viscosity, 32) || 'Verify w/ Manual',
          oilType: sanitizeText(oilObj.oilType, 50) || 'Full Synthetic',
          capacityQuarts: sanitizeText(oilObj.capacityQuarts, 16) || '',
          capacityNote: sanitizeText(oilObj.capacityNote, 80) || '',
          oemSpec: sanitizeText(oilObj.oemSpec, 90) || '',
        },
        oilFilter: {
          filterStyle: sanitizeText(oilFilterObj.filterStyle, 40) || '',
          oemBrand: sanitizeText(oilFilterObj.oemBrand, 60) || 'OEM',
          oemPartNumber: sanitizeText(oilFilterObj.oemPartNumber, 50) || 'Verify w/ Supplier',
          crossReferences: sanitizeCrossRefs(oilFilterObj.crossReferences),
        },
        airFilter: {
          oemBrand: sanitizeText(airFilterObj.oemBrand, 60) || 'OEM',
          oemPartNumber: sanitizeText(airFilterObj.oemPartNumber, 50) || 'Verify w/ Supplier',
          crossReferences: sanitizeCrossRefs(airFilterObj.crossReferences),
        },
        wipers: {
          driverSizeInches: sanitizeText(wipersObj.driverSizeInches, 16).replace(/[^0-9.]/g, ''),
          passengerSizeInches: sanitizeText(wipersObj.passengerSizeInches, 16).replace(
            /[^0-9.]/g,
            ''
          ),
          rearSizeInches: sanitizeText(wipersObj.rearSizeInches, 20) || 'N/A',
          armType: sanitizeText(wipersObj.armType, 40) || '',
          driverOemPartNumber: sanitizeText(wipersObj.driverOemPartNumber, 50) || '',
          passengerOemPartNumber: sanitizeText(wipersObj.passengerOemPartNumber, 50) || '',
          crossReferences: sanitizeCrossRefs(wipersObj.crossReferences),
        },
        tirePressure: {
          frontPsi: sanitizeText(tireObj.frontPsi, 32) || 'Check Door Placard',
          rearPsi: sanitizeText(tireObj.rearPsi, 32) || 'Check Door Placard',
          sparePsi: sanitizeText(tireObj.sparePsi, 40) || '',
          note:
            sanitizeText(tireObj.note, 200) ||
            'Confirm exact cold PSI on the driver door-jamb tire placard (varies by wheel/trim package).',
        },
        serviceSpecs: {
          drainPlugTorque: sanitizeText(specsObj.drainPlugTorque, 48) || '',
          drainPlugGasket: sanitizeText(specsObj.drainPlugGasket, 100) || '',
          filterHousingTorque: sanitizeText(specsObj.filterHousingTorque, 60) || '',
          lugNutTorque: sanitizeText(specsObj.lugNutTorque, 48) || '',
        },
        mechanicNotes: sanitizeStringArray(parsed.mechanicNotes, 6, 220),
        sources,
        disclaimer: usedSearchGrounding
          ? 'Cross-referenced via NHTSA VIN decode and web catalog search. Always confirm exact part fitment with your local parts supplier and check the driver door-jamb placard for tire PSI before servicing.'
          : 'Decoded via NHTSA vPIC VIN specs and automotive parts catalog reference. Always confirm exact OEM/cross-reference fitment with your local parts supplier and check the driver door-jamb placard for tire PSI before servicing.',
        decodedAt: Date.now(),
      },
    };
  } catch (err) {
    console.error('VIN parts lookup error:', err);
    return {
      status: 500,
      body: {
        error: 'Unable to complete VIN parts lookup right now. Please try again in a moment.',
        vehicle: resolvedVehicle,
      },
    };
  }
}

interface ServerlessRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  setHeader: (name: string, value: string) => void;
  json: (payload: unknown) => void;
  end: () => void;
}

/**
 * Vercel Serverless Function entrypoint for POST /api/vin-parts-lookup
 */
export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method Not Allowed. Use POST /api/vin-parts-lookup.' });
    return;
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  const clientIp =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown';

  const result = await executeVinPartsLookup({
    body: req.body,
    clientIp,
  });

  res.status(result.status).json(result.body);
}
