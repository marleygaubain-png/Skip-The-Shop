import type { DecodedVinSpecs, PackageName } from '../types/booking';

export const BRAND_LOGO_URL =
  '/assets/aistudio/Gemini_Generated_Image_aki6utaki6utaki6_376eb302.png';

export const BUSINESS_PHONE_DISPLAY = '(385) 333-8263';
export const BUSINESS_PHONE_HREF = 'tel:3853338263';
export const OWNER_EMAIL = 'marleygaubain@gmail.com';

// Links to the Owner Portal route (or external Owner Site URL if configured via env)
export const OWNER_PORTAL_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_OWNER_PORTAL_URL) ||
  '/owner';

export const HOURLY_TIME_FRAMES = [
  '8:00 AM',
  '9:00 AM',
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '1:00 PM',
  '2:00 PM',
  '3:00 PM',
  '4:00 PM',
  '5:00 PM',
] as const;

export const STATUS_STEPS = [
  'Estimate Requested',
  'Quoted',
  'Confirmed',
  'En Route',
  'Completed',
] as const;

export const LOCKED_SLOT_STATUSES = new Set(['Confirmed', 'En Route', 'Completed', 'Blocked']);
export const OWNER_BLOCK_APPOINTMENT_ID = 'OWNER_BLOCK';

export const DEFAULT_HERO_HEADLINE =
  'Skip The Waiting Room. Mobile Oil Changes Right In Your Driveway.';
export const DEFAULT_HERO_SUBHEADLINE =
  'Clean, convenient oil changes at your home or workplace—flat-rate labor ($35 Basic or $50 Full Service), upfront itemized quotes before you confirm, no hidden fees.';

export const BRANDING_LIMITS = {
  logoMaxLength: 200000,
  bannerMaxLength: 400000,
  headlineMax: 110,
  subheadlineMax: 180,
} as const;

export const SERVICE_PACKAGES: Record<
  PackageName,
  {
    laborPrice: 35 | 50;
    label: string;
    perks: string;
  }
> = {
  'Full Service Package': {
    laborPrice: 50,
    label: 'Full Service Package — $50.00 Labor/Travel',
    perks:
      'Includes 5 fluid top-offs, tire pressure, battery check & $0.00 FREE air filter/wiper labor',
  },
  'Basic Service': {
    laborPrice: 35,
    label: 'Basic Service — $35.00 Labor/Travel',
    perks:
      'Includes tire pressure adjustments, battery check & $0.00 FREE air filter/wiper labor',
  },
};

export const OIL_TYPES = [
  { value: 'Full Synthetic', label: 'Full Synthetic' },
  { value: 'High-Mileage Full Synthetic', label: 'High-Mileage Full Synthetic (75k+ Miles)' },
  { value: 'Synthetic Blend', label: 'Synthetic Blend' },
  { value: 'Conventional', label: 'Conventional' },
  { value: 'Heavy-Duty / Diesel Synthetic', label: 'Heavy-Duty / Diesel Synthetic' },
  {
    value: 'Not sure / Recommend for my vehicle',
    label: 'Not sure / Recommend for my vehicle',
  },
] as const;

export const PARTS_OPTIONS = [
  {
    value: 'Quote oil & filter for my vehicle',
    label: 'Mechanic provides parts — Quote sent for approval first',
  },
  {
    value: "I'm providing my own oil & filter",
    label: "I'm providing my own oil & filter ($0.00 Customer-Supplied)",
  },
] as const;

export const DEFAULT_BRAND_PREFERENCE = "No Preference / Mechanic's Choice";
export const OEM_OIL_OPTION = 'OEM / Manufacturer Recommended';
export const OEM_PART_OPTION = 'OEM / Factory Genuine';

export const OIL_BRAND_OPTIONS = [
  DEFAULT_BRAND_PREFERENCE,
  OEM_OIL_OPTION,
  'Mobil 1',
  'Pennzoil',
  'Valvoline',
  'Castrol',
  'Royal Purple',
  'AMSOIL',
] as const;

export const OIL_FILTER_BRAND_OPTIONS = [
  DEFAULT_BRAND_PREFERENCE,
  OEM_PART_OPTION,
  'WIX',
  'Mobil 1',
  'K&N',
  'Bosch',
  'Purolator',
  'FRAM Ultra / Synthetic',
] as const;

export const AIR_FILTER_BRAND_OPTIONS = [
  DEFAULT_BRAND_PREFERENCE,
  OEM_PART_OPTION,
  'WIX',
  'K&N',
  'Bosch',
  'Purolator',
  'FRAM',
] as const;

export const WIPER_BLADE_BRAND_OPTIONS = [
  DEFAULT_BRAND_PREFERENCE,
  OEM_PART_OPTION,
  'Bosch (ICON / Evolution)',
  'Rain-X',
  'Michelin',
  'Trico',
  'PIAA',
] as const;

export const ZERO_LABOR_ADDONS = [
  {
    id: 'addonAirFilter',
    value: 'Engine Air Filter Replacement ($0 FREE Labor)',
    title: 'Engine Air Filter Replacement',
    subtitle: '$0.00 FREE Labor (parts not included)',
    helper: 'Provide your own filter or let us include it in your parts quote',
  },
  {
    id: 'addonWipers',
    value: 'Wiper Blade Replacement ($0 FREE Labor)',
    title: 'Wiper Blade Replacement',
    subtitle: '$0.00 FREE Labor (parts not included)',
    helper: 'Provide your own blades or let us include them in your parts quote',
  },
] as const;

export const SAMPLE_VIN_FALLBACKS: Record<string, DecodedVinSpecs> = {
  '1FTEW1EP5JFA12345': {
    vin: '1FTEW1EP5JFA12345',
    year: '2018',
    make: 'Ford',
    model: 'F-150 XLT',
    engine: '2.7L V6 Turbo Gasoline',
    bodyClass: 'Pickup',
    driveType: '4WD/4-Wheel Drive/4x4',
    fuelType: 'Gasoline',
  },
  '2HKRW2H58LH601234': {
    vin: '2HKRW2H58LH601234',
    year: '2020',
    make: 'Honda',
    model: 'CR-V EX',
    engine: '1.5L I4 Turbo Gasoline',
    bodyClass: 'Sport Utility Vehicle (SUV)',
    driveType: 'AWD/All-Wheel Drive',
    fuelType: 'Gasoline',
  },
  '3C6UR5DL7KG512345': {
    vin: '3C6UR5DL7KG512345',
    year: '2019',
    make: 'Ram',
    model: '2500 Big Horn',
    engine: '6.7L I6 Turbo Diesel',
    bodyClass: 'Pickup',
    driveType: '4WD/4-Wheel Drive/4x4',
    fuelType: 'Diesel',
  },
};

export const SAMPLE_VIN_CHIPS = [
  { vin: '1FTEW1EP5JFA12345', label: '2018 Ford F-150 4WD' },
  { vin: '2HKRW2H58LH601234', label: '2020 Honda CR-V' },
  { vin: '3C6UR5DL7KG512345', label: '2019 Ram 2500 Diesel' },
] as const;

export const SAMPLE_MILEAGE_CHIPS = [25000, 55000, 85000, 125000] as const;

export const SERVICE_AREA_REGIONS = [
  {
    title: 'South & SW Valley',
    rangeLabel: 'Core Area',
    cities: [
      'Herriman',
      'Riverton',
      'South Jordan / Daybreak',
      'Bluffdale',
      'West Jordan',
      'Draper',
      'Sandy',
      'Midvale',
      'Copperton',
    ],
  },
  {
    title: 'Salt Lake & Metro',
    rangeLabel: '8–24 Mi',
    cities: [
      'Salt Lake City',
      'West Valley City',
      'Taylorsville',
      'Kearns',
      'Magna',
      'Murray',
      'Millcreek',
      'Holladay',
      'Cottonwood Heights',
      'North Salt Lake',
      'Woods Cross',
    ],
  },
  {
    title: 'North Utah County',
    rangeLabel: '12–24 Mi',
    cities: [
      'Lehi / Silicon Slopes',
      'Saratoga Springs',
      'Eagle Mountain',
      'Highland',
      'Alpine',
      'Cedar Hills',
      'American Fork',
      'Pleasant Grove',
      'Lindon',
      'Vineyard',
      'Orem',
    ],
  },
  {
    title: 'Tooele Valley',
    rangeLabel: '14–17 Mi',
    cities: ['Tooele', 'Stansbury Park', 'Grantsville', 'Erda'],
    outsideNote:
      'Provo, Spanish Fork, Park City, Heber City, Farmington, Layton & Ogden currently fall outside our 25-mile service radius.',
  },
] as const;

export const FAQ_ITEMS = [
  {
    question: 'How am I notified when my final quote is ready, and how do I confirm?',
    answer:
      'Once we verify your vehicle oil capacity and compatible filter (including any brand or OEM preferences you requested), we prepare your itemized Labor/Travel + Parts quote. Signed-in customers see live updates right inside My Appointments, and we can also send your quote via SMS or email if requested, so you can Confirm or Decline with zero pressure.',
  },
  {
    question: "What's the difference between the $35 Basic Service and $50 Full Service Package?",
    answer:
      'Both cover our mobile driveway oil & filter change labor & travel, tire pressure adjustments, battery check, and FREE installation labor on engine air filter and wiper blade replacements (parts quoted separately or customer-supplied). Upgrading to the $50.00 Full Service Package adds fluid top-offs where equipped and accessible: Coolant/Antifreeze (up to 1/2 gal), Transmission fluid (up to 1 qt. if equipped with dipstick), Power steering fluid (if equipped with hydraulic power steering), Wiper fluid (up to 1 gal), and Differential/Transfer Case fluids (up to 1 qt. per if accessible).',
  },
  {
    question: 'What hourly appointment times are available?',
    answer:
      'We offer hourly arrival windows on the hour from 8:00 AM through 5:00 PM. Confirmed bookings automatically reserve that hour to help prevent double-booking. If your plans change, you can request a new date or open hourly slot inside My Appointments.',
  },
  {
    question: 'Can I provide my own parts, or request specific oil & filter brands (including OEM)?',
    answer:
      'Yes! You can either provide your own oil, oil filter, air filter, or wiper blades and pay ONLY the flat $35.00 or $50.00 Labor/Travel fee, OR have our mechanic supply the parts and choose preferred top brands (or OEM parts) during booking. Please note that brand and OEM requests are preferences only and are not guaranteed—final availability depends on local parts supply for your vehicle and will be confirmed in your quote.',
  },
  {
    question: 'Are you licensed & insured, and how do you keep my driveway clean?',
    answer:
      'Yes! Skip The Shop L.L.C. is licensed and insured. We use protective ground mats, commercial catch containers, and clean up thoroughly after every job to keep your driveway clean, haul away all used oil for proper recycling, and accept cash, cards, Venmo, or Zelle once the service is complete.',
  },
  {
    question: 'What cities are inside your 25-mile mobile service radius?',
    answer:
      'We travel within an approximate 25-mile mobile service radius from our base—covering Salt Lake County (West Valley City, South Jordan, West Jordan, Riverton, Herriman, Draper, Sandy, Bluffdale, Midvale, Murray, Taylorsville, Kearns, Magna, Millcreek, Holladay, Cottonwood Heights, Salt Lake City), North Utah County (Lehi, Saratoga Springs, Eagle Mountain, Highland, Alpine, American Fork, Pleasant Grove, Lindon, Vineyard, Orem), North Salt Lake/Woods Cross, and Tooele/Stansbury Park. Final eligibility is verified by your street address.',
  },
] as const;

// Verbatim constraints synchronized with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  customerNameMax: 100,
  phoneMax: 30,
  emailMax: 160,
  addressMax: 240,
  vinMax: 17,
  makeMax: 60,
  modelMax: 80,
  engineMax: 80,
  driveTypeMax: 60,
  fuelTypeMax: 40,
  oilTypeMax: 80,
  partsOptionMax: 120,
  partBrandPreferencesMax: 320,
  notesMax: 500,
  mechanicNoteMax: 600,
  customerDeclineNoteMax: 400,
  maxAddons: 5,
  maxMileage: 2000000,
  maxRadiusMiles: 25,
} as const;
