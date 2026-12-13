export type TabKey =
  | 'how-it-works'
  | 'book-now'
  | 'services'
  | 'service-area'
  | 'appointments'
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

export type OwnerTabKey = 'dispatch' | 'schedule' | 'branding';

export type OwnerStatusFilter =
  | 'All'
  | 'Estimate Requested'
  | 'Quoted'
  | 'Confirmed'
  | 'En Route'
  | 'Completed'
  | 'DeclinedOrCancelled';

export interface SiteBranding {
  logoDataUrl: string;
  bannerDataUrl: string;
  heroHeadline: string;
  heroSubheadline: string;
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
