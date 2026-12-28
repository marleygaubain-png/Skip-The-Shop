import type { TravelZoneId } from '../config/siteConfig';

export type TabKey =
  | 'home'
  | 'account'
  | 'book-now'
  | 'services'
  | 'service-area'
  | 'testimonials'
  | 'meet-mechanic'
  | 'faq'
  | 'contact';

export type AccountSubTab = 'appointments' | 'garage' | 'rewards';

export type PackageName = 'Full Service Package' | 'Basic Service';

export type AppointmentStatus =
  | 'Estimate Requested'
  | 'Quoted'
  | 'Confirmed'
  | 'En Route'
  | 'Completed'
  | 'Quote Declined'
  | 'Cancelled';

export type OwnerTabKey =
  | 'dispatch'
  | 'schedule'
  | 'accounting'
  | 'inbox'
  | 'loyalty'
  | 'payments'
  | 'branding';

export type OwnerStatusFilter =
  | 'All'
  | 'Estimate Requested'
  | 'Quoted'
  | 'Confirmed'
  | 'En Route'
  | 'Completed'
  | 'DeclinedOrCancelled';

export type DepositStatus =
  | 'not_required'
  | 'unpaid'
  | 'pending_verification'
  | 'paid'
  | 'waived'
  | 'refunded';

export type DepositPaymentMethod =
  | ''
  | 'stripe'
  | 'venmo'
  | 'zelle'
  | 'cashapp'
  | 'manual_owner';

export type FinalPaymentStatus = 'unpaid' | 'paid';

export interface SitePaymentSettings {
  depositEnabled: boolean;
  defaultDepositAmount: number;
  refundPolicyText: string;
  venmoEnabled: boolean;
  venmoHandle: string;
  zelleEnabled: boolean;
  zelleHandle: string;
  cashAppEnabled: boolean;
  cashAppHandle: string;
  updatedAt: number | null;
}

export interface AuthorizedAdminEmail {
  email: string;
  name: string;
  roleTitle: string;
  receiveAlerts: boolean;
  addedByEmail: string;
  createdAt: number;
}

export type LoyaltyHistoryEventType =
  | 'stamp'
  | 'referral-bonus'
  | 'reward-unlocked'
  | 'reward-redeemed'
  | 'manual-adjustment';

export interface LoyaltyHistoryEntry {
  id: string;
  date: string;
  timestamp: number;
  type: LoyaltyHistoryEventType;
  deltaStamps: number;
  deltaRewards: number;
  note: string;
  appointmentCode?: string;
}

export interface LoyaltyMember {
  uid: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  phone: string;
  stamps: number;
  availableRewards: number;
  lifetimeServices: number;
  referralCode: string;
  referredBy?: string;
  history: LoyaltyHistoryEntry[];
  createdAt: number;
  updatedAt: number;
  source?: 'cloud' | 'local';
}

export interface ReferralCodeLookupResult {
  valid: boolean;
  code: string;
  ownerUid?: string;
  error?: string;
}

export interface SiteBranding {
  logoDataUrl: string;
  bannerDataUrl: string;
  heroHeadline: string;
  heroSubheadline: string;
  mechanicPhotoDataUrl?: string;
  mechanicName?: string;
  mechanicBio?: string;
  updatedAt: number | null;
}

export type PartSupplySource = 'mechanic' | 'customer';

export interface QuoteOilLineItem {
  included: boolean;
  quarts: string;
  viscosity: string;
  brand: string;
  customBrand: string;
  cost: number;
}

export interface QuotePartLineItem {
  included: boolean;
  brand: string;
  customBrand: string;
  partNumber: string;
  cost: number;
}

export interface QuoteWiperLineItem {
  included: boolean;
  size: string;
  brand: string;
  customBrand: string;
  partNumber: string;
  cost: number;
}

export interface QuoteLineItems {
  oil: QuoteOilLineItem;
  oilFilter: QuotePartLineItem;
  airFilter: QuotePartLineItem;
  wiperLeft: QuoteWiperLineItem;
  wiperRight: QuoteWiperLineItem;
}

export interface VinPartsCrossRef {
  brand: string;
  partNumber: string;
}

export interface VinPartsLookupResult {
  vehicle: {
    vin: string;
    year: string;
    make: string;
    model: string;
    trim: string;
    engine: string;
    engineModel: string;
    driveType: string;
    fuelType: string;
    bodyClass: string;
  };
  oil: {
    viscosity: string;
    oilType: string;
    capacityQuarts: string;
    capacityNote: string;
    oemSpec: string;
  };
  oilFilter: {
    filterStyle: string;
    oemBrand: string;
    oemPartNumber: string;
    crossReferences: VinPartsCrossRef[];
  };
  airFilter: {
    oemBrand: string;
    oemPartNumber: string;
    crossReferences: VinPartsCrossRef[];
  };
  wipers: {
    driverSizeInches: string;
    passengerSizeInches: string;
    rearSizeInches: string;
    armType: string;
    driverOemPartNumber: string;
    passengerOemPartNumber: string;
    crossReferences: VinPartsCrossRef[];
  };
  tirePressure: {
    frontPsi: string;
    rearPsi: string;
    sparePsi: string;
    note: string;
  };
  serviceSpecs: {
    drainPlugTorque: string;
    drainPlugGasket: string;
    filterHousingTorque: string;
    lugNutTorque: string;
  };
  mechanicNotes: string[];
  sources: Array<{ title: string; uri: string }>;
  disclaimer: string;
  decodedAt: number;
}

export interface Appointment {
  id: string;
  code: string;
  customerUid: string | null;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  travelZoneId?: TravelZoneId | null;
  distanceFromBaseMiles: number | null;
  distanceMiles?: number | null;
  freeRadiusMiles?: number;
  travelRatePerMile?: number;
  billableTravelMiles?: number;
  calculatedTravelFee?: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  isOutsideStandardRadius?: boolean;
  date: string;
  timeFrame: string;
  vin: string;
  year: string;
  make: string;
  model: string;
  engine: string;
  driveType: string;
  fuelType: string;
  mileage: number;
  packageType: PackageName;
  laborPrice: number;
  oilType: string;
  partsOption: string;
  airFilterSupply?: PartSupplySource;
  wiperSupply?: PartSupplySource;
  partBrandPreferences?: string;
  addons: string[];
  notes: string;
  notifySms: boolean;
  notifyEmail: boolean;
  partsQuote: number | null;
  totalQuote: number | null;
  quoteLineItems?: QuoteLineItems | null;
  mechanicNote: string;
  customerDeclineNote: string;
  status: AppointmentStatus;
  quoteUpdatedAt: number | null;
  applyLoyaltyReward?: boolean;
  referralCodeUsed?: string;
  referrerUid?: string;
  loyaltyStampAwarded?: boolean;
  referrerStampAwarded?: boolean;
  loyaltyRewardRedeemed?: boolean;
  // Deposit & Payment Tracking
  depositRequired?: boolean;
  depositAmount?: number;
  depositStatus?: DepositStatus;
  depositPaidAmount?: number;
  depositPaidAt?: number | null;
  depositPaymentMethod?: DepositPaymentMethod;
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
  customerPaymentReference?: string;
  finalPaymentStatus?: FinalPaymentStatus;
  finalPaymentMethod?: string;
  createdAt: number;
  updatedAt: number;
  source?: 'cloud' | 'local';
}

export interface PartBrandPreferenceSelections {
  preferOem: boolean;
  oilBrand: string;
  oilFilterBrand: string;
  airFilterBrand: string;
  wiperBrand: string;
}

export interface BookedSlot {
  id: string;
  date: string;
  timeFrame: string;
  appointmentId: string;
  status: 'Confirmed' | 'En Route' | 'Completed' | 'Blocked';
  updatedAt: number;
}

export interface DecodedVinSpecs {
  vin: string;
  year: string;
  make: string;
  model: string;
  engine: string;
  bodyClass: string;
  driveType: string;
  fuelType: string;
}

export interface ServiceRadiusResult {
  resolved: boolean;
  withinRadius?: boolean;
  isOutsideStandardRadius?: boolean;
  zoneId?: TravelZoneId;
  zoneName?: string;
  matchedCity?: string;
  flatFee?: number | null;
  isCustomQuote?: boolean;
  estimateLineText?: string;
  matchedLabel?: string;
  error?: string;
}

export interface SmartSuggestion {
  id: string;
  badge: string;
  badgeTone: string;
  title: string;
  desc: string;
  applied: boolean;
  appliedLabel: string;
  actionLabel: string;
  actionType: 'diesel-oil' | 'full-service' | 'high-mileage-oil' | 'air-filter' | 'wipers';
}

export interface CustomerNotification {
  id: string;
  appointmentId: string;
  code: string;
  title: string;
  message: string;
  type: 'quote' | 'status';
  timestamp: number;
  unread: boolean;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface GarageVehicle {
  id: string;
  nickname: string;
  vin: string;
  year: string;
  make: string;
  model: string;
  engine: string;
  driveType: string;
  fuelType: string;
  lastMileage: number;
  preferredOilType: string;
  preferredPartsOption: string;
  preferredPackage: PackageName;
  airFilterSupply: PartSupplySource;
  wiperSupply: PartSupplySource;
  preferOemParts: boolean;
  oilBrandPref: string;
  oilFilterBrandPref: string;
  airFilterBrandPref: string;
  wiperBrandPref: string;
  savedAddress: string;
  createdAt: number;
  updatedAt: number;
}

export interface AddressSuggestion {
  id: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  label: string;
  secondaryLabel: string;
  lat: number;
  lon: number;
}

export interface BookingFormDraft {
  vin: string;
  decodedSpecs: DecodedVinSpecs | null;
  year: string;
  make: string;
  model: string;
  engine: string;
  mileageDisplay: string;
  oilType: string;
  partsOption: string;
  selectedAddons: string[];
  airFilterSupply: PartSupplySource;
  wiperSupply: PartSupplySource;
  preferOemParts: boolean;
  oilBrandPref: string;
  oilFilterBrandPref: string;
  airFilterBrandPref: string;
  wiperBrandPref: string;
  preferredDate: string;
  selectedSlot: string;
  customerName: string;
  phone: string;
  email: string;
  streetAddress: string;
  zipCode: string;
  inferredCity?: string;
  inferredState?: string;
  selectedZoneOption?: string;
  selectedAddressCoords?: { lat: number; lon: number } | null;
  address: string;
  notes: string;
  notifySms: boolean;
  notifyEmail: boolean;
  saveVehicleToGarage?: boolean;
  pendingReferralCode?: string;
}

export interface WebsiteReview {
  id: string;
  reviewerName: string;
  city: string;
  vehicle: string;
  serviceType: string;
  rating: number;
  comment: string;
  createdAt: number;
  source?: 'cloud' | 'local' | 'featured';
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  topic: string;
  vehicle: string;
  message: string;
  createdAt: number;
}
