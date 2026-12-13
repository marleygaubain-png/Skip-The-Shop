export type TabKey =
  | 'how-it-works'
  | 'book-now'
  | 'services'
  | 'service-area'
  | 'meet-mechanic'
  | 'appointments'
  | 'loyalty'
  | 'faq';

export type PackageName = 'Full Service Package' | 'Basic Service';

export type AppointmentStatus =
  | 'Estimate Requested'
  | 'Quoted'
  | 'Confirmed'
  | 'En Route'
  | 'Completed'
  | 'Quote Declined'
  | 'Cancelled';

export type OwnerTabKey = 'dispatch' | 'schedule' | 'loyalty' | 'branding';

export type OwnerStatusFilter =
  | 'All'
  | 'Estimate Requested'
  | 'Quoted'
  | 'Confirmed'
  | 'En Route'
  | 'Completed'
  | 'DeclinedOrCancelled';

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

export interface Appointment {
  id: string;
  code: string;
  customerUid: string | null;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  distanceFromBaseMiles: number | null;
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
  partBrandPreferences?: string;
  addons: string[];
  notes: string;
  notifySms: boolean;
  notifyEmail: boolean;
  partsQuote: number | null;
  totalQuote: number | null;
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
  distanceMiles?: number | null;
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
  address: string;
  notes: string;
  notifySms: boolean;
  notifyEmail: boolean;
}
