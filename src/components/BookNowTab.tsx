import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Bell,
  Car,
  Check,
  CheckCircle2,
  Gauge,
  Gift,
  Loader2,
  Lock,
  MapPin,
  ScanLine,
  Search,
  Sparkles,
  Tag,
  UserPlus,
  Wrench,
} from 'lucide-react';
import type {
  AddressSuggestion,
  Appointment,
  BookedSlot,
  BookingFormDraft,
  DecodedVinSpecs,
  GarageVehicle,
  LoyaltyMember,
  PackageName,
  PartSupplySource,
  ReferralCodeLookupResult,
  ServiceRadiusResult,
  SmartSuggestion,
  TabKey,
} from '../types/booking';
import {
  AIR_FILTER_BRAND_OPTIONS,
  DEFAULT_BRAND_PREFERENCE,
  HOURLY_TIME_FRAMES,
  OEM_OIL_OPTION,
  OEM_PART_OPTION,
  OIL_BRAND_OPTIONS,
  OIL_FILTER_BRAND_OPTIONS,
  OIL_TYPES,
  PARTS_OPTIONS,
  WIPER_BLADE_BRAND_OPTIONS,
  ZERO_LABOR_ADDONS,
} from '../utils/constants';
import {
  calculateEstimateSummary,
  computeSmartSuggestions,
  findCanonicalVehicleMake,
  formatBookingSubmitError,
  formatEngineFromNHTSA,
  formatNumberWithCommas,
  formatPartBrandPreferences,
  generateConfirmationCode,
  getAvailableSlotsForDate,
  getTodayDateString,
  isMechanicProvidingParts,
  isValidVin,
  parseMileageValue,
  sanitizeVin,
  toTitleCase,
  validateBookingSubmission,
} from '../utils/bookingLogic';
import { computeLoyaltyDiscounts } from '../utils/loyaltyLogic';
import {
  isVehicleAlreadyInGarage,
  PRIVACY_ACCOUNT_NOTICE,
} from '../utils/garageLogic';
import { VehicleMakeField } from './VehicleMakeField';
import {
  ALL_CITY_SELECTOR_GROUPS,
  matchTravelZone,
  OTHER_ZONE_3_OPTION,
  UTAH_ZIP_TO_CITY,
} from '../config/siteConfig';
import {
  composeServiceAddress,
  verifyServiceAddress,
} from '../utils/serviceRadius';
import {
  calculateZoneTravelFee,
  formatCustomerTravelLine,
  getInitialEstimateTravelDisplay,
  INITIAL_ESTIMATE_TRANSPARENCY_NOTE,
  resolveAppointmentTravelFields,
} from '../utils/travelFeeLogic';
import { BrandLogo } from './BrandLogo';

interface BookNowTabProps {
  selectedPackage: PackageName;
  onChangePackage: (pkg: PackageName) => void;
  bookingDraft: BookingFormDraft;
  onUpdateBookingDraft: (
    updater: Partial<BookingFormDraft> | ((prev: BookingFormDraft) => BookingFormDraft)
  ) => void;
  onResetBookingDraft: (preserveContact?: {
    customerName: string;
    phone: string;
    email: string;
  }) => void;
  scrollToReferralSection: boolean;
  onClearScrollToReferral: () => void;
  appointments: Appointment[];
  publicBookedSlots: BookedSlot[];
  isSignedIn: boolean;
  isReturning: boolean;
  loyaltyMember: LoyaltyMember | null;
  garageVehicles: GarageVehicle[];
  garagePrefillVehicle: GarageVehicle | null;
  onClearGaragePrefill: () => void;
  onSelectGarageVehicle: (vehicle: GarageVehicle) => void;
  pendingApplyReward: boolean;
  onClearPendingReward: () => void;
  onLookupReferralCode: (rawCode: string) => Promise<ReferralCodeLookupResult>;
  onOpenLoyaltyAuth: (mode: 'signin' | 'signup') => void;
  onSignInWithGoogle: () => void;
  browserNotifPermission: NotificationPermission | 'unsupported';
  onRequestBrowserAlerts: () => void;
  onCreateAppointment: (
    draft: Omit<Appointment, 'id'>,
    options?: { saveVehicleToGarage?: boolean }
  ) => Promise<Appointment>;
  onOutsideRadiusBlocked?: (result: ServiceRadiusResult) => void;
  onSwitchTab: (tab: TabKey) => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function BookNowTab({
  selectedPackage,
  onChangePackage,
  bookingDraft,
  onUpdateBookingDraft,
  onResetBookingDraft,
  scrollToReferralSection,
  onClearScrollToReferral,
  appointments,
  publicBookedSlots,
  isSignedIn,
  isReturning,
  loyaltyMember,
  garageVehicles,
  garagePrefillVehicle,
  onClearGaragePrefill,
  onSelectGarageVehicle,
  pendingApplyReward,
  onClearPendingReward,
  onLookupReferralCode,
  onOpenLoyaltyAuth,
  browserNotifPermission,
  onRequestBrowserAlerts,
  onCreateAppointment,
  onSwitchTab,
  onShowToast,
}: BookNowTabProps) {
  // Lifted form fields from bookingDraft (preserved across Loyalty sign-up/sign-in & tab switches)
  const {
    vin,
    decodedSpecs,
    year,
    make,
    model,
    engine,
    mileageDisplay,
    oilType,
    partsOption,
    selectedAddons,
    airFilterSupply,
    wiperSupply,
    preferOemParts,
    oilBrandPref,
    oilFilterBrandPref,
    airFilterBrandPref,
    wiperBrandPref,
    preferredDate,
    selectedSlot,
    customerName,
    phone,
    email,
    streetAddress,
    zipCode,
    inferredCity,
    inferredState,
    selectedZoneOption = '',
    selectedAddressCoords,
    address,
    notes,
  } = bookingDraft;

  const setVin = (v: string) => onUpdateBookingDraft({ vin: v });
  const setDecodedSpecs = (v: DecodedVinSpecs | null) =>
    onUpdateBookingDraft({ decodedSpecs: v });
  const setYear = (v: string) => onUpdateBookingDraft({ year: v });
  const setMake = (v: string) => onUpdateBookingDraft({ make: v });
  const setModel = (v: string) => onUpdateBookingDraft({ model: v });
  const setEngine = (v: string) => onUpdateBookingDraft({ engine: v });
  const setMileageDisplay = (v: string) => onUpdateBookingDraft({ mileageDisplay: v });
  const setOilType = (v: string) => onUpdateBookingDraft({ oilType: v });
  const setPartsOption = (v: string) => onUpdateBookingDraft({ partsOption: v });
  const setAirFilterSupply = (v: PartSupplySource) => onUpdateBookingDraft({ airFilterSupply: v });
  const setWiperSupply = (v: PartSupplySource) => onUpdateBookingDraft({ wiperSupply: v });
  const setOilBrandPref = (v: string) => onUpdateBookingDraft({ oilBrandPref: v });
  const setOilFilterBrandPref = (v: string) => onUpdateBookingDraft({ oilFilterBrandPref: v });
  const setAirFilterBrandPref = (v: string) => onUpdateBookingDraft({ airFilterBrandPref: v });
  const setWiperBrandPref = (v: string) => onUpdateBookingDraft({ wiperBrandPref: v });
  const setPreferredDate = (v: string) => onUpdateBookingDraft({ preferredDate: v });
  const setSelectedSlot = (v: string) => onUpdateBookingDraft({ selectedSlot: v });
  const setCustomerName = (v: string) => onUpdateBookingDraft({ customerName: v });
  const setPhone = (v: string) => onUpdateBookingDraft({ phone: v });
  const setEmail = (v: string) => onUpdateBookingDraft({ email: v });
  const setNotes = (v: string) => onUpdateBookingDraft({ notes: v });

  // Transient UI state
  const [vehicleEntryMode, setVehicleEntryMode] = useState<'vin' | 'manual'>(() =>
    !bookingDraft.vin && (bookingDraft.make || bookingDraft.model) ? 'manual' : 'vin'
  );
  const [vinDecoding, setVinDecoding] = useState(false);
  const [vinStatus, setVinStatus] = useState<{
    message: string;
    tone: 'info' | 'error' | 'success';
  } | null>(null);
  const lastAutoDecodedVinRef = useRef(decodedSpecs?.vin || '');

  // Automatic serviceable-zone check, live address autocomplete & submission state
  const [addressCheckResult, setAddressCheckResult] = useState<ServiceRadiusResult | null>(null);
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const addressComboRef = useRef<HTMLDivElement | null>(null);
  const suppressNextSuggestFetchRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittingLabel, setSubmittingLabel] = useState('');
  const [confirmedAppt, setConfirmedAppt] = useState<Appointment | null>(null);
  const confirmationRef = useRef<HTMLDivElement | null>(null);
  const section5Ref = useRef<HTMLDivElement | null>(null);
  const [returnedFromRewardsBanner, setReturnedFromRewardsBanner] = useState(false);

  // Loyalty Reward & Referral Code state
  const [applyLoyaltyReward, setApplyLoyaltyReward] = useState(false);
  const [referralCodeInput, setReferralCodeInput] = useState('');
  const [checkingReferral, setCheckingReferral] = useState(false);
  const [appliedReferral, setAppliedReferral] = useState<{
    code: string;
    ownerUid: string;
  } | null>(null);
  const [referralError, setReferralError] = useState('');

  // Auto-fill empty contact details when signed into a Driveway Rewards account
  useEffect(() => {
    if (!loyaltyMember) return;
    onUpdateBookingDraft((prev) => {
      const nextName = prev.customerName.trim() ? prev.customerName : loyaltyMember.name;
      const nextPhone = prev.phone.trim() ? prev.phone : loyaltyMember.phone;
      const nextEmail = prev.email.trim() ? prev.email : loyaltyMember.email;
      if (
        nextName === prev.customerName &&
        nextPhone === prev.phone &&
        nextEmail === prev.email
      ) {
        return prev;
      }
      return {
        ...prev,
        customerName: nextName,
        phone: nextPhone,
        email: nextEmail,
      };
    });
  }, [loyaltyMember, onUpdateBookingDraft]);

  // Smoothly scroll directly to Section 5 / Submit when returning from Account auth
  useEffect(() => {
    if (!scrollToReferralSection) return;
    setReturnedFromRewardsBanner(true);
    const timer = window.setTimeout(() => {
      section5Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onClearScrollToReferral();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [scrollToReferralSection, onClearScrollToReferral]);

  const mileageInputRef = useRef<HTMLInputElement | null>(null);

  // When launching from My Garage -> scroll to Mileage and focus it so user updates odometer
  useEffect(() => {
    if (!garagePrefillVehicle) return;
    const timer = window.setTimeout(() => {
      mileageInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      mileageInputRef.current?.focus();
      mileageInputRef.current?.select();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [garagePrefillVehicle]);

  // Honor 1-click "Book Now & Apply $35 Reward" from My Account -> Driveway Rewards
  useEffect(() => {
    if (pendingApplyReward && loyaltyMember && loyaltyMember.availableRewards > 0) {
      setApplyLoyaltyReward(true);
      onClearPendingReward();
    }
  }, [pendingApplyReward, loyaltyMember, onClearPendingReward]);

  // Automatically uncheck reward if user signs out or has no rewards available
  useEffect(() => {
    if (!loyaltyMember || loyaltyMember.availableRewards <= 0) {
      setApplyLoyaltyReward(false);
    }
  }, [loyaltyMember]);

  // Clear applied referral code if user signs out OR is a returning customer
  useEffect(() => {
    if (!isSignedIn || isReturning) {
      setAppliedReferral(null);
      setReferralError('');
      if (isReturning) {
        setReferralCodeInput('');
      }
    }
  }, [isSignedIn, isReturning]);

  // Keep referral input synced with draft.pendingReferralCode for guests transitioning through signup
  useEffect(() => {
    if (!isReturning && bookingDraft.pendingReferralCode && !referralCodeInput) {
      setReferralCodeInput(bookingDraft.pendingReferralCode);
    }
  }, [bookingDraft.pendingReferralCode, isReturning, referralCodeInput]);

  // Auto-validate any pending referral code right after a brand-new customer creates their account
  useEffect(() => {
    if (
      !isSignedIn ||
      isReturning ||
      !bookingDraft.pendingReferralCode ||
      appliedReferral ||
      checkingReferral
    ) {
      return;
    }
    let cancelled = false;
    const verifyPending = async () => {
      setCheckingReferral(true);
      try {
        const result = await onLookupReferralCode(bookingDraft.pendingReferralCode || '');
        if (cancelled) return;
        if (result.valid && result.code) {
          setAppliedReferral({ code: result.code, ownerUid: result.ownerUid || '' });
          setReferralCodeInput(result.code);
          setReferralError('');
        } else if (result.error) {
          setReferralError(result.error);
        }
      } finally {
        if (!cancelled) setCheckingReferral(false);
      }
    };
    void verifyPending();
    return () => {
      cancelled = true;
    };
  }, [
    isSignedIn,
    isReturning,
    bookingDraft.pendingReferralCode,
    appliedReferral,
    checkingReferral,
    onLookupReferralCode,
  ]);

  const availableSlots = useMemo(
    () => getAvailableSlotsForDate(preferredDate, appointments, publicBookedSlots),
    [preferredDate, appointments, publicBookedSlots]
  );

  const bookedCountForDate = HOURLY_TIME_FRAMES.length - availableSlots.length;

  useEffect(() => {
    if (availableSlots.length === 0) {
      setSelectedSlot('');
    } else if (!availableSlots.includes(selectedSlot)) {
      setSelectedSlot(availableSlots.includes('9:00 AM') ? '9:00 AM' : availableSlots[0]);
    }
  }, [availableSlots, selectedSlot]);

  const estimateSummary = useMemo(
    () =>
      calculateEstimateSummary({
        packageType: selectedPackage,
        partsOption,
        selectedAddons,
        airFilterSupply,
        wiperSupply,
      }),
    [selectedPackage, partsOption, selectedAddons, airFilterSupply, wiperSupply]
  );

  const loyaltyDiscounts = useMemo(
    () =>
      computeLoyaltyDiscounts({
        laborPrice: estimateSummary.laborPrice,
        applyLoyaltyReward:
          applyLoyaltyReward && Boolean(loyaltyMember && loyaltyMember.availableRewards > 0),
        hasValidReferralCode: isSignedIn && !isReturning && Boolean(appliedReferral),
      }),
    [
      estimateSummary.laborPrice,
      applyLoyaltyReward,
      loyaltyMember,
      isSignedIn,
      isReturning,
      appliedReferral,
    ]
  );

  // Close address autocomplete dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        addressComboRef.current &&
        !addressComboRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
        setActiveSuggestionIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Fetch live address quick-fill suggestions while user types street address
  useEffect(() => {
    if (suppressNextSuggestFetchRef.current) {
      suppressNextSuggestFetchRef.current = false;
      return;
    }

    const q = streetAddress.trim();
    if (q.length < 3) {
      setAddressSuggestions([]);
      setLoadingSuggestions(false);
      setActiveSuggestionIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const params = new URLSearchParams({ q });
        const cleanZip = zipCode.replace(/\D/g, '').slice(0, 5);
        if (cleanZip.length === 5) params.set('zip', cleanZip);

        const resp = await fetch(`/api/address-suggest?${params.toString()}`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!resp.ok) {
          setAddressSuggestions([]);
          return;
        }
        const data = (await resp.json()) as { suggestions?: AddressSuggestion[] };
        const items = Array.isArray(data.suggestions) ? data.suggestions : [];
        setAddressSuggestions(items);
        setActiveSuggestionIndex(items.length > 0 ? 0 : -1);
      } catch {
        if (!controller.signal.aborted) {
          setAddressSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [streetAddress, zipCode]);

  const cleanZip = zipCode.replace(/\D/g, '').slice(0, 5);

  const matchedTravelZone = useMemo(
    () =>
      matchTravelZone({
        address: streetAddress,
        city: inferredCity,
        zipCode: cleanZip,
        selectedZoneOption,
      }),
    [streetAddress, inferredCity, cleanZip, selectedZoneOption]
  );

  // Sync flat zone verification result whenever address, ZIP, or city/zone selector changes
  useEffect(() => {
    if (!matchedTravelZone) {
      setAddressCheckResult(null);
      return;
    }
    const isZone3 = matchedTravelZone.zoneId === 'zone-3';
    setAddressCheckResult({
      resolved: true,
      withinRadius: !isZone3,
      isOutsideStandardRadius: isZone3,
      zoneId: matchedTravelZone.zoneId,
      zoneName: matchedTravelZone.zone.name,
      matchedCity: matchedTravelZone.matchedCity,
      flatFee: matchedTravelZone.zone.flatFee,
      isCustomQuote: matchedTravelZone.zone.isCustomQuote,
      estimateLineText: matchedTravelZone.zone.estimateLineText,
      matchedLabel: matchedTravelZone.matchedLabel,
    });
  }, [matchedTravelZone]);

  const handleStreetAddressChange = (nextStreet: string) => {
    onUpdateBookingDraft((prev) => ({
      ...prev,
      streetAddress: nextStreet,
      selectedAddressCoords: null,
      address: composeServiceAddress({
        streetAddress: nextStreet,
        zipCode: prev.zipCode,
        city: prev.inferredCity,
        state: prev.inferredState,
      }),
    }));
    if (nextStreet.trim().length >= 3) {
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
      setAddressSuggestions([]);
    }
  };

  const resolveSelectorValueForCity = (cityName: string): string => {
    const clean = cityName.trim();
    if (!clean) return '';
    for (const group of ALL_CITY_SELECTOR_GROUPS) {
      const found = group.cities.find((c) => c.toLowerCase() === clean.toLowerCase());
      if (found) return found;
    }
    return OTHER_ZONE_3_OPTION;
  };

  const handleZipCodeChange = (rawZip: string) => {
    const digits = rawZip.replace(/\D/g, '').slice(0, 5);
    const zipEntry = digits.length === 5 ? UTAH_ZIP_TO_CITY[digits] : undefined;
    onUpdateBookingDraft((prev) => {
      const nextCity = zipEntry ? zipEntry.city : digits.length < 5 ? '' : prev.inferredCity;
      const nextState = zipEntry ? 'UT' : digits.length < 5 ? '' : prev.inferredState;
      const nextZoneOption = zipEntry
        ? resolveSelectorValueForCity(zipEntry.city)
        : digits.length === 5
          ? prev.selectedZoneOption || OTHER_ZONE_3_OPTION
          : '';
      return {
        ...prev,
        zipCode: digits,
        inferredCity: nextCity,
        inferredState: nextState,
        selectedZoneOption: nextZoneOption,
        selectedAddressCoords: null,
        address: composeServiceAddress({
          streetAddress: prev.streetAddress,
          zipCode: digits,
          city: nextCity,
          state: nextState,
        }),
      };
    });
  };

  const handleZoneOptionChange = (nextOption: string) => {
    onUpdateBookingDraft((prev) => {
      if (!nextOption) {
        return {
          ...prev,
          selectedZoneOption: '',
        };
      }
      if (nextOption === OTHER_ZONE_3_OPTION) {
        const currentCity = (prev.inferredCity || '').trim();
        const currentIsZone1Or2 = ALL_CITY_SELECTOR_GROUPS.slice(0, 2).some((g) =>
          g.cities.some((c) => c.toLowerCase() === currentCity.toLowerCase())
        );
        const nextCity = currentIsZone1Or2 ? '' : currentCity;
        return {
          ...prev,
          selectedZoneOption: OTHER_ZONE_3_OPTION,
          inferredCity: nextCity,
          inferredState: nextCity ? prev.inferredState || 'UT' : prev.inferredState,
          address: composeServiceAddress({
            streetAddress: prev.streetAddress,
            zipCode: prev.zipCode,
            city: nextCity,
            state: nextCity ? prev.inferredState || 'UT' : prev.inferredState,
          }),
        };
      }
      return {
        ...prev,
        selectedZoneOption: nextOption,
        inferredCity: nextOption,
        inferredState: 'UT',
        address: composeServiceAddress({
          streetAddress: prev.streetAddress,
          zipCode: prev.zipCode,
          city: nextOption,
          state: 'UT',
        }),
      };
    });
  };

  const handleSelectAddressSuggestion = (item: AddressSuggestion) => {
    suppressNextSuggestFetchRef.current = true;
    const nextZip = item.zipCode || zipCode.replace(/\D/g, '').slice(0, 5);
    const composed = composeServiceAddress({
      streetAddress: item.streetAddress,
      zipCode: nextZip,
      city: item.city,
      state: item.state,
    });
    const autoZone = matchTravelZone({
      address: composed,
      city: item.city,
      zipCode: nextZip,
    });

    onUpdateBookingDraft((prev) => ({
      ...prev,
      streetAddress: item.streetAddress,
      zipCode: nextZip,
      inferredCity: item.city || autoZone?.matchedCity || '',
      inferredState: item.state || 'UT',
      selectedZoneOption: autoZone
        ? resolveSelectorValueForCity(autoZone.matchedCity)
        : prev.selectedZoneOption,
      selectedAddressCoords: { lat: item.lat, lon: item.lon },
      address: composed,
    }));
    setShowSuggestions(false);
    setAddressSuggestions([]);
    setActiveSuggestionIndex(-1);
  };

  const initialTravelDisplay = useMemo(
    () => getInitialEstimateTravelDisplay(matchedTravelZone),
    [matchedTravelZone]
  );

  const estimatedInitialTotal = useMemo(
    () =>
      Number((loyaltyDiscounts.estimatedLaborAfterDiscounts + initialTravelDisplay.travelFee).toFixed(2)),
    [loyaltyDiscounts.estimatedLaborAfterDiscounts, initialTravelDisplay.travelFee]
  );

  const vehicleAlreadyInGarage = useMemo(
    () =>
      Boolean(
        isVehicleAlreadyInGarage(garageVehicles, {
          vin,
          year,
          make,
          model,
          engine,
        })
      ),
    [garageVehicles, vin, year, make, model, engine]
  );

  const saveVehicleToGarage = bookingDraft.saveVehicleToGarage ?? true;
  const setSaveVehicleToGarage = (checked: boolean) =>
    onUpdateBookingDraft({ saveVehicleToGarage: checked });

  const enteredVehicleSummary = useMemo(() => {
    const bits = [year.trim(), make.trim(), model.trim()].filter(Boolean);
    return bits.length >= 2 ? bits.join(' ') : '';
  }, [year, make, model]);

  const handleApplyReferralCode = async () => {
    setReferralError('');
    if (!isSignedIn) {
      setAppliedReferral(null);
      setReferralError(
        'Please sign in or create a free Driveway Rewards account to apply a referral code.'
      );
      return;
    }
    if (!referralCodeInput.trim()) {
      setReferralError('Enter a referral code (e.g. JD4829) to apply $5 off.');
      return;
    }
    setCheckingReferral(true);
    try {
      const result = await onLookupReferralCode(referralCodeInput);
      if (result.valid && result.code) {
        setAppliedReferral({
          code: result.code,
          ownerUid: result.ownerUid || '',
        });
        setReferralCodeInput(result.code);
        setReferralError('');
        onShowToast(`Referral code ${result.code} applied! $5 off your first oil change.`);
      } else {
        setAppliedReferral(null);
        setReferralError(
          result.error || 'That referral code was not found. You can still submit your booking.'
        );
      }
    } finally {
      setCheckingReferral(false);
    }
  };

  const numericMileage = parseMileageValue(mileageDisplay);
  const airFilterValue = ZERO_LABOR_ADDONS[0].value;
  const wiperValue = ZERO_LABOR_ADDONS[1].value;
  const airFilterSelected = selectedAddons.includes(airFilterValue);
  const wipersSelected = selectedAddons.includes(wiperValue);
  const mechanicProvidesOilAndFilter = isMechanicProvidingParts(partsOption);
  const mechanicProvidesAirFilter = airFilterSelected && airFilterSupply === 'mechanic';
  const mechanicProvidesWipers = wipersSelected && wiperSupply === 'mechanic';
  const anyMechanicProvidedParts =
    mechanicProvidesOilAndFilter || mechanicProvidesAirFilter || mechanicProvidesWipers;

  const handleTogglePreferOem = (checked: boolean) => {
    onUpdateBookingDraft((prev) => {
      if (checked) {
        return {
          ...prev,
          preferOemParts: true,
          oilBrandPref:
            prev.oilBrandPref === DEFAULT_BRAND_PREFERENCE ? OEM_OIL_OPTION : prev.oilBrandPref,
          oilFilterBrandPref: OEM_PART_OPTION,
          airFilterBrandPref:
            prev.selectedAddons.includes(airFilterValue) && prev.airFilterSupply === 'mechanic'
              ? OEM_PART_OPTION
              : prev.airFilterBrandPref,
          wiperBrandPref:
            prev.selectedAddons.includes(wiperValue) && prev.wiperSupply === 'mechanic'
              ? OEM_PART_OPTION
              : prev.wiperBrandPref,
        };
      }
      return {
        ...prev,
        preferOemParts: false,
        oilBrandPref:
          prev.oilBrandPref === OEM_OIL_OPTION ? DEFAULT_BRAND_PREFERENCE : prev.oilBrandPref,
        oilFilterBrandPref:
          prev.oilFilterBrandPref === OEM_PART_OPTION
            ? DEFAULT_BRAND_PREFERENCE
            : prev.oilFilterBrandPref,
        airFilterBrandPref:
          prev.airFilterBrandPref === OEM_PART_OPTION
            ? DEFAULT_BRAND_PREFERENCE
            : prev.airFilterBrandPref,
        wiperBrandPref:
          prev.wiperBrandPref === OEM_PART_OPTION
            ? DEFAULT_BRAND_PREFERENCE
            : prev.wiperBrandPref,
      };
    });
  };

  const smartSuggestions = useMemo(
    () =>
      computeSmartSuggestions({
        mileage: numericMileage,
        year,
        model,
        engine,
        packageType: selectedPackage,
        oilType,
        airFilterChecked: selectedAddons.includes(airFilterValue),
        wipersChecked: selectedAddons.includes(wiperValue),
        decodedSpecs,
      }),
    [
      numericMileage,
      year,
      model,
      engine,
      selectedPackage,
      oilType,
      selectedAddons,
      airFilterValue,
      wiperValue,
      decodedSpecs,
    ]
  );

  const applyDecodedSpecs = (specs: DecodedVinSpecs) => {
    onUpdateBookingDraft((prev) => ({
      ...prev,
      vin: specs.vin,
      year: specs.year || prev.year,
      make: specs.make || prev.make,
      model: specs.model || prev.model,
      engine: specs.engine || prev.engine,
      decodedSpecs: specs,
    }));
    lastAutoDecodedVinRef.current = specs.vin;
    setVinStatus(null);
    onShowToast(`Vehicle decoded: ${specs.year} ${specs.make} ${specs.model}`);
  };

  const decodeVin = async (rawVin: string) => {
    const clean = sanitizeVin(rawVin);
    setVin(clean);

    if (!clean) {
      setVinStatus({
        tone: 'error',
        message:
          'Enter your 17-character VIN above to auto-fill your vehicle specs, or enter Year/Make/Model below.',
      });
      return;
    }

    if (clean.length !== 17) {
      setVinStatus({
        tone: 'error',
        message: `VIN must be 17 characters (currently ${clean.length}/17). Note: VINs do not contain I, O, or Q.`,
      });
      return;
    }

    setVinDecoding(true);
    setVinStatus({
      tone: 'info',
      message: 'Looking up vehicle specs in official NHTSA database...',
    });

    try {
      const resp = await fetch(
        `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(clean)}?format=json`
      );
      if (!resp.ok) throw new Error('Network error reaching NHTSA');
      const data = (await resp.json()) as {
        Results?: Array<Record<string, string | undefined>>;
      };
      const res = data?.Results?.[0];

      if (!res || (!res.Make && !res.ModelYear)) {
        setVinStatus({
          tone: 'error',
          message:
            'Could not decode that VIN. Please enter your Year, Make, and Model manually below.',
        });
        setDecodedSpecs(null);
        return;
      }

      const decodedYear = (res.ModelYear || '').trim();
      const rawDecodedMake = (res.Make || '').trim();
      const decodedMake = findCanonicalVehicleMake(rawDecodedMake) || toTitleCase(rawDecodedMake);
      const baseModel = (res.Model || '').trim();
      const trim = (res.Trim || res.Series || '').trim();
      const modelCombined = [baseModel, trim].filter(Boolean).join(' ').trim();
      const engineStr = formatEngineFromNHTSA(res);

      applyDecodedSpecs({
        vin: clean,
        year: decodedYear,
        make: decodedMake,
        model: modelCombined,
        engine: engineStr,
        bodyClass: (res.BodyClass || '').trim(),
        driveType: (res.DriveType || '').trim(),
        fuelType: (res.FuelTypePrimary || '').trim(),
      });
    } catch {
      setVinStatus({
        tone: 'error',
        message:
          'Unable to reach NHTSA VIN service right now. Keep your 17-digit VIN entered and fill in Year, Make, and Model below.',
      });
    } finally {
      setVinDecoding(false);
    }
  };

  // Auto-decode when arriving from Home screen or Garage with a 17-char VIN not yet decoded
  useEffect(() => {
    const clean = sanitizeVin(vin);
    if (
      clean.length === 17 &&
      !decodedSpecs &&
      clean !== lastAutoDecodedVinRef.current &&
      !vinDecoding
    ) {
      lastAutoDecodedVinRef.current = clean;
      void decodeVin(clean);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vin, decodedSpecs]);

  const handleVinInputChange = (value: string) => {
    const clean = sanitizeVin(value);
    setVin(clean);
    if (clean.length === 17 && clean !== lastAutoDecodedVinRef.current) {
      void decodeVin(clean);
    }
  };

  const handleApplySuggestion = (suggestion: SmartSuggestion) => {
    switch (suggestion.actionType) {
      case 'diesel-oil':
        setOilType('Heavy-Duty / Diesel Synthetic');
        break;
      case 'full-service':
        onChangePackage('Full Service Package');
        break;
      case 'high-mileage-oil':
        setOilType('High-Mileage Full Synthetic');
        break;
      case 'air-filter':
        onUpdateBookingDraft((prev) => ({
          ...prev,
          selectedAddons: prev.selectedAddons.includes(airFilterValue)
            ? prev.selectedAddons
            : [...prev.selectedAddons, airFilterValue],
        }));
        break;
      case 'wipers':
        onUpdateBookingDraft((prev) => ({
          ...prev,
          selectedAddons: prev.selectedAddons.includes(wiperValue)
            ? prev.selectedAddons
            : [...prev.selectedAddons, wiperValue],
        }));
        break;
    }
    onShowToast(`Applied: ${suggestion.title}`);
  };

  const toggleAddon = (val: string) => {
    onUpdateBookingDraft((prev) => {
      const removing = prev.selectedAddons.includes(val);
      const nextAddons = removing
        ? prev.selectedAddons.filter((item) => item !== val)
        : [...prev.selectedAddons, val];
      return {
        ...prev,
        selectedAddons: nextAddons,
        airFilterBrandPref:
          !removing &&
          prev.preferOemParts &&
          val === airFilterValue &&
          prev.airFilterBrandPref === DEFAULT_BRAND_PREFERENCE
            ? OEM_PART_OPTION
            : prev.airFilterBrandPref,
        wiperBrandPref:
          !removing &&
          prev.preferOemParts &&
          val === wiperValue &&
          prev.wiperBrandPref === DEFAULT_BRAND_PREFERENCE
            ? OEM_PART_OPTION
            : prev.wiperBrandPref,
      };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!isSignedIn) {
      onShowToast(
        'Please create a free account or sign in below to submit your appointment request.',
        'info'
      );
      section5Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const cleanZip = zipCode.replace(/\D/g, '').slice(0, 5);
    const composedAddress = composeServiceAddress({
      streetAddress,
      zipCode: cleanZip,
      city: inferredCity,
      state: inferredState,
    });

    const validation = validateBookingSubmission({
      vin,
      year,
      make,
      model,
      engine,
      date: preferredDate,
      timeFrame: selectedSlot,
      customerName,
      phone,
      streetAddress,
      zipCode: cleanZip,
      address: composedAddress || address,
    });

    if (!validation.valid) {
      onShowToast(validation.error || 'Please check the required booking fields.', 'error');
      if (validation.fieldId) {
        const el = document.getElementById(validation.fieldId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      }
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      onShowToast(
        'Please enter a valid email address so we can send your quote and booking updates automatically.',
        'error'
      );
      const emailEl = document.getElementById('email');
      if (emailEl) {
        emailEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        emailEl.focus();
      }
      return;
    }

    if (!selectedSlot || !availableSlots.includes(selectedSlot)) {
      onShowToast(
        'That time slot is already confirmed for this date. Please pick an available hour.',
        'error'
      );
      return;
    }

    setSubmitting(true);
    setSubmittingLabel('Verifying Service Zone...');

    const zoneCheck = await verifyServiceAddress({
      streetAddress,
      zipCode: cleanZip,
      city: inferredCity,
      state: inferredState,
      selectedZoneOption,
    });
    setAddressCheckResult(zoneCheck);

    if (!zoneCheck.resolved) {
      setSubmitting(false);
      setSubmittingLabel('');
      onShowToast(
        'Please enter a valid 5-digit ZIP code or select your city/service zone so we can confirm your flat mobile travel fee.',
        'error'
      );
      const zipEl = document.getElementById('zipCode');
      if (zipEl) {
        zipEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        zipEl.focus();
      }
      return;
    }

    setSubmittingLabel('Submitting Request...');

    const travelBreakdown = calculateZoneTravelFee({
      zoneId: zoneCheck.zoneId,
      matchedCity: zoneCheck.matchedCity,
    });
    const now = Date.now();
    const draft: Omit<Appointment, 'id'> = {
      code: generateConfirmationCode(),
      customerUid: null,
      customerName: customerName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: (composedAddress || address).trim(),
      travelZoneId: travelBreakdown.zoneId,
      distanceFromBaseMiles: null,
      distanceMiles: null,
      freeRadiusMiles: 0,
      travelRatePerMile: 0,
      billableTravelMiles: 0,
      calculatedTravelFee: travelBreakdown.calculatedTravelFee,
      finalTravelFee: travelBreakdown.calculatedTravelFee,
      travelFeeWaived: false,
      isOutsideStandardRadius: travelBreakdown.isOutsideStandardRadius,
      date: preferredDate,
      timeFrame: selectedSlot,
      vin: sanitizeVin(vin),
      year: year.trim(),
      make: make.trim(),
      model: model.trim(),
      engine: engine.trim(),
      driveType: decodedSpecs?.driveType || '',
      fuelType: decodedSpecs?.fuelType || '',
      mileage: numericMileage,
      packageType: selectedPackage,
      laborPrice: estimateSummary.laborPrice,
      oilType,
      partsOption,
      airFilterSupply: airFilterSelected ? airFilterSupply : undefined,
      wiperSupply: wipersSelected ? wiperSupply : undefined,
      partBrandPreferences: formatPartBrandPreferences({
        partsOption,
        airFilterSelected,
        wipersSelected,
        airFilterSupply,
        wiperSupply,
        selections: {
          preferOem: preferOemParts,
          oilBrand: oilBrandPref,
          oilFilterBrand: oilFilterBrandPref,
          airFilterBrand: airFilterBrandPref,
          wiperBrand: wiperBrandPref,
        },
      }),
      addons: selectedAddons,
      notes: notes.trim(),
      notifySms: false,
      notifyEmail: true,
      partsQuote: null,
      totalQuote: null,
      mechanicNote: '',
      customerDeclineNote: '',
      status: 'Estimate Requested',
      quoteUpdatedAt: null,
      applyLoyaltyReward:
        applyLoyaltyReward && Boolean(loyaltyMember && loyaltyMember.availableRewards > 0),
      referralCodeUsed: isSignedIn && !isReturning ? appliedReferral?.code || '' : '',
      referrerUid: isSignedIn && !isReturning ? appliedReferral?.ownerUid || '' : '',
      loyaltyStampAwarded: false,
      referrerStampAwarded: false,
      loyaltyRewardRedeemed: false,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const saved = await onCreateAppointment(draft, {
        saveVehicleToGarage: Boolean(saveVehicleToGarage && !vehicleAlreadyInGarage),
      });
      setConfirmedAppt(saved);
      onClearGaragePrefill();
      onShowToast(`Request submitted! Confirmation code: ${saved.code}`);

      // Reset form cleanly (preserve loyalty member contact details for convenience)
      onResetBookingDraft(
        loyaltyMember
          ? {
              customerName: loyaltyMember.name,
              phone: loyaltyMember.phone,
              email: loyaltyMember.email,
            }
          : undefined
      );
      setVinStatus(null);
      lastAutoDecodedVinRef.current = '';
      setAddressCheckResult(null);
      setApplyLoyaltyReward(false);
      setReferralCodeInput('');
      setAppliedReferral(null);
      setReferralError('');
      setReturnedFromRewardsBanner(false);

      setTimeout(() => {
        confirmationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    } catch (err) {
      console.error('Appointment submission failed:', err);
      onShowToast(formatBookingSubmitError(err), 'error');
    } finally {
      setSubmitting(false);
      setSubmittingLabel('');
    }
  };

  const alertBtnText =
    browserNotifPermission === 'granted'
      ? 'Browser Notifications Enabled'
      : browserNotifPermission === 'denied'
        ? 'In-Page Quote Alerts Active'
        : 'Enable Browser Notifications';

  return (
    <section
      aria-label="Request an Estimate and Appointment"
      className="tab-panel-active py-10 sm:py-14 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto"
    >
      <div className="text-center max-w-2xl mx-auto mb-8">
        <p className="text-crimson font-bold text-xs tracking-wide">
          Book Now <span aria-hidden="true">·</span> Hourly Slots 8:00 AM – 5:00 PM
        </p>
        <h2 className="font-slab text-3xl sm:text-4xl font-extrabold text-navy mt-1.5 text-balance">
          Request an Estimate &amp; Appointment
        </h2>
        <p className="text-slate-600 mt-2 text-sm sm:text-base">
          Enter your 17-digit VIN (required for quotes) to auto-fill exact vehicle specs, choose
          your hourly driveway time slot, and get notified by email as soon as your quote is ready.
        </p>
      </div>

      {/* Confirmation Card */}
      {confirmedAppt && (
        <div
          ref={confirmationRef}
          className="scroll-mt-24 bg-white rounded-2xl p-6 sm:p-8 border-2 border-emerald-500 shadow-xl mb-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div className="flex items-center gap-4">
              <BrandLogo variant="light-surface" className="h-16 w-16 shrink-0" />
              <div>
                <p className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {confirmedAppt.source === 'cloud'
                      ? 'Request Sent · Live Quote Updates Active'
                      : 'Saved on This Device · Sign In Below to Send Live'}
                  </span>
                </p>
                <h3 className="font-slab text-2xl font-extrabold text-navy mt-0.5">
                  {confirmedAppt.source === 'cloud'
                    ? "We're Preparing Your Itemized Quote!"
                    : 'Estimate Request Saved!'}
                </h3>
                <p className="text-sm text-slate-600">
                  {confirmedAppt.source === 'cloud' ? (
                    <>
                      Save your code below. Once our mechanic prepares your itemized quote, you can{' '}
                      <strong>Confirm or Decline</strong> in My Appointments.
                    </>
                  ) : (
                    <>
                      Save your code below and sign in under My Account to sync this request to our
                      live mechanic queue, or send us a note through the Contact Form.
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="bg-navy text-white px-5 py-3 rounded-xl text-center shrink-0">
              <span className="block text-[10px] uppercase tracking-widest text-chrome">
                Confirmation Code
              </span>
              <span
                data-testid="confirm-code"
                className="font-mono text-xl font-bold tracking-wider text-crimson-light"
              >
                {confirmedAppt.code}
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5 py-5 text-sm text-slate-700">
            <div>
              <strong>Package:</strong> {confirmedAppt.packageType} ($
              {confirmedAppt.laborPrice.toFixed(2)} Labor)
            </div>
            <div>
              <strong>Vehicle:</strong> {confirmedAppt.year} {confirmedAppt.make}{' '}
              {confirmedAppt.model}
              {confirmedAppt.engine ? ` (${confirmedAppt.engine})` : ''}
            </div>
            <div>
              <strong>Requested Slot:</strong> {confirmedAppt.date} at{' '}
              <span className="text-crimson font-bold">{confirmedAppt.timeFrame}</span>
            </div>
            <div>
              <strong>Oil &amp; Parts:</strong> {confirmedAppt.oilType} ·{' '}
              {confirmedAppt.partsOption}
            </div>
            <div className="sm:col-span-2">
              <strong>Service Address:</strong> {confirmedAppt.address}
              {(() => {
                const t = resolveAppointmentTravelFields(confirmedAppt);
                return (
                  <span className="block text-xs text-slate-600 mt-0.5">
                    <strong>{t.zoneName}</strong> ·{' '}
                    {formatCustomerTravelLine({
                      finalTravelFee: t.finalTravelFee,
                      travelFeeWaived: t.travelFeeWaived,
                      zoneId: t.zoneId,
                      isCustomQuote: t.isCustomQuote,
                    })}
                  </span>
                );
              })()}
            </div>
            {confirmedAppt.isOutsideStandardRadius && (
              <div className="sm:col-span-2 bg-amber-50 border border-amber-300 text-amber-950 rounded-lg px-3.5 py-2.5 text-xs font-semibold">
                Out-of-Area Travel: Custom Flat Quote (Sent for your approval before locking slot).
              </div>
            )}
            {confirmedAppt.partBrandPreferences && (
              <div className="sm:col-span-2 text-navy bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                <strong>Part Brand Preferences</strong>{' '}
                <span className="text-slate-500">(preference only — not guaranteed):</span>{' '}
                {confirmedAppt.partBrandPreferences}
              </div>
            )}
            {confirmedAppt.addons.length > 0 && (
              <div className="sm:col-span-2 text-emerald-700 font-medium space-y-1">
                <div>
                  <strong>$0.00 FREE Labor Add-Ons:</strong>{' '}
                  {confirmedAppt.addons
                    .map((addon) => {
                      if (addon === ZERO_LABOR_ADDONS[0].value) {
                        return `Engine Air Filter (${
                          confirmedAppt.airFilterSupply === 'customer'
                            ? 'Customer Providing Part'
                            : 'Mechanic Quoting Part'
                        })`;
                      }
                      if (addon === ZERO_LABOR_ADDONS[1].value) {
                        return `Wiper Blades (${
                          confirmedAppt.wiperSupply === 'customer'
                            ? 'Customer Providing Blades'
                            : 'Mechanic Quoting Blades'
                        })`;
                      }
                      return addon;
                    })
                    .join(' · ')}
                </div>
              </div>
            )}
            {confirmedAppt.applyLoyaltyReward && (
              <div className="sm:col-span-2 bg-amber-50 border border-amber-300 text-amber-950 rounded-lg px-3 py-2 text-xs font-bold">
                Driveway Rewards Applied: -$35.00 Labor Credit (Free Basic Service Labor or $35 off
                Full Service)
              </div>
            )}
            {confirmedAppt.referralCodeUsed && (
              <div className="sm:col-span-2 bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-lg px-3 py-2 text-xs font-bold">
                Referral Code Applied ({confirmedAppt.referralCodeUsed}): -$5.00 off your first oil
                change
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => onSwitchTab('account')}
              className="btn-enamel-red flex-1 sm:flex-none inline-flex items-center justify-center gap-2 font-bold text-sm px-6 py-3 rounded-xl"
            >
              <span>View in My Account</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onRequestBrowserAlerts}
              className="btn-enamel-navy flex-1 sm:flex-none inline-flex items-center justify-center gap-2 font-semibold text-sm px-5 py-3 rounded-xl"
            >
              <Bell className="w-4 h-4 text-crimson-light" aria-hidden="true" />
              <span>{alertBtnText}</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('contact')}
              className="btn-chrome-outline inline-flex items-center justify-center font-bold text-sm px-4 py-3 rounded-xl"
            >
              Contact Form
            </button>
          </div>
        </div>
      )}

      {/* Booking Form */}
      <form
        onSubmit={handleSubmit}
        className="card-chrome-enamel rounded-2xl p-6 sm:p-8 space-y-8"
      >
        {/* Live Estimate Summary Banner */}
        <div className="card-navy-enamel text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-condensed uppercase tracking-[0.14em] text-xs font-bold text-crimson-light">
              Live Estimate Summary
            </p>
            <p className="text-sm sm:text-base font-bold text-white">
              {estimateSummary.labelText}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-chrome-light">
              <span>
                Add-On Labor: <strong className="text-emerald-300">$0.00 FREE</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Oil &amp; Parts: <strong className="text-white">{estimateSummary.partsBadge}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Travel Zone:{' '}
                <strong
                  className={
                    initialTravelDisplay.tier === 'zone-1'
                      ? 'text-emerald-300'
                      : initialTravelDisplay.tier === 'zone-3'
                        ? 'text-amber-300'
                        : 'text-white'
                  }
                >
                  {initialTravelDisplay.tier === 'unknown'
                    ? 'Zone 1 $0 · Zone 2 +$20 · Zone 3 Custom Quote'
                    : initialTravelDisplay.lineItemText}
                </strong>
              </span>
            </div>
            <p className="text-xs text-emerald-300 font-medium">{estimateSummary.addonsText}</p>
            {loyaltyDiscounts.rewardDiscount > 0 && (
              <p className="text-xs font-extrabold text-amber-300">
                Driveway Rewards Credit Applied: -${loyaltyDiscounts.rewardDiscount.toFixed(2)} Labor
              </p>
            )}
            {loyaltyDiscounts.referralDiscount > 0 && appliedReferral && (
              <p className="text-xs font-extrabold text-emerald-300">
                Referral Discount ({appliedReferral.code}): -$
                {loyaltyDiscounts.referralDiscount.toFixed(2)} off first service
              </p>
            )}
          </div>
          <div className="text-left md:text-right shrink-0">
            <div className="flex items-baseline md:justify-end gap-1.5">
              {loyaltyDiscounts.totalDiscount > 0 && (
                <span className="font-slab text-base font-bold text-slate-400 line-through tabular-nums">
                  ${(estimateSummary.laborPrice + initialTravelDisplay.travelFee).toFixed(2)}
                </span>
              )}
              <span
                data-testid="booking-summary-labor"
                className="font-slab text-2xl sm:text-3xl font-black text-white tabular-nums"
              >
                ${estimatedInitialTotal.toFixed(2)}
              </span>
              <span className="text-xs font-bold text-chrome">
                {initialTravelDisplay.isCustomQuote
                  ? '+ Custom Travel'
                  : initialTravelDisplay.travelFee > 0
                    ? 'Est. Labor + Flat Travel'
                    : 'Est. Labor & Travel'}
              </span>
            </div>
            <span className="block text-[11px] text-chrome mt-0.5 max-w-xs md:ml-auto">
              {estimateSummary.partsNote}
            </span>
          </div>
        </div>

        {/* 1. Vehicle Info, Required VIN Decoder & Mileage */}
        <div>
          <h3 className="font-slab text-lg font-bold text-navy mb-4 pb-2 border-b border-slate-200">
            1. Vehicle Details, Required VIN &amp; Mileage
          </h3>

          {/* Quick Autofill from My Garage (Signed-in customers with saved vehicles) */}
          {isSignedIn && garageVehicles.length > 0 && (
            <div
              data-testid="booking-garage-picker"
              className="mb-5 rounded-xl bg-navy/5 border border-navy/15 p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-navy flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-crimson" aria-hidden="true" />
                  <span>Quick Fill from My Garage</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  Tap a saved vehicle to autofill everything, then update mileage
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {garageVehicles.map((v) => {
                  const isActivePrefill = garagePrefillVehicle?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectGarageVehicle(v)}
                      className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                        isActivePrefill
                          ? 'bg-navy text-white border-navy shadow-sm'
                          : 'bg-white hover:bg-offwhite text-navy border-slate-300'
                      }`}
                    >
                      {v.nickname ? `${v.nickname} · ` : ''}
                      {v.year} {v.make} {v.model}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mileage Update Prompt when launched from My Garage */}
          {garagePrefillVehicle && (
            <div
              role="status"
              data-testid="garage-mileage-prompt"
              className="mb-5 rounded-xl bg-amber-50 border-2 border-amber-400 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-amber-950"
            >
              <div className="flex items-start sm:items-center gap-2.5">
                <Gauge className="w-5 h-5 text-crimson shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                <p className="font-semibold">
                  <strong>
                    Autofilled from My Garage ({garagePrefillVehicle.year}{' '}
                    {garagePrefillVehicle.make} {garagePrefillVehicle.model})!
                  </strong>{' '}
                  Please update your <strong>Current Mileage</strong> below, confirm your date &amp;
                  time, and hit Submit.
                </p>
              </div>
              <button
                type="button"
                onClick={onClearGaragePrefill}
                className="text-xs font-bold text-amber-900 hover:text-crimson shrink-0 self-end sm:self-center"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Entry Mode Selector: VIN Priority vs Year/Make/Model */}
          <div className="mb-5">
            <div
              role="tablist"
              aria-label="Vehicle quote lookup method"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={vehicleEntryMode === 'vin'}
                onClick={() => setVehicleEntryMode('vin')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap ${
                  vehicleEntryMode === 'vin'
                    ? 'bg-crimson text-white shadow-sm'
                    : 'text-slate-700 hover:text-navy hover:bg-white/80'
                }`}
              >
                <ScanLine className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>17-Digit VIN</span>
                <span
                  className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded font-black shrink-0 ${
                    vehicleEntryMode === 'vin'
                      ? 'bg-white/20 text-white'
                      : 'bg-crimson/10 text-crimson'
                  }`}
                >
                  Priority
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={vehicleEntryMode === 'manual'}
                onClick={() => setVehicleEntryMode('manual')}
                className={`flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 py-2.5 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-extrabold transition-all ${
                  vehicleEntryMode === 'manual'
                    ? 'bg-navy text-white shadow-sm'
                    : 'text-slate-700 hover:text-navy hover:bg-white/80'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Car className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Year, Make &amp; Model</span>
                </span>
                <span
                  className={`text-[10px] font-bold whitespace-nowrap ${
                    vehicleEntryMode === 'manual' ? 'text-amber-300' : 'text-slate-500'
                  }`}
                >
                  (VIN required to submit)
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-5">
            {/* Required 17-Digit VIN Decoder Box (Top in VIN Priority mode, right below Make/Model in Manual mode) */}
            <div
              className={`rounded-xl p-4 sm:p-5 border-2 transition-colors ${
                vehicleEntryMode === 'manual' ? 'order-2' : 'order-1'
              } ${
                isValidVin(vin)
                  ? 'bg-emerald-50/50 border-emerald-300'
                  : 'bg-slate-50 border-crimson/35'
              }`}
            >
              {vehicleEntryMode === 'manual' && !isValidVin(vin) && (
                <div className="mb-3 rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertCircle
                    className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="font-semibold leading-snug">
                    <strong>VIN Required to Submit Quote:</strong> Even when starting with Year,
                    Make &amp; Model, a valid 17-character VIN must be entered below before you can
                    submit your quote request so we verify exact oil capacity and OEM filter
                    fitment.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="vehicleVin"
                  className="text-sm font-bold text-navy flex items-center gap-2"
                >
                  <ScanLine className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                  <span>
                    17-Digit VIN <span className="text-crimson">*</span>{' '}
                    <span className="text-slate-600 font-semibold text-xs">
                      (Required for Quote — Auto-Fills Engine &amp; Filter Specs)
                    </span>
                  </span>
                </label>
                <span
                  className={`text-xs font-mono font-bold tabular-nums ${
                    isValidVin(vin) ? 'text-emerald-700' : 'text-crimson'
                  }`}
                >
                  {vin.length}/17 {isValidVin(vin) ? '✓' : 'required'}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="vehicleVin"
                  name="vehicleVin"
                  type="text"
                  required
                  maxLength={17}
                  autoComplete="off"
                  spellCheck={false}
                  value={vin}
                  onChange={(e) => handleVinInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void decodeVin(vin);
                    }
                  }}
                  placeholder="Enter 17-digit VIN (lower windshield, door jamb, or insurance card)"
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-mono uppercase tracking-wider focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                />
                <button
                  type="button"
                  disabled={vinDecoding}
                  onClick={() => void decodeVin(vin)}
                  className="inline-flex items-center justify-center gap-2 bg-navy hover:bg-navy-light disabled:opacity-60 text-white font-bold text-sm px-5 py-2.5 rounded-xl shadow-sm transition-colors whitespace-nowrap"
                >
                  <Search className="w-4 h-4 text-crimson-light" aria-hidden="true" />
                  <span>{vinDecoding ? 'Decoding...' : 'Decode VIN'}</span>
                </button>
              </div>

              {vinStatus && (
                <div
                  className={`mt-3 text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
                    vinStatus.tone === 'error'
                      ? 'bg-red-50 text-crimson border-red-200'
                      : vinStatus.tone === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-blue-50 text-navy border-blue-200'
                  }`}
                >
                  {vinStatus.message}
                </div>
              )}

              {decodedSpecs && (
                <div className="mt-3 bg-white border border-emerald-300 rounded-xl p-3.5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="font-slab font-bold text-sm text-navy">
                        {decodedSpecs.year} {decodedSpecs.make} {decodedSpecs.model} — Verified Specs
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setVin('');
                        setDecodedSpecs(null);
                        setVinStatus(null);
                        lastAutoDecodedVinRef.current = '';
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-crimson"
                    >
                      Clear VIN
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 mt-2">
                    {[
                      decodedSpecs.engine && `Engine: ${decodedSpecs.engine}`,
                      decodedSpecs.driveType && `Drivetrain: ${decodedSpecs.driveType}`,
                      decodedSpecs.bodyClass && `Body: ${decodedSpecs.bodyClass}`,
                      decodedSpecs.fuelType && `Fuel: ${decodedSpecs.fuelType}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}
            </div>

            {/* Year / Make / Model / Engine / Mileage */}
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-start ${
                vehicleEntryMode === 'manual' ? 'order-1' : 'order-2'
              }`}
            >
              <div className="lg:col-span-2">
                <label
                  htmlFor="vehicleYear"
                  className="block text-sm font-semibold text-slate-700 mb-1"
                >
                  Year *
                </label>
                <input
                  id="vehicleYear"
                  name="vehicleYear"
                  type="number"
                  min={1960}
                  max={2028}
                  required
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2020"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none tabular-nums"
                />
              </div>

              <VehicleMakeField
                id="vehicleMake"
                customInputId="vehicleMakeCustom"
                label="Make"
                customLabel="Specify Make"
                required
                value={make}
                onChange={setMake}
                wrapperClassName="lg:col-span-3"
                labelClassName="block text-sm font-semibold text-slate-700 mb-1"
                selectClassName="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                inputClassName="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />

              <div className="lg:col-span-3">
                <label
                  htmlFor="vehicleModel"
                  className="block text-sm font-semibold text-slate-700 mb-1"
                >
                  Model *
                </label>
                <input
                  id="vehicleModel"
                  name="vehicleModel"
                  type="text"
                  required
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="CR-V EX"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="vehicleEngine"
                  className="block text-sm font-semibold text-slate-700 mb-1"
                >
                  Engine *
                </label>
                <input
                  id="vehicleEngine"
                  name="vehicleEngine"
                  type="text"
                  required
                  value={engine}
                  onChange={(e) => setEngine(e.target.value)}
                  placeholder="e.g. 1.5L I4 Gas"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                />
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="vehicleMileage"
                  className="block text-sm font-semibold text-slate-700 mb-1"
                >
                  {garagePrefillVehicle ? (
                    <span className="text-crimson font-extrabold">Update Mileage *</span>
                  ) : (
                    <>
                      Mileage <span className="text-slate-400 font-normal">(Opt.)</span>
                    </>
                  )}
                </label>
                <div className="relative">
                  <input
                    ref={mileageInputRef}
                    id="vehicleMileage"
                    name="vehicleMileage"
                    type="text"
                    inputMode="numeric"
                    required={Boolean(garagePrefillVehicle)}
                    value={mileageDisplay}
                    onChange={(e) => {
                      const num = parseMileageValue(e.target.value);
                      setMileageDisplay(num > 0 ? formatNumberWithCommas(num) : '');
                    }}
                    placeholder="e.g. 78,500"
                    className={`w-full rounded-xl border bg-white pl-3.5 pr-9 py-2.5 text-sm font-semibold text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none tabular-nums ${
                      garagePrefillVehicle
                        ? 'border-amber-500 ring-2 ring-amber-300/70'
                        : 'border-slate-300'
                    }`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    mi
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Smart Recommendations + Package, Oil & Free-Labor Add-Ons */}
        <div>
          <h3 className="font-slab text-lg font-bold text-navy mb-4 pb-2 border-b border-slate-200">
            2. Service Package, Oil Type &amp; Free-Labor Add-Ons
          </h3>

          {smartSuggestions.length > 0 && (
            <div className="mb-5 rounded-2xl border border-navy/20 bg-slate-50 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5">
                  <Wrench className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                  <div>
                    <h4 className="font-slab font-extrabold text-sm sm:text-base text-navy leading-tight">
                      Smart Mechanic Recommendations
                    </h4>
                    <p className="text-xs text-slate-600">
                      Tailored for{' '}
                      {[
                        decodedSpecs
                          ? `${decodedSpecs.year} ${decodedSpecs.make} ${decodedSpecs.model}`
                          : year
                            ? `${year} Vehicle`
                            : '',
                        numericMileage > 0 ? `${formatNumberWithCommas(numericMileage)} mi` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}{' '}
                      — optional 1-click apply
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-500">No pressure</span>
              </div>

              <div className="space-y-2.5">
                {smartSuggestions.map((s) => (
                  <div
                    key={s.id}
                    className="bg-white rounded-xl p-3.5 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold">
                        <span className={s.badgeTone}>{s.badge}</span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-bold text-navy text-xs sm:text-sm">{s.title}</span>
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
                    </div>
                    <div className="shrink-0">
                      {s.applied ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 px-3 py-1.5">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{s.appliedLabel}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleApplySuggestion(s)}
                          className="w-full sm:w-auto bg-navy hover:bg-crimson text-white font-bold text-xs px-4 py-2 rounded-lg transition-colors whitespace-nowrap"
                        >
                          {s.actionLabel}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Package Radio Cards */}
          <fieldset className="mb-5">
            <legend className="block text-sm font-semibold text-slate-700 mb-2">
              Choose Service Package *
            </legend>
            <div className="grid sm:grid-cols-2 gap-3.5">
              <label
                className={`relative flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  selectedPackage === 'Full Service Package'
                    ? 'border-crimson bg-crimson/5'
                    : 'border-slate-200 bg-offwhite hover:border-crimson/50'
                }`}
              >
                <input
                  type="radio"
                  name="packageType"
                  value="Full Service Package"
                  checked={selectedPackage === 'Full Service Package'}
                  onChange={() => onChangePackage('Full Service Package')}
                  className="mt-1 w-4 h-4 accent-crimson"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-slab font-bold text-navy text-sm sm:text-base">
                      Full Service Package
                    </span>
                    <span className="font-slab font-extrabold text-crimson text-sm sm:text-base tabular-nums">
                      $50.00
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-crimson mt-0.5">Most Popular</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Labor/Travel + Coolant, Trans (w/ dipstick), Power Steering, Wiper,
                    Diff/Transfer Case top-offs, tire pressure, battery check &amp; FREE wiper/air
                    filter labor.
                  </p>
                </div>
              </label>

              <label
                className={`relative flex items-start gap-3 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                  selectedPackage === 'Basic Service'
                    ? 'border-navy bg-navy/5'
                    : 'border-slate-200 bg-offwhite hover:border-navy/50'
                }`}
              >
                <input
                  type="radio"
                  name="packageType"
                  value="Basic Service"
                  checked={selectedPackage === 'Basic Service'}
                  onChange={() => onChangePackage('Basic Service')}
                  className="mt-1 w-4 h-4 accent-navy"
                />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-slab font-bold text-navy text-sm sm:text-base">
                      Basic Service
                    </span>
                    <span className="font-slab font-extrabold text-navy text-sm sm:text-base tabular-nums">
                      $35.00
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 mt-0.5">Essential</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Labor/Travel + Driveway oil &amp; filter change, tire pressure adjustments,
                    battery check &amp; FREE wiper/air filter labor.
                  </p>
                </div>
              </label>
            </div>
          </fieldset>

          {/* Oil Type & Parts Option */}
          <div className="grid sm:grid-cols-2 gap-4 mb-5">
            <div>
              <label htmlFor="oilType" className="block text-sm font-semibold text-slate-700 mb-1">
                Preferred Oil Type *
              </label>
              <select
                id="oilType"
                value={oilType}
                onChange={(e) => setOilType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm bg-white focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              >
                {OIL_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="partsOption"
                className="block text-sm font-semibold text-slate-700 mb-1"
              >
                Oil &amp; Filter Parts Preference *
              </label>
              <select
                id="partsOption"
                value={partsOption}
                onChange={(e) => setPartsOption(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm bg-white focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              >
                {PARTS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Zero-Labor Add-Ons with Per-Add-On Part Supply Selection */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
              <span className="text-sm font-semibold text-slate-700">
                Included Zero-Labor Add-Ons{' '}
                <span className="text-emerald-700 font-bold">($0.00 FREE Install Labor)</span>
              </span>
              <span className="text-xs text-slate-500">
                Parts not included — choose per add-on if you&apos;re supplying your own or want a quote
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 items-start">
              {ZERO_LABOR_ADDONS.map((addon) => {
                const checked = selectedAddons.includes(addon.value);
                const isAir = addon.id === 'addonAirFilter';
                const supplyValue = isAir ? airFilterSupply : wiperSupply;
                const setSupply = isAir ? setAirFilterSupply : setWiperSupply;
                const partNoun = isAir ? 'Engine Air Filter' : 'Wiper Blades';
                const shortNoun = isAir ? 'air filter' : 'wiper blades';
                const radioName = isAir ? 'airFilterSupplyOption' : 'wiperSupplyOption';

                return (
                  <div
                    key={addon.id}
                    className={`rounded-xl border transition-colors ${
                      checked
                        ? 'border-emerald-600 bg-emerald-50/80'
                        : 'border-emerald-200 hover:border-emerald-500 bg-emerald-50/35'
                    }`}
                  >
                    <label className="flex items-start gap-3 p-3.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAddon(addon.value)}
                        className="mt-0.5 w-4 h-4 accent-emerald-600 rounded"
                      />
                      <div className="text-sm">
                        <span className="font-bold text-navy block">{addon.title}</span>
                        <span className="text-xs font-bold text-emerald-700 block">
                          {addon.subtitle}
                        </span>
                        <span className="text-[11px] text-slate-500">{addon.helper}</span>
                      </div>
                    </label>

                    {checked && (
                      <fieldset
                        data-testid={isAir ? 'air-filter-supply-prompt' : 'wiper-supply-prompt'}
                        className="mx-3.5 mb-3.5 pt-3 border-t border-emerald-200 space-y-2"
                      >
                        <legend className="text-xs font-extrabold text-navy mb-1.5">
                          Are you providing your own {partNoun}? *
                        </legend>
                        <label
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            supplyValue === 'mechanic'
                              ? 'bg-white border-navy text-navy font-bold shadow-xs'
                              : 'bg-white/70 border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name={radioName}
                            value="mechanic"
                            checked={supplyValue === 'mechanic'}
                            onChange={() => setSupply('mechanic')}
                            className="w-3.5 h-3.5 accent-navy"
                          />
                          <span>Mechanic provides &amp; quotes {shortNoun}</span>
                        </label>
                        <label
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            supplyValue === 'customer'
                              ? 'bg-white border-emerald-600 text-emerald-900 font-bold shadow-xs'
                              : 'bg-white/70 border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name={radioName}
                            value="customer"
                            checked={supplyValue === 'customer'}
                            onChange={() => setSupply('customer')}
                            className="w-3.5 h-3.5 accent-emerald-600"
                          />
                          <span>I&apos;m providing my own {shortNoun} ($0.00 parts)</span>
                        </label>
                      </fieldset>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Conditional Part Brand & OEM Preferences (Shown whenever Mechanic Provides Oil/Filter OR Any Add-On Part) */}
          {anyMechanicProvidedParts && (
            <div
              data-testid="brand-preferences-section"
              className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/90 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <h4 className="font-slab font-bold text-sm sm:text-base text-navy">
                    Part Brand &amp; OEM Preferences{' '}
                    <span className="text-slate-500 font-normal text-xs">(Optional)</span>
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    <strong className="text-amber-900">Preference only — not guaranteed.</strong>{' '}
                    Final brand and OEM availability depends on local parts supply for your vehicle
                    and will be confirmed in your itemized quote.
                  </p>
                </div>
              </div>

              {/* OEM Parts Preference Option */}
              <label className="flex items-start gap-3 p-3.5 rounded-xl border border-navy/20 bg-white cursor-pointer hover:border-navy/50 transition-colors">
                <input
                  id="preferOemParts"
                  type="checkbox"
                  checked={preferOemParts}
                  onChange={(e) => handleTogglePreferOem(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-navy rounded"
                />
                <div className="text-xs sm:text-sm">
                  <span className="font-bold text-navy block">
                    Prefer OEM / Factory Genuine Parts (where available)
                  </span>
                  <span className="text-xs text-slate-500">
                    Requests factory OEM{' '}
                    {[
                      mechanicProvidesOilAndFilter ? 'oil filter' : '',
                      mechanicProvidesAirFilter ? 'air filter' : '',
                      mechanicProvidesWipers ? 'wiper blades' : '',
                    ]
                      .filter(Boolean)
                      .join(', ')}{' '}
                    when available locally — OEM parts may carry higher parts pricing and are quoted
                    before you confirm.
                  </span>
                </div>
              </label>

              {/* Top Brand Dropdowns (Only for parts mechanic is providing) */}
              <div className="grid sm:grid-cols-2 gap-4">
                {mechanicProvidesOilAndFilter && (
                  <div>
                    <label
                      htmlFor="oilBrandPref"
                      className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1"
                    >
                      Preferred Motor Oil Brand
                    </label>
                    <select
                      id="oilBrandPref"
                      value={oilBrandPref}
                      onChange={(e) => setOilBrandPref(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    >
                      {OIL_BRAND_OPTIONS.map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {mechanicProvidesOilAndFilter && (
                  <div>
                    <label
                      htmlFor="oilFilterBrandPref"
                      className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1"
                    >
                      Preferred Oil Filter Brand
                    </label>
                    <select
                      id="oilFilterBrandPref"
                      value={oilFilterBrandPref}
                      onChange={(e) => setOilFilterBrandPref(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    >
                      {OIL_FILTER_BRAND_OPTIONS.map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {mechanicProvidesAirFilter && (
                  <div>
                    <label
                      htmlFor="airFilterBrandPref"
                      className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1"
                    >
                      Preferred Engine Air Filter Brand
                    </label>
                    <select
                      id="airFilterBrandPref"
                      value={airFilterBrandPref}
                      onChange={(e) => setAirFilterBrandPref(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    >
                      {AIR_FILTER_BRAND_OPTIONS.map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {mechanicProvidesWipers && (
                  <div>
                    <label
                      htmlFor="wiperBrandPref"
                      className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1"
                    >
                      Preferred Wiper Blade Brand
                    </label>
                    <select
                      id="wiperBrandPref"
                      value={wiperBrandPref}
                      onChange={(e) => setWiperBrandPref(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    >
                      {WIPER_BLADE_BRAND_OPTIONS.map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 3. Date & Hourly Arrival Slots (8 AM – 5 PM) */}
        <div>
          <h3 className="font-slab text-lg font-bold text-navy mb-4 pb-2 border-b border-slate-200">
            3. Preferred Date &amp; Hourly Arrival Time (8:00 AM – 5:00 PM)
          </h3>
          <div className="grid sm:grid-cols-12 gap-5 items-start">
            <div className="sm:col-span-4">
              <label
                htmlFor="preferredDate"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                Preferred Date *
              </label>
              <input
                id="preferredDate"
                type="date"
                required
                min={getTodayDateString()}
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none tabular-nums"
              />
              <p className="text-xs text-slate-500 mt-2">
                Selected Slot:{' '}
                <strong className="text-crimson">{selectedSlot || 'Fully Booked'}</strong>
              </p>
            </div>

            <div className="sm:col-span-8">
              <span className="block text-sm font-semibold text-slate-700 mb-1.5">
                Select Hourly Time Frame (Every Hour 8:00 AM – 5:00 PM) *
              </span>

              {availableSlots.length === 0 ? (
                <div className="bg-red-50 border border-red-200 text-crimson rounded-xl p-4 text-xs sm:text-sm font-semibold">
                  All 8:00 AM – 5:00 PM appointments are confirmed for {preferredDate}. Please
                  select another date.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                  {availableSlots.map((slot) => {
                    const isSelected = slot === selectedSlot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-xl border px-2.5 py-2.5 text-xs sm:text-sm text-center transition-colors tabular-nums ${
                          isSelected
                            ? 'bg-crimson text-white border-crimson shadow font-extrabold'
                            : 'bg-offwhite hover:bg-navy/5 text-navy border-slate-300 hover:border-navy font-semibold'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              )}

              {bookedCountForDate > 0 && availableSlots.length > 0 && (
                <p className="text-xs text-slate-500 mt-2">
                  {availableSlots.length} open time slot{availableSlots.length === 1 ? '' : 's'}{' '}
                  shown for {preferredDate} (confirmed appointments are removed automatically).
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 4. Contact Info, Driveway Address & Alerts */}
        <div>
          <h3 className="font-slab text-lg font-bold text-navy mb-4 pb-2 border-b border-slate-200">
            4. Your Contact Info, Service Address &amp; Quote Alerts
          </h3>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="customerName"
                className="block text-sm font-semibold text-slate-700 mb-1"
              >
                Full Name *
              </label>
              <input
                id="customerName"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Jordan Miller"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
            </div>

            <div>
              <label htmlFor="phone" className="block text-sm font-semibold text-slate-700 mb-1">
                Mobile Phone Number *
              </label>
              <input
                id="phone"
                type="tel"
                required
                minLength={7}
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(385) 555-0199"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-slate-700 mb-1">
                Email Address *
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@example.com"
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Quotes, confirmations, and service updates are emailed here automatically.
              </p>
            </div>

            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="block text-sm font-bold text-navy">
                  Service Driveway or Workplace Address
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchTab('service-area')}
                  className="text-xs font-bold text-crimson hover:underline"
                >
                  View Service Zones &amp; Cities
                </button>
              </div>

              <div className="grid sm:grid-cols-12 gap-3 items-start">
                {/* Street Address with Live Autocomplete Quick-Fill */}
                <div ref={addressComboRef} className="sm:col-span-5 relative">
                  <label
                    htmlFor="streetAddress"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Street Address *
                  </label>
                  <div className="relative">
                    <input
                      id="streetAddress"
                      type="text"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={showSuggestions && addressSuggestions.length > 0}
                      aria-controls="address-suggestions-listbox"
                      aria-activedescendant={
                        activeSuggestionIndex >= 0
                          ? addressSuggestions[activeSuggestionIndex]?.id
                          : undefined
                      }
                      autoComplete="street-address"
                      required
                      minLength={3}
                      maxLength={180}
                      value={streetAddress}
                      onFocus={() => {
                        if (addressSuggestions.length > 0) setShowSuggestions(true);
                      }}
                      onChange={(e) => handleStreetAddressChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (!showSuggestions || addressSuggestions.length === 0) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setActiveSuggestionIndex((prev) =>
                            prev < addressSuggestions.length - 1 ? prev + 1 : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setActiveSuggestionIndex((prev) =>
                            prev > 0 ? prev - 1 : addressSuggestions.length - 1
                          );
                        } else if (e.key === 'Enter' && activeSuggestionIndex >= 0) {
                          e.preventDefault();
                          handleSelectAddressSuggestion(addressSuggestions[activeSuggestionIndex]);
                        } else if (e.key === 'Escape') {
                          setShowSuggestions(false);
                          setActiveSuggestionIndex(-1);
                        }
                      }}
                      placeholder="e.g. 13400 S 5600 W"
                      className="w-full rounded-xl border border-slate-300 pl-4 pr-10 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                      {loadingSuggestions ? (
                        <Loader2 className="w-4 h-4 animate-spin text-navy" aria-hidden="true" />
                      ) : (
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                  </div>

                  {showSuggestions && addressSuggestions.length > 0 && (
                    <ul
                      id="address-suggestions-listbox"
                      role="listbox"
                      aria-label="Matching street addresses"
                      data-testid="address-autocomplete-dropdown"
                      className="absolute z-40 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-64 overflow-y-auto divide-y divide-slate-100"
                    >
                      {addressSuggestions.map((item, idx) => {
                        const isActive = idx === activeSuggestionIndex;
                        return (
                          <li
                            key={item.id}
                            id={item.id}
                            role="option"
                            aria-selected={isActive}
                            onMouseEnter={() => setActiveSuggestionIndex(idx)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectAddressSuggestion(item);
                            }}
                            className={`px-3.5 py-2.5 cursor-pointer flex items-start gap-2.5 transition-colors ${
                              isActive ? 'bg-navy/5 text-navy' : 'hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <MapPin
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                isActive ? 'text-crimson' : 'text-slate-400'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-navy truncate">{item.label}</p>
                              {item.secondaryLabel && (
                                <p className="text-xs text-slate-500 truncate">
                                  {item.secondaryLabel}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* City / Flat Service Zone Selector */}
                <div className="sm:col-span-4">
                  <label
                    htmlFor="serviceZoneCity"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    City / Service Zone
                  </label>
                  <select
                    id="serviceZoneCity"
                    value={selectedZoneOption}
                    onChange={(e) => handleZoneOptionChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                  >
                    <option value="">Auto-match from ZIP / Address</option>
                    {ALL_CITY_SELECTOR_GROUPS.map((group) => (
                      <optgroup key={group.zoneId} label={group.label}>
                        {group.cities.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value={OTHER_ZONE_3_OPTION}>
                      Other City (Zone 3 — Custom Flat Quote)
                    </option>
                  </select>
                </div>

                {/* Separate 5-Digit ZIP Code */}
                <div className="sm:col-span-3">
                  <label
                    htmlFor="zipCode"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    ZIP Code *
                  </label>
                  <input
                    id="zipCode"
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    required
                    maxLength={5}
                    value={zipCode}
                    onChange={(e) => handleZipCodeChange(e.target.value)}
                    placeholder="e.g. 84096"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold tabular-nums tracking-wide focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500 mt-1.5">
                Enter your street &amp; 5-digit ZIP or pick your city above to auto-match your flat
                service zone: <strong>Zone 1 Core Valley ($0 included)</strong> ·{' '}
                <strong>Zone 2 Extended Valley (+$20 flat)</strong> ·{' '}
                <strong>Zone 3 Out-of-Area (Custom Flat Quote)</strong>.
              </p>
            </div>
          </div>

          {addressCheckResult && (
            <div className="mt-3" role="status" aria-live="polite" data-testid="address-distance-status">
              {!addressCheckResult.resolved ? (
                <div className="rounded-xl p-3.5 text-xs sm:text-sm bg-amber-50 border border-amber-300 text-amber-950 font-medium">
                  {addressCheckResult.error}
                </div>
              ) : initialTravelDisplay.tier === 'zone-1' ? (
                <div className="rounded-xl p-3.5 text-xs sm:text-sm bg-emerald-50 border border-emerald-400 text-emerald-950 flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-bold text-emerald-900">
                      {initialTravelDisplay.lineItemText}
                    </p>
                    <p className="text-xs text-emerald-800">
                      Matched: <strong>{addressCheckResult.matchedLabel}</strong> —{' '}
                      {initialTravelDisplay.zoneName}.
                    </p>
                  </div>
                </div>
              ) : initialTravelDisplay.tier === 'zone-2' ? (
                <div className="rounded-xl p-3.5 text-xs sm:text-sm bg-blue-50 border border-navy/30 text-navy flex items-center gap-2.5">
                  <MapPin className="w-5 h-5 text-navy shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-bold text-navy">
                      {initialTravelDisplay.lineItemText}
                    </p>
                    <p className="text-xs text-slate-700">
                      Matched: <strong>{addressCheckResult.matchedLabel}</strong> —{' '}
                      {initialTravelDisplay.zoneName}.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl p-4 text-xs sm:text-sm bg-amber-50 border border-amber-400 text-amber-950 flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-slab font-extrabold text-amber-950">
                      {initialTravelDisplay.zoneName}
                    </p>
                    <p className="text-xs text-amber-900 mt-0.5">
                      Matched: <strong>{addressCheckResult.matchedLabel}</strong> —{' '}
                      {initialTravelDisplay.lineItemText}.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-4">
            <label htmlFor="notes" className="block text-sm font-semibold text-slate-700 mb-1">
              Driveway, Gate Code, or Vehicle Notes{' '}
              <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <textarea
              id="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Gate code, parking spot details, or any special vehicle notes..."
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
            />
          </div>

          {/* Automatic Email Updates Notice */}
          <div className="mt-4 bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-bold text-navy">
                  Automatic Email Updates Enabled
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                Your itemized quote, booking confirmation, en-route alerts, and completion receipt
                are sent automatically to your email (and appear in My Appointments).
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestBrowserAlerts}
              className="self-start sm:self-center inline-flex items-center gap-1.5 bg-navy hover:bg-navy-light text-white text-xs font-bold px-3.5 py-2.5 rounded-xl transition-colors whitespace-nowrap"
            >
              <Bell className="w-4 h-4 text-crimson-light" aria-hidden="true" />
              <span>{alertBtnText}</span>
            </button>
          </div>
        </div>

        {/* Live Itemized Initial Service Estimate Card */}
        <div
          data-testid="initial-service-estimate-card"
          className="rounded-2xl border-2 border-navy/20 bg-white shadow-sm overflow-hidden"
        >
          <div className="bg-navy text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-slab text-base sm:text-lg font-extrabold text-white">
                Initial Service Estimate
              </h3>
              <p className="text-[11px] text-chrome">
                Live itemized preview based on your selected package, add-ons, and service address
              </p>
            </div>
            {initialTravelDisplay.tier !== 'unknown' ? (
              <span
                data-testid="initial-estimate-distance-label"
                className="text-xs font-bold bg-white/10 border border-white/20 px-3 py-1 rounded-lg text-chrome-light"
              >
                {initialTravelDisplay.zoneName}
              </span>
            ) : (
              <span className="text-xs font-semibold text-chrome">
                Enter ZIP or pick city above for flat service zone
              </span>
            )}
          </div>

          <div className="p-5 space-y-3 text-sm">
            {/* Selected Service Package */}
            <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-slate-100">
              <div>
                <p className="font-bold text-navy">{estimateSummary.pkgName}</p>
                <p className="text-xs text-slate-500">Base mobile oil change labor</p>
              </div>
              <span className="font-bold text-navy tabular-nums shrink-0">
                ${estimateSummary.laborPrice.toFixed(2)}
              </span>
            </div>

            {/* Selected Add-Ons */}
            {selectedAddons.length > 0 && (
              <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-slate-100">
                <div>
                  <p className="font-semibold text-emerald-800">Add-On Installation Labor</p>
                  <p className="text-xs text-slate-500">{selectedAddons.join(' · ')}</p>
                </div>
                <span className="font-extrabold text-emerald-700 tabular-nums shrink-0">
                  $0.00 FREE
                </span>
              </div>
            )}

            {/* Oil, Filter & Parts */}
            <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-slate-100">
              <div>
                <p className="font-semibold text-navy">Oil, Filter &amp; Requested Parts</p>
                <p className="text-xs text-slate-500">{estimateSummary.partsNote}</p>
              </div>
              <span className="text-xs font-bold text-slate-600 shrink-0 text-right">
                {estimateSummary.partsBadge}
              </span>
            </div>

            {/* Loyalty / Referral Discounts */}
            {loyaltyDiscounts.rewardDiscount > 0 && (
              <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-slate-100 text-amber-900">
                <div>
                  <p className="font-bold">Driveway Rewards Labor Credit</p>
                  <p className="text-xs text-amber-800">Redeemed loyalty reward credit</p>
                </div>
                <span className="font-extrabold tabular-nums shrink-0">
                  -${loyaltyDiscounts.rewardDiscount.toFixed(2)}
                </span>
              </div>
            )}

            {loyaltyDiscounts.referralDiscount > 0 && appliedReferral && (
              <div className="flex items-start justify-between gap-4 pb-2.5 border-b border-slate-100 text-emerald-900">
                <div>
                  <p className="font-bold">New-Customer Referral Discount</p>
                  <p className="text-xs text-emerald-800">Code {appliedReferral.code}</p>
                </div>
                <span className="font-extrabold tabular-nums shrink-0">
                  -${loyaltyDiscounts.referralDiscount.toFixed(2)}
                </span>
              </div>
            )}

            {/* Flat Zone Mobile Travel Line Item */}
            <div
              data-testid="initial-estimate-travel-row"
              className="flex flex-col gap-2 pb-3 border-b border-slate-200"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-navy">
                      {initialTravelDisplay.lineItemText}
                    </span>
                    {initialTravelDisplay.tier === 'zone-1' && initialTravelDisplay.badgeText && (
                      <span
                        data-testid="travel-local-badge"
                        className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 text-[11px] font-extrabold"
                      >
                        {initialTravelDisplay.badgeText}
                      </span>
                    )}
                    {initialTravelDisplay.tier === 'zone-2' && initialTravelDisplay.badgeText && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-blue-50 border border-navy/25 text-navy text-[11px] font-extrabold">
                        {initialTravelDisplay.badgeText}
                      </span>
                    )}
                  </div>
                  {initialTravelDisplay.subtext && (
                    <p
                      data-testid="travel-subtext"
                      className="text-xs text-slate-600"
                    >
                      {initialTravelDisplay.subtext}
                    </p>
                  )}
                </div>
                <span
                  data-testid="initial-estimate-travel-amount"
                  className={`font-extrabold tabular-nums shrink-0 ${
                    initialTravelDisplay.tier === 'zone-1'
                      ? 'text-emerald-700'
                      : initialTravelDisplay.tier === 'zone-2'
                        ? 'text-crimson'
                        : initialTravelDisplay.tier === 'zone-3'
                          ? 'text-amber-800 text-xs sm:text-sm'
                          : 'text-slate-500'
                  }`}
                >
                  {initialTravelDisplay.amountText}
                </span>
              </div>

              {initialTravelDisplay.tier === 'zone-3' && initialTravelDisplay.outsideNotice && (
                <div
                  data-testid="travel-outside-notice"
                  className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs font-semibold text-amber-950 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{initialTravelDisplay.outsideNotice}</span>
                </div>
              )}
            </div>

            {/* Estimated Total */}
            <div className="flex items-baseline justify-between gap-4 pt-1">
              <div>
                <p className="font-slab text-base sm:text-lg font-black text-navy">
                  Estimated Total
                </p>
                {initialTravelDisplay.isCustomQuote && (
                  <p className="text-[11px] font-semibold text-amber-800">
                    + Custom flat travel quote (sent for your approval before locking slot)
                  </p>
                )}
                {anyMechanicProvidedParts && (
                  <p className="text-[11px] text-slate-500">
                    Plus vehicle-specific oil/filter or requested parts quoted before confirmation
                  </p>
                )}
              </div>
              <span
                data-testid="initial-estimate-total"
                className="font-slab text-2xl sm:text-3xl font-black text-crimson tabular-nums"
              >
                ${estimatedInitialTotal.toFixed(2)}
              </span>
            </div>

            {/* Transparent Dispatch & Quote Confirmation Note */}
            <p
              data-testid="initial-estimate-transparency-note"
              className="text-xs text-slate-600 bg-offwhite border border-slate-200 rounded-xl p-3.5 leading-relaxed"
            >
              {INITIAL_ESTIMATE_TRANSPARENCY_NOTE}
            </p>
          </div>
        </div>

        {/* 5. Driveway Rewards, New-Customer Referral Code & Account Confirmation */}
        <div
          ref={section5Ref}
          className="scroll-mt-24 bg-offwhite border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          {returnedFromRewardsBanner && (
            <div
              role="status"
              data-testid="booking-draft-restored-banner"
              className="rounded-xl bg-emerald-50 border border-emerald-400 px-4 py-3 flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm text-emerald-950"
            >
              <div className="flex items-start sm:items-center gap-2.5">
                <CheckCircle2
                  className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0"
                  aria-hidden="true"
                />
                <p className="font-semibold">
                  <strong>All your appointment details are saved above!</strong>{' '}
                  {isSignedIn
                    ? 'You are signed in — review your options below and hit Submit Estimate & Appointment Request.'
                    : 'Review your form and sign in or create a free account below to submit.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReturnedFromRewardsBanner(false)}
                className="text-xs font-bold text-emerald-800 hover:text-crimson shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-crimson" aria-hidden="true" />
              <h3 className="font-slab text-base sm:text-lg font-bold text-navy">
                {isReturning
                  ? '5. Driveway Rewards & Garage'
                  : '5. Driveway Rewards & New-Customer Referral Code'}
              </h3>
            </div>
            {loyaltyMember ? (
              <span className="text-xs font-bold text-emerald-800">
                Signed in as {loyaltyMember.firstName} ({loyaltyMember.stamps}/4 stamps)
              </span>
            ) : (
              <span className="text-xs font-bold text-slate-500">
                Free account required to book
              </span>
            )}
          </div>

          {/* Available $35 Loyalty Reward Checkbox (Signed-In Members with Reward) */}
          {loyaltyMember && loyaltyMember.availableRewards > 0 && (
            <label className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border-2 border-amber-400 cursor-pointer">
              <input
                id="applyLoyaltyRewardCheckbox"
                type="checkbox"
                checked={applyLoyaltyReward}
                onChange={(e) => setApplyLoyaltyReward(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-crimson rounded"
              />
              <div className="text-xs sm:text-sm">
                <span className="font-extrabold text-navy flex items-center gap-1.5">
                  <Gift className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                  <span>
                    Apply -$35.00 Driveway Rewards Labor Credit ({loyaltyMember.availableRewards}{' '}
                    available)
                  </span>
                </span>
                <span className="block text-xs text-slate-700 mt-0.5">
                  Covers Free Basic Service Labor (you only pay for oil/filter) or takes $35 off
                  your Full Service Package.
                </span>
              </div>
            </label>
          )}

          {/* Referral / Loyalty Code — STRICTLY HIDDEN FOR RETURNING CUSTOMERS */}
          {!isReturning && (
            <div data-testid="referral-code-section">
              <label
                htmlFor="referralCodeInput"
                className="block text-xs sm:text-sm font-bold text-navy mb-1.5"
              >
                Have a Referral Code?{' '}
                <span className="font-normal text-slate-500">
                  (First-time customers only — save $5 on your first oil change)
                </span>
              </label>

              {!isSignedIn ? (
                <div className="space-y-1.5">
                  <div className="relative">
                    <Tag
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="referralCodeInput"
                      type="text"
                      maxLength={16}
                      value={referralCodeInput}
                      onChange={(e) => {
                        const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                        setReferralCodeInput(upper);
                        onUpdateBookingDraft({ pendingReferralCode: upper });
                      }}
                      placeholder="Optional friend's code (e.g. JD4829)"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-bold uppercase tracking-wider text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Your code will be verified &amp; applied automatically as soon as you create
                    your free account below.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Tag
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="referralCodeInput"
                        type="text"
                        maxLength={16}
                        value={referralCodeInput}
                        onChange={(e) => {
                          const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                          setReferralCodeInput(upper);
                          onUpdateBookingDraft({ pendingReferralCode: upper });
                          if (referralError) setReferralError('');
                          if (appliedReferral) setAppliedReferral(null);
                        }}
                        placeholder="Enter code (e.g. JD4829)"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-bold uppercase tracking-wider text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={checkingReferral}
                      onClick={() => void handleApplyReferralCode()}
                      className="bg-navy hover:bg-navy-light disabled:opacity-60 text-white font-bold text-xs sm:text-sm px-5 py-2.5 rounded-xl transition-colors whitespace-nowrap"
                    >
                      {checkingReferral ? 'Checking...' : 'Apply'}
                    </button>
                  </div>

                  {appliedReferral && (
                    <div
                      role="status"
                      data-testid="referral-applied-badge"
                      className="mt-2.5 rounded-xl bg-emerald-50 border border-emerald-400 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-emerald-950 font-bold"
                    >
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Referral code applied! $5 off your first oil change ({appliedReferral.code}).
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedReferral(null);
                          setReferralCodeInput('');
                          onUpdateBookingDraft({ pendingReferralCode: '' });
                        }}
                        className="text-xs font-semibold text-emerald-800 hover:text-crimson underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {referralError && (
                    <p
                      role="alert"
                      data-testid="referral-error-msg"
                      className="mt-2 text-xs font-semibold text-crimson flex items-center gap-1.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{referralError}</span>
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Save Vehicle to My Garage Opt-In Checkbox */}
          {!vehicleAlreadyInGarage && (
            <label
              data-testid="booking-save-garage-checkbox"
              className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-slate-200 cursor-pointer hover:border-navy/40 transition-colors"
            >
              <input
                id="saveVehicleToGarageCheckbox"
                type="checkbox"
                checked={saveVehicleToGarage}
                onChange={(e) => setSaveVehicleToGarage(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-navy rounded"
              />
              <div className="text-xs sm:text-sm">
                <span className="font-bold text-navy flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                  <span>
                    Save {enteredVehicleSummary ? `my ${enteredVehicleSummary}` : 'this vehicle'} to{' '}
                    <strong>My Garage</strong> for faster future bookings
                  </span>
                </span>
                <span className="block text-xs text-slate-500 mt-0.5">
                  Next time, hit Book Now from My Garage to autofill your vehicle, oil preference,
                  and address—just update mileage and submit.
                </span>
              </div>
            </label>
          )}
        </div>

        {/* Bottom Gate: Require Free Account / Sign In BEFORE Submitting Booking */}
        {!isSignedIn ? (
          <div
            data-testid="booking-account-gate"
            className="rounded-2xl bg-navy text-white p-5 sm:p-6 shadow-xl border border-slate-700 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                <Lock className="w-5 h-5 text-crimson-light" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-slab text-lg sm:text-xl font-black text-white">
                  Create a Free Account or Sign In to Submit Your Booking
                </h3>
                <p className="text-xs sm:text-sm text-chrome-light mt-1 leading-relaxed">
                  Your form details above are saved automatically. Create your free account (or sign
                  in if you&apos;ve booked before) so we can send your itemized quote, track your
                  saved vehicles in <strong>My Garage</strong>, and apply{' '}
                  <strong>Driveway Rewards</strong> stamps automatically.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="booking-gate-signup-btn"
                onClick={() => onOpenLoyaltyAuth('signup')}
                className="btn-enamel-red w-full inline-flex items-center justify-center gap-2 font-extrabold text-sm px-5 py-3.5 rounded-xl"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Create Free Account &amp; Continue</span>
              </button>
              <button
                type="button"
                data-testid="booking-gate-signin-btn"
                onClick={() => onOpenLoyaltyAuth('signin')}
                className="btn-chrome-outline w-full inline-flex items-center justify-center gap-2 font-extrabold text-sm px-5 py-3.5 rounded-xl"
              >
                <span>Sign In (Returning Customer)</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p
              data-testid="booking-privacy-notice"
              className="text-[11px] text-chrome/90 leading-relaxed pt-3 border-t border-white/15"
            >
              {PRIVACY_ACCOUNT_NOTICE}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={submitting}
              data-testid="booking-submit-btn"
              className="btn-enamel-red w-full disabled:opacity-60 font-bold text-base py-4 rounded-xl flex items-center justify-center gap-2"
            >
              <span>{submitting ? submittingLabel : 'Submit Estimate & Appointment Request'}</span>
              {!submitting && <ArrowRight className="w-5 h-5" aria-hidden="true" />}
            </button>
            <p
              data-testid="booking-privacy-notice"
              className="text-[11px] text-slate-500 text-center leading-relaxed px-2"
            >
              {PRIVACY_ACCOUNT_NOTICE}
            </p>
          </div>
        )}
      </form>
    </section>
  );
}
