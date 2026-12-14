import type { DecodedVinSpecs, PackageName } from '../types/booking';

export const BRAND_LOGO_URL =
  '/assets/aistudio/Gemini_Generated_Image_aki6utaki6utaki6_376eb302.png';

export const BUSINESS_PHONE_DISPLAY = '(385) 333-8263';
export const BUSINESS_PHONE_HREF = 'tel:3853338263';
export const OWNER_EMAIL = 'marleygaubain@gmail.com';
export const GOOGLE_REVIEWS_URL =
  'https://www.google.com/maps/search/?api=1&query=Skip+The+Shop+LLC+Herriman+UT';

export const DEFAULT_HERO_PHOTO_URL =
  '/src/assets/images/hero_mobile_oil_service_1797220638013.jpg';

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

export const DEFAULT_MECHANIC_PHOTO_URL =
  '/src/assets/images/mechanic_portrait_1797147278087.jpg';

export const DEFAULT_MECHANIC_NAME = 'Ryan Greaux';

export const DEFAULT_MECHANIC_BIO = [
  'My name is Ryan Greaux. I was born in California, raised in St. Thomas, Virgin Islands, and moved to Utah in 2010 for automotive training. I attended the Clearfield Job Corps Center for just under three years and met my wife at this center as well. After I graduated from this trade school in 2012, I worked at a Buick GMC dealership in Layton. After ending two years of work at the dealership, I began work at the Layton Walmart automotive shop, where I found my passion for quick oil changes and tire services. I absolutely enjoy helping people with my knowledge of cars—whether it’s performing services or simply talking the talk with people about the ins and outs of vehicles.',
  'After nearly ten years of working in the Layton shop, my wife and I moved out of state to experience life away from Utah; however, we found ourselves returning about a year and a half later. We chose the Herriman area as it is closer to my wife’s side of the family, and with now three kids, we definitely needed the extra help. My wife continued her overnight jobs, and I returned to a Walmart automotive shop in West Valley City. After about six months, I realized how difficult it was to maintain a full-time position and three kids at home while my wife was working overnights. Scheduling sitters was getting difficult, and sleep schedules were constantly interrupted. At times, I would have to miss work to take care of my kids or go to appointments, and I could tell my managers weren’t pleased.',
  'One day, the idea came to mind about performing mobile oil changes for other parents out there, since I understood the struggle of having to fit in that extra quarterly errand. For years, I’ve watched parents come into the Walmart shop with their kids and sigh heavily when they realized the wait times. No one wants to wait up to two hours for an oil change, especially with screaming kids at their hip. I came up with the idea of Skip The Shop in hopes of helping not only other parents, but customers in general with their basic vehicle maintenance needs. Performing these services allows me to have my own schedule and be at home more for my family.',
  'I am very particular about the work I perform, and I treat every vehicle as if it were my own. I am dedicated, reliable, prompt, and honest. My absolute promise to my customers is that you will never have to worry about getting ripped off or overcharged. I have watched mistakes be made and customers get overcharged and taken advantage of, and it makes me sick to my stomach. My labor and travel costs are a flat rate depending on which service you choose, and you only pay for what you need in parts, such as oil and an oil filter. The full service will include fluid top-offs where applicable, and if you have any special requests, I am happy to consider them.',
  'With over ten years of experience, I can safely say I have performed well over 50,000 oil changes. You can put your trust in me and consider having your future vehicle maintenance needs performed at your convenience. Skip The Shop and never wait in line again!',
].join('\n\n');

export const BRANDING_LIMITS = {
  logoMaxLength: 200000,
  bannerMaxLength: 400000,
  mechanicPhotoMaxLength: 240000,
  headlineMax: 110,
  subheadlineMax: 180,
  mechanicNameMax: 80,
  mechanicBioMax: 5000,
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

export const OTHER_BRAND_OPTION = 'Other (Specify Brand)';

export const INVOICE_OIL_BRAND_OPTIONS = [
  ...OIL_BRAND_OPTIONS.filter((b) => b !== DEFAULT_BRAND_PREFERENCE),
  OTHER_BRAND_OPTION,
] as const;

export const INVOICE_OIL_FILTER_BRAND_OPTIONS = [
  ...OIL_FILTER_BRAND_OPTIONS.filter((b) => b !== DEFAULT_BRAND_PREFERENCE),
  OTHER_BRAND_OPTION,
] as const;

export const INVOICE_AIR_FILTER_BRAND_OPTIONS = [
  ...AIR_FILTER_BRAND_OPTIONS.filter((b) => b !== DEFAULT_BRAND_PREFERENCE),
  OTHER_BRAND_OPTION,
] as const;

export const INVOICE_WIPER_BLADE_BRAND_OPTIONS = [
  ...WIPER_BLADE_BRAND_OPTIONS.filter((b) => b !== DEFAULT_BRAND_PREFERENCE),
  OTHER_BRAND_OPTION,
] as const;

export const OIL_VISCOSITY_SUGGESTIONS = [
  '0W-16',
  '0W-20',
  '0W-30',
  '0W-40',
  '5W-20',
  '5W-30',
  '5W-40',
  '10W-30',
  '15W-40',
] as const;

export const WIPER_SIZE_OPTIONS = [
  '12"',
  '13"',
  '14"',
  '15"',
  '16"',
  '17"',
  '18"',
  '19"',
  '20"',
  '21"',
  '22"',
  '24"',
  '26"',
  '28"',
  '30"',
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
    rangeLabel: '0–10 Mi Drive',
    cities: [
      'Herriman',
      'Riverton',
      'South Jordan / Daybreak',
      'Bluffdale',
      'Copperton',
      'West Jordan',
    ],
  },
  {
    title: 'East & Central Valley',
    rangeLabel: '11–19 Mi Drive',
    cities: [
      'Draper',
      'Midvale',
      'Sandy',
      'White City',
      'Murray',
      'Cottonwood Heights',
    ],
  },
  {
    title: 'West Valley & Metro',
    rangeLabel: '12–17 Mi Drive',
    cities: [
      'Kearns',
      'West Valley City',
      'Magna',
      'Taylorsville',
    ],
  },
  {
    title: 'North Utah County',
    rangeLabel: '15–20 Mi Drive',
    cities: [
      'Lehi / Silicon Slopes',
      'Saratoga Springs',
      'Highland',
      'American Fork',
      'Cedar Hills',
      'Eagle Mountain',
    ],
    outsideNote:
      'Outside our standard 20-mile driving distance (such as Salt Lake City, Millcreek, Holladay, South Salt Lake, North Salt Lake, Woods Cross, Tooele, Stansbury Park, Alpine, Pleasant Grove, Lindon, Orem, Provo & Park City)? Submit your request and we will confirm extended availability with your final quote.',
  },
] as const;

export const FAQ_ITEMS = [
  {
    question: 'How am I notified when my final quote is ready, and how do I confirm?',
    answer:
      'Once we verify your vehicle oil capacity, compatible filter (including any brand or OEM preferences you requested), and exact travel distance, we prepare your itemized Labor + Parts + Travel quote. Signed-in customers see live updates right inside My Appointments, and we can also send your quote via SMS or email if requested, so you can Confirm or Decline with zero pressure.',
  },
  {
    question: "What's the difference between the $35 Basic Service and $50 Full Service Package?",
    answer:
      'Both cover our mobile driveway oil & filter change labor, free mobile dispatch within 5 miles of our local hub ($3.00/mi beyond 5 miles), tire pressure adjustments, battery check, and FREE installation labor on engine air filter and wiper blade replacements (parts quoted separately or customer-supplied). Upgrading to the $50.00 Full Service Package adds fluid top-offs where equipped and accessible: Coolant/Antifreeze (up to 1/2 gal), Transmission fluid (up to 1 qt. if equipped with dipstick), Power steering fluid (if equipped with hydraulic power steering), Wiper fluid (up to 1 gal), and Differential/Transfer Case fluids (up to 1 qt. per if accessible).',
  },
  {
    question: 'What hourly appointment times are available?',
    answer:
      'We offer hourly arrival windows on the hour from 8:00 AM through 5:00 PM. Confirmed bookings automatically reserve that hour to help prevent double-booking. If your plans change, you can request a new date or open hourly slot inside My Appointments.',
  },
  {
    question: 'Can I provide my own parts, or request specific oil & filter brands (including OEM)?',
    answer:
      'Yes! You can either provide your own oil, oil filter, air filter, or wiper blades and pay ONLY the flat $35.00 or $50.00 service fee (plus any extended travel beyond 5 miles), OR have our mechanic supply the parts and choose preferred top brands (or OEM parts) during booking. Please note that brand and OEM requests are preferences only and are not guaranteed—final availability depends on local parts supply for your vehicle and will be confirmed in your quote.',
  },
  {
    question: 'Are you licensed & insured, and how do you keep my driveway clean?',
    answer:
      'Yes! Skip The Shop L.L.C. is licensed and insured. We use protective ground mats, commercial catch containers, and clean up thoroughly after every job to keep your driveway clean, haul away all used oil for proper recycling, and accept cash, cards, Venmo, or Zelle once the service is complete.',
  },
  {
    question: 'How does mobile dispatch travel pricing work across your 20-mile driving area?',
    answer:
      'Mobile dispatch is completely FREE ($0.00) within 5.0 driving miles of our local dispatch hub. Beyond 5.0 miles, extended travel is $3.00 per one-way driving mile across our standard 20-mile driving distance (measured by actual road miles—not a straight-line circle—covering South, Central, and West Salt Lake Valley plus North Utah County). Addresses past a 20-mile drive can still be submitted for custom extended-range review and confirmation with your final quote.',
  },
  {
    question: 'Do you back your mobile oil changes and parts with a workmanship guarantee?',
    answer:
      'Yes. Every service performed by Skip The Shop L.L.C. is backed by our driveway workmanship guarantee—drain plugs are torqued to factory specification, oil levels are double-checked after warm-up, and all mechanic-supplied filters and oils meet or exceed OEM specifications. If you ever notice a drip or have a follow-up question after your appointment, reach out via our Contact Form right away and we will make it right.',
  },
] as const;

export const COMMON_VEHICLE_MAKES = [
  'Toyota',
  'Ford',
  'Honda',
  'Chevrolet',
  'Subaru',
  'Jeep',
  'Nissan',
  'GMC',
  'Ram',
  'Hyundai',
  'Kia',
  'Volkswagen',
  'Mazda',
  'Dodge',
  'BMW',
  'Lexus',
  'Acura',
  'Tesla',
  'Other',
] as const;

export const CONTACT_TOPICS = [
  'General Question',
  'Quote or Parts Inquiry',
  'Extended Driving Distance (>20 mi)',
  'Multi-Vehicle / Family Driveway Service',
  'Workmanship Warranty & Follow-Up',
] as const;

export const STARTER_WEBSITE_REVIEWS = [
  {
    id: 'featured-review-1',
    reviewerName: 'Megan H.',
    city: 'South Jordan, UT',
    vehicle: '2021 Honda Odyssey',
    serviceType: 'Full Service Package',
    rating: 5,
    comment:
      'Not having to haul three kids into a waiting room for an oil change was worth every penny. Ryan arrived right on time, put down protective mats, topped off our fluids, and left our driveway spotless.',
    createdAt: 1741564800000,
    source: 'featured' as const,
  },
  {
    id: 'featured-review-2',
    reviewerName: 'Tyler B.',
    city: 'Herriman, UT',
    vehicle: '2019 Ford F-150 2.7L',
    serviceType: 'Full Service Package',
    rating: 5,
    comment:
      'Got an itemized quote before confirming with zero surprise upsells. He also installed my engine air filter and wiper blades with zero extra labor charge while I worked from home.',
    createdAt: 1740873600000,
    source: 'featured' as const,
  },
  {
    id: 'featured-review-3',
    reviewerName: 'Kelsey R.',
    city: 'Lehi, UT',
    vehicle: '2020 Subaru Outback',
    serviceType: 'Basic Service',
    rating: 5,
    comment:
      'I supplied my own full synthetic oil and OEM filter and paid the flat $35 labor rate plus transparent travel fee. Super honest, quick, and clean—already saved my car in My Garage for next time.',
    createdAt: 1740096000000,
    source: 'featured' as const,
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
  maxRadiusMiles: 20,
} as const;
