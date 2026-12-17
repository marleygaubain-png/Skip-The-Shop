import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  BookedSlot,
  LoyaltyMember,
  PackageName,
  ServiceRadiusResult,
} from '../../types/booking';
import {
  HOURLY_TIME_FRAMES,
  OIL_TYPES,
  OTHER_VEHICLE_MAKE,
  SERVICE_PACKAGES,
  ZERO_LABOR_ADDONS,
} from '../../utils/constants';
import {
  findCanonicalVehicleMake,
  formatCurrency,
  formatEngineFromNHTSA,
  generateConfirmationCode,
  getAvailableSlotsForDate,
  getDefaultTomorrowDate,
  parseMileageValue,
  sanitizeVin,
  toTitleCase,
} from '../../utils/bookingLogic';
import { applyOwnerMemberEdit } from '../../utils/loyaltyLogic';
import { computeQuoteTotal } from '../../utils/ownerLogic';
import { matchTravelZone } from '../../config/siteConfig';
import { verifyServiceRadius } from '../../utils/serviceRadius';
import { calculateZoneTravelFee } from '../../utils/travelFeeLogic';
import { VehicleMakeField } from '../VehicleMakeField';

interface NewBookingModalProps {
  open: boolean;
  appointments: Appointment[];
  bookedSlots: BookedSlot[];
  onClose: () => void;
  onCreateOwnerBooking: (draft: Omit<Appointment, 'id'>) => Promise<void>;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function NewBookingModal({
  open,
  appointments,
  bookedSlots,
  onClose,
  onCreateOwnerBooking,
  onShowToast,
}: NewBookingModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [radiusCheck, setRadiusCheck] = useState<ServiceRadiusResult | null>(null);

  const [vin, setVin] = useState('');
  const [decodingVin, setDecodingVin] = useState(false);
  const [year, setYear] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [engine, setEngine] = useState('');
  const [driveType, setDriveType] = useState('');
  const [fuelType, setFuelType] = useState('');
  const [mileage, setMileage] = useState('');

  const [packageType, setPackageType] = useState<PackageName>('Full Service Package');
  const [oilType, setOilType] = useState<string>('Full Synthetic');
  const [addons, setAddons] = useState<string[]>([]);

  const [date, setDate] = useState<string>(getDefaultTomorrowDate);
  const [timeFrame, setTimeFrame] = useState<string>('9:00 AM');
  const [initialStatus, setInitialStatus] = useState<
    'Confirmed' | 'Quoted' | 'Estimate Requested'
  >('Confirmed');
  const [partsPriceInput, setPartsPriceInput] = useState('');
  const [flatTravelInput, setFlatTravelInput] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openSlots = useMemo(
    () => getAvailableSlotsForDate(date, appointments, bookedSlots),
    [date, appointments, bookedSlots]
  );

  // Keep selected timeFrame valid when open slots change
  useEffect(() => {
    if (openSlots.length > 0 && !openSlots.includes(timeFrame)) {
      setTimeFrame(openSlots[0]);
    }
  }, [openSlots, timeFrame]);

  const autoZoneMatch = useMemo(() => {
    const trimmed = address.trim();
    if (trimmed.length < 3) return null;
    const match = matchTravelZone({ address: trimmed });
    if (!match) return null;
    // Only show fallback-other live once the address includes a comma or 5-digit ZIP
    if (match.matchedBy === 'fallback-other' && !/,|\b\d{5}\b/.test(trimmed)) {
      return null;
    }
    return match;
  }, [address]);

  const effectiveZoneId = radiusCheck?.zoneId ?? autoZoneMatch?.zoneId ?? null;
  const effectiveZoneName = radiusCheck?.zoneName ?? autoZoneMatch?.zone.name ?? '';
  const effectiveMatchedCity = radiusCheck?.matchedCity ?? autoZoneMatch?.matchedCity ?? '';
  const effectiveEstimateLine =
    radiusCheck?.estimateLineText ?? autoZoneMatch?.zone.estimateLineText ?? '';

  if (!open) return null;

  const laborPrice = SERVICE_PACKAGES[packageType].laborPrice;
  const parsedParts = partsPriceInput.trim() === '' ? null : Math.max(0, parseFloat(partsPriceInput) || 0);
  const parsedFlatTravelRaw = flatTravelInput.trim() === '' ? null : parseFloat(flatTravelInput);
  const parsedFlatTravel =
    parsedFlatTravelRaw !== null && Number.isFinite(parsedFlatTravelRaw) && parsedFlatTravelRaw >= 0
      ? parsedFlatTravelRaw
      : null;
  const liveTravel = calculateZoneTravelFee({
    zoneId: effectiveZoneId,
    matchedCity: effectiveMatchedCity,
    manualFinalFee: parsedFlatTravel,
  });
  const previewTotal = computeQuoteTotal(
    laborPrice,
    parsedParts ?? 0,
    liveTravel.finalTravelFee
  );

  const handleDecodeVin = async (overrideVin?: string) => {
    const clean = sanitizeVin(overrideVin ?? vin);
    setVin(clean);
    if (clean.length !== 17) {
      onShowToast('Enter a full 17-character VIN to decode.', 'info');
      return;
    }

    setDecodingVin(true);
    try {
      const resp = await fetch(
        `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(clean)}?format=json`
      );
      if (resp.ok) {
        const data = (await resp.json()) as { Results?: Record<string, string>[] };
        const res = data.Results?.[0];
        if (res && (res.Make || res.Model || res.ModelYear)) {
          if (res.ModelYear) setYear(res.ModelYear);
          if (res.Make) {
            setMake(findCanonicalVehicleMake(res.Make) || toTitleCase(res.Make));
          }
          if (res.Model) setModel(res.Model);
          const eng = formatEngineFromNHTSA(res);
          if (eng) setEngine(eng);
          if (res.DriveType) setDriveType(res.DriveType);
          if (res.FuelTypePrimary) setFuelType(res.FuelTypePrimary);
          onShowToast('VIN decoded via NHTSA!');
          return;
        }
      }
      onShowToast('Could not decode VIN automatically. Please type vehicle specs.', 'info');
    } catch {
      onShowToast('NHTSA lookup unavailable right now. Enter vehicle details manually.', 'info');
    } finally {
      setDecodingVin(false);
    }
  };

  const handleCheckAddress = async () => {
    if (!address.trim()) return;
    const res = await verifyServiceRadius(address);
    setRadiusCheck(res);
  };

  const toggleAddon = (val: string) => {
    setAddons((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      onShowToast('Please fill in customer name, phone, and service address.', 'error');
      return;
    }
    if (
      !/^\d{4}$/.test(year.trim()) ||
      !make.trim() ||
      make.trim().toLowerCase() === OTHER_VEHICLE_MAKE.toLowerCase() ||
      !model.trim()
    ) {
      onShowToast(
        'Please enter a valid 4-digit year, make (specify if Other), and model.',
        'error'
      );
      return;
    }
    if (initialStatus === 'Confirmed' && !openSlots.includes(timeFrame)) {
      onShowToast('Selected hour is already locked or blocked. Pick an open hour.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let zoneResult = radiusCheck;
      if (!zoneResult?.resolved && address.trim()) {
        zoneResult = await verifyServiceRadius(address);
      }

      const travel = calculateZoneTravelFee({
        zoneId: zoneResult?.zoneId ?? null,
        matchedCity: zoneResult?.matchedCity ?? '',
        manualFinalFee: parsedFlatTravel,
      });
      const computedTotal =
        parsedParts !== null
          ? computeQuoteTotal(laborPrice, parsedParts, travel.finalTravelFee)
          : null;

      const now = Date.now();
      const draft: Omit<Appointment, 'id'> = {
        code: generateConfirmationCode(),
        customerUid: null,
        customerName: customerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        travelZoneId: travel.zoneId,
        distanceFromBaseMiles: null,
        distanceMiles: null,
        freeRadiusMiles: 0,
        travelRatePerMile: 0,
        billableTravelMiles: 0,
        calculatedTravelFee: travel.calculatedTravelFee,
        finalTravelFee: travel.finalTravelFee,
        travelFeeWaived: travel.travelFeeWaived,
        isOutsideStandardRadius: travel.isOutsideStandardRadius,
        date,
        timeFrame: openSlots.includes(timeFrame) ? timeFrame : HOURLY_TIME_FRAMES[0],
        vin: sanitizeVin(vin),
        year: year.trim(),
        make: make.trim(),
        model: model.trim(),
        engine: engine.trim(),
        driveType: driveType.trim(),
        fuelType: fuelType.trim(),
        mileage: parseMileageValue(mileage),
        packageType,
        laborPrice,
        oilType,
        partsOption:
          parsedParts === 0
            ? "I'm providing my own oil & filter"
            : 'Quote oil & filter for my vehicle',
        addons,
        notes: notes.trim(),
        notifySms: false,
        notifyEmail: Boolean(email.trim()),
        partsQuote: parsedParts,
        totalQuote: computedTotal,
        mechanicNote: '',
        customerDeclineNote: '',
        status: initialStatus as AppointmentStatus,
        quoteUpdatedAt: parsedParts !== null ? now : null,
        createdAt: now,
        updatedAt: now,
      };

      await onCreateOwnerBooking(draft);
      // Reset fields for next use
      setCustomerName('');
      setPhone('');
      setEmail('');
      setAddress('');
      setRadiusCheck(null);
      setVin('');
      setYear('');
      setMake('');
      setModel('');
      setEngine('');
      setDriveType('');
      setFuelType('');
      setMileage('');
      setAddons([]);
      setPartsPriceInput('');
      setFlatTravelInput('');
      setNotes('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-dark/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-new-booking-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto my-auto">
        <div className="sticky top-0 z-10 bg-navy text-white px-5 py-4 flex items-center justify-between border-b border-slate-700">
          <div className="flex items-center gap-2.5">
            <Plus className="w-5 h-5 text-crimson-light" aria-hidden="true" />
            <h2 id="owner-new-booking-title" className="font-slab text-lg font-extrabold">
              New Phone / Manual Booking
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-chrome hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 sm:p-6 space-y-5">
          {/* Customer Contact */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              1. Customer &amp; Location
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="nb-name" className="block text-xs font-bold text-navy mb-1">
                  Customer Name *
                </label>
                <input
                  id="nb-name"
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              </div>
              <div>
                <label htmlFor="nb-phone" className="block text-xs font-bold text-navy mb-1">
                  Phone Number *
                </label>
                <input
                  id="nb-phone"
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(801) 555-0199"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="nb-email" className="block text-xs font-bold text-navy mb-1">
                  Email (Optional)
                </label>
                <input
                  id="nb-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              </div>
              <div>
                <label htmlFor="nb-address" className="block text-xs font-bold text-navy mb-1">
                  Service Address *
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="nb-address"
                    required
                    type="text"
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      setRadiusCheck(null);
                    }}
                    placeholder="1234 Main St, Riverton, UT 84065"
                    className="flex-1 min-w-0 border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCheckAddress()}
                    title="Check service zone"
                    className="px-3 rounded-xl bg-slate-100 hover:bg-navy hover:text-white text-navy text-xs font-bold transition-colors shrink-0"
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                </div>
                {effectiveZoneId && (
                  <p
                    className={`text-[11px] font-bold mt-1 ${
                      effectiveZoneId === 'zone-1'
                        ? 'text-emerald-700'
                        : effectiveZoneId === 'zone-2'
                          ? 'text-navy'
                          : 'text-amber-800'
                    }`}
                  >
                    {effectiveZoneName}
                    {effectiveEstimateLine ? ` — ${effectiveEstimateLine}` : ''}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Vehicle & VIN Decoder */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Car className="w-4 h-4 text-crimson" aria-hidden="true" />
                <span>2. Vehicle &amp; Optional VIN Decoder</span>
              </h3>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={17}
                value={vin}
                onChange={(e) => setVin(sanitizeVin(e.target.value))}
                placeholder="Optional 17-character VIN"
                className="flex-1 min-w-0 font-mono uppercase border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
              <button
                type="button"
                disabled={decodingVin}
                onClick={() => void handleDecodeVin()}
                className="inline-flex items-center gap-1.5 bg-navy hover:bg-navy-light text-white font-bold text-xs px-4 py-2.5 rounded-xl shrink-0 transition-colors"
              >
                {decodingVin ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>Decode VIN</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start">
              <div>
                <label htmlFor="nb-year" className="block text-xs font-bold text-navy mb-1">
                  Year *
                </label>
                <input
                  id="nb-year"
                  required
                  type="text"
                  maxLength={4}
                  value={year}
                  onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="2020"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy tabular-nums"
                />
              </div>
              <VehicleMakeField
                id="nb-make"
                customInputId="nb-makeCustom"
                label="Make"
                customLabel="Specify Make"
                required
                value={make}
                onChange={setMake}
                labelClassName="block text-xs font-bold text-navy mb-1"
                selectClassName="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm text-navy"
                inputClassName="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm text-navy"
              />
              <div>
                <label htmlFor="nb-model" className="block text-xs font-bold text-navy mb-1">
                  Model *
                </label>
                <input
                  id="nb-model"
                  required
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="F-150"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy"
                />
              </div>
              <div>
                <label htmlFor="nb-mileage" className="block text-xs font-bold text-navy mb-1">
                  Mileage
                </label>
                <input
                  id="nb-mileage"
                  type="text"
                  value={mileage}
                  onChange={(e) => setMileage(e.target.value.replace(/[^\d,]/g, ''))}
                  placeholder="65000"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Service & Schedule */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              3. Service, Slot &amp; Pricing
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="nb-pkg" className="block text-xs font-bold text-navy mb-1">
                  Service Package
                </label>
                <select
                  id="nb-pkg"
                  value={packageType}
                  onChange={(e) => setPackageType(e.target.value as PackageName)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy bg-white"
                >
                  <option value="Full Service Package">Full Service Package ($50 Labor)</option>
                  <option value="Basic Service">Basic Service ($35 Labor)</option>
                </select>
              </div>
              <div>
                <label htmlFor="nb-oil" className="block text-xs font-bold text-navy mb-1">
                  Oil Type
                </label>
                <select
                  id="nb-oil"
                  value={oilType}
                  onChange={(e) => setOilType(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy bg-white"
                >
                  {OIL_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Free Labor Add-Ons */}
            <div className="grid sm:grid-cols-2 gap-2.5">
              {ZERO_LABOR_ADDONS.map((addon) => {
                const checked = addons.includes(addon.value);
                return (
                  <label
                    key={addon.id}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-offwhite border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAddon(addon.value)}
                      className="mt-0.5 rounded border-slate-300 text-crimson focus:ring-crimson"
                    />
                    <span className="text-xs">
                      <strong className="text-navy block">{addon.title}</strong>
                      <span className="text-emerald-700 font-semibold">$0.00 FREE Labor</span>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="nb-date" className="block text-xs font-bold text-navy mb-1">
                  Service Date *
                </label>
                <input
                  id="nb-date"
                  required
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy bg-white"
                />
              </div>

              <div>
                <label htmlFor="nb-slot" className="block text-xs font-bold text-navy mb-1">
                  Open Hourly Slot *
                </label>
                <select
                  id="nb-slot"
                  value={timeFrame}
                  onChange={(e) => setTimeFrame(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy bg-white"
                >
                  {openSlots.length === 0 ? (
                    <option value="">No open slots on this date</option>
                  ) : (
                    openSlots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot} (Open)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="nb-status" className="block text-xs font-bold text-navy mb-1">
                  Initial Status
                </label>
                <select
                  id="nb-status"
                  value={initialStatus}
                  onChange={(e) =>
                    setInitialStatus(
                      e.target.value as 'Confirmed' | 'Quoted' | 'Estimate Requested'
                    )
                  }
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy bg-white"
                >
                  <option value="Confirmed">Confirmed (Locks Slot)</option>
                  <option value="Quoted">Quoted</option>
                  <option value="Estimate Requested">Estimate Requested</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="nb-parts" className="block text-xs font-bold text-navy mb-1">
                  Oil / Filter / Parts ($)
                </label>
                <input
                  id="nb-parts"
                  type="number"
                  min="0"
                  max="2000"
                  step="0.01"
                  value={partsPriceInput}
                  onChange={(e) => setPartsPriceInput(e.target.value)}
                  placeholder="Blank or 0 if customer supplies"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="nb-travel" className="block text-xs font-bold text-navy mb-1">
                  Flat Travel Fee ($)
                </label>
                <input
                  id="nb-travel"
                  type="number"
                  min="0"
                  max="2000"
                  step="0.01"
                  value={flatTravelInput}
                  onChange={(e) => setFlatTravelInput(e.target.value)}
                  placeholder={
                    effectiveZoneId === 'zone-2'
                      ? '20 (Zone 2 default)'
                      : effectiveZoneId === 'zone-3'
                        ? 'Custom flat $'
                        : '0 (Zone 1 default)'
                  }
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm text-navy tabular-nums"
                />
              </div>
              <div className="bg-navy text-white rounded-xl px-4 py-2.5 flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-chrome block">Booking Total Preview</span>
                  <span className="text-xs text-chrome-light">
                    Labor ${formatCurrency(laborPrice)}
                    {parsedParts !== null ? ` + Parts $${formatCurrency(parsedParts)}` : ''}
                    {liveTravel.finalTravelFee > 0
                      ? ` + Travel $${formatCurrency(liveTravel.finalTravelFee)}`
                      : ''}
                  </span>
                </div>
                <span className="font-slab text-xl font-black tabular-nums">
                  ${formatCurrency(previewTotal)}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="nb-notes" className="block text-xs font-bold text-navy mb-1">
                Notes (Gate code, parking, special requests)
              </label>
              <textarea
                id="nb-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional dispatch notes..."
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || openSlots.length === 0}
              className="inline-flex items-center gap-2 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-sm px-6 py-2.5 rounded-xl shadow transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Saving Booking...' : 'Save Booking'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteBookingModalProps {
  appointment: Appointment | null;
  onClose: () => void;
  onConfirmDelete: (appointment: Appointment) => Promise<void>;
}

export function DeleteBookingModal({
  appointment,
  onClose,
  onConfirmDelete,
}: DeleteBookingModalProps) {
  const [deleting, setDeleting] = useState(false);

  if (!appointment) return null;

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      await onConfirmDelete(appointment);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-dark/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-booking-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-100 text-crimson flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h2 id="delete-booking-title" className="font-slab text-lg font-extrabold text-navy">
              Delete Booking {appointment.code}?
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              This permanently removes <strong>{appointment.customerName}</strong>&apos;s{' '}
              {appointment.year} {appointment.make} {appointment.model} booking and releases the{' '}
              <strong>{appointment.timeFrame}</strong> slot if locked.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100"
          >
            Keep Booking
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleConfirm()}
            className="px-5 py-2 rounded-xl text-sm font-extrabold bg-crimson hover:bg-crimson-dark text-white shadow disabled:opacity-60"
          >
            {deleting ? 'Deleting...' : 'Yes, Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResetDbModalProps {
  open: boolean;
  totalAppointments: number;
  totalLoyaltyMembers: number;
  onClose: () => void;
  onConfirmReset: (options: {
    includeLoyalty: boolean;
    includeReviews: boolean;
  }) => Promise<void>;
}

export function ResetDbModal({
  open,
  totalAppointments,
  totalLoyaltyMembers,
  onClose,
  onConfirmReset,
}: ResetDbModalProps) {
  const [resetting, setResetting] = useState(false);
  const [includeLoyalty, setIncludeLoyalty] = useState(false);
  const [includeReviews, setIncludeReviews] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setIncludeLoyalty(false);
      setIncludeReviews(false);
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const handleConfirm = async () => {
    setResetting(true);
    setError('');
    try {
      await onConfirmReset({ includeLoyalty, includeReviews });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset database right now.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-dark/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-db-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 id="reset-db-title" className="font-slab text-lg font-extrabold text-navy">
              Reset Dispatch Database?
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              This will permanently wipe all <strong>{totalAppointments}</strong> appointment
              record{totalAppointments === 1 ? '' : 's'} and clear every manual hourly block. Your
              uploaded site branding and logo will remain untouched.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl bg-offwhite border border-slate-200 p-3.5 text-xs">
          <label className="flex items-start gap-2.5 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={includeLoyalty}
              onChange={(e) => setIncludeLoyalty(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-crimson focus:ring-crimson"
            />
            <span>
              <strong className="text-navy">
                Also deactivate &amp; remove all {totalLoyaltyMembers} loyalty member
                {totalLoyaltyMembers === 1 ? '' : 's'}
              </strong>{' '}
              (permanently deactivates their accounts, saved garages &amp; invite codes)
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={includeReviews}
              onChange={(e) => setIncludeReviews(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-crimson focus:ring-crimson"
            />
            <span>
              <strong className="text-navy">Also remove all website reviews</strong> (clears on-site
              review feed)
            </span>
          </label>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-crimson"
          >
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={() => void handleConfirm()}
            className="px-5 py-2 rounded-xl text-sm font-extrabold bg-crimson hover:bg-crimson-dark text-white shadow disabled:opacity-60"
          >
            {resetting ? 'Wiping...' : 'Confirm Reset'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface EditLoyaltyMemberModalProps {
  member: LoyaltyMember | null;
  onClose: () => void;
  onSaveMember: (updatedMember: LoyaltyMember) => Promise<void>;
}

export function EditLoyaltyMemberModal({
  member,
  onClose,
  onSaveMember,
}: EditLoyaltyMemberModalProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [stamps, setStamps] = useState('0');
  const [availableRewards, setAvailableRewards] = useState('0');
  const [lifetimeServices, setLifetimeServices] = useState('0');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!member) return;
    setFirstName(member.firstName || '');
    setLastName(member.lastName || '');
    setPhone(member.phone || '');
    setStamps(String(member.stamps ?? 0));
    setAvailableRewards(String(member.availableRewards ?? 0));
    setLifetimeServices(String(member.lifetimeServices ?? 0));
    setNote('');
    setError('');
  }, [member]);

  if (!member) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!firstName.trim() || !lastName.trim()) {
      setError('First name and last name are required.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 7) {
      setError('Please enter a valid phone number (at least 7 digits).');
      return;
    }

    const updated = applyOwnerMemberEdit(member, {
      firstName,
      lastName,
      phone,
      stamps: Number(stamps),
      availableRewards: Number(availableRewards),
      lifetimeServices: Number(lifetimeServices),
      note,
    });

    setSaving(true);
    try {
      await onSaveMember(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update loyalty member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-dark/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-loyalty-member-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden my-auto">
        <div className="bg-navy text-white px-5 py-4 flex items-center justify-between border-b border-slate-700">
          <div className="flex items-center gap-2.5 min-w-0">
            <Pencil className="w-4 h-4 text-crimson-light shrink-0" aria-hidden="true" />
            <h2
              id="edit-loyalty-member-title"
              className="font-slab text-base sm:text-lg font-extrabold truncate"
            >
              Edit Loyalty Member
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit member modal"
            className="p-1.5 rounded-lg text-chrome hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 sm:p-6 space-y-4">
          {/* Read-only identity strip */}
          <div className="rounded-xl bg-offwhite border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 truncate">
              Login Email: <strong className="text-navy">{member.email || '—'}</strong>
            </span>
            <span className="font-mono font-black px-2 py-0.5 rounded bg-navy text-white tracking-wider">
              {member.referralCode}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-lm-first" className="block text-xs font-bold text-navy mb-1">
                First Name *
              </label>
              <input
                id="edit-lm-first"
                type="text"
                required
                maxLength={60}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>
            <div>
              <label htmlFor="edit-lm-last" className="block text-xs font-bold text-navy mb-1">
                Last Name *
              </label>
              <input
                id="edit-lm-last"
                type="text"
                required
                maxLength={60}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-lm-phone" className="block text-xs font-bold text-navy mb-1">
              Mobile Phone Number *
            </label>
            <input
              id="edit-lm-phone"
              type="tel"
              required
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1 border-t border-slate-200">
            <div>
              <label htmlFor="edit-lm-stamps" className="block text-xs font-bold text-navy mb-1">
                Stamps (0–4)
              </label>
              <input
                id="edit-lm-stamps"
                type="number"
                min={0}
                max={4}
                step={1}
                value={stamps}
                onChange={(e) => setStamps(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>
            <div>
              <label htmlFor="edit-lm-rewards" className="block text-xs font-bold text-navy mb-1">
                $35 Rewards
              </label>
              <input
                id="edit-lm-rewards"
                type="number"
                min={0}
                max={100}
                step={1}
                value={availableRewards}
                onChange={(e) => setAvailableRewards(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>
            <div>
              <label htmlFor="edit-lm-lifetime" className="block text-xs font-bold text-navy mb-1">
                Lifetime Visits
              </label>
              <input
                id="edit-lm-lifetime"
                type="number"
                min={0}
                max={1000}
                step={1}
                value={lifetimeServices}
                onChange={(e) => setLifetimeServices(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-lm-note" className="block text-xs font-bold text-navy mb-1">
              Adjustment Note <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              id="edit-lm-note"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Updated phone number or credited prior oil changes"
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-navy focus:outline-none focus:ring-2 focus:ring-navy"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-crimson"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="save-loyalty-member-btn"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-extrabold bg-crimson hover:bg-crimson-dark text-white shadow disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface DeleteLoyaltyMemberModalProps {
  member: LoyaltyMember | null;
  onClose: () => void;
  onConfirmDelete: (member: LoyaltyMember) => Promise<void>;
}

export function DeleteLoyaltyMemberModal({
  member,
  onClose,
  onConfirmDelete,
}: DeleteLoyaltyMemberModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
  }, [member]);

  if (!member) return null;

  const displayName = member.name || `${member.firstName} ${member.lastName}`.trim() || 'this member';

  const handleConfirm = async () => {
    setDeleting(true);
    setError('');
    try {
      await onConfirmDelete(member);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not permanently delete this loyalty member. Please ensure Owner Google Sign-In is connected.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-dark/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-loyalty-member-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-100 text-crimson flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="delete-loyalty-member-title"
              className="font-slab text-lg font-extrabold text-navy"
            >
              Permanently Deactivate &amp; Delete Member?
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              This permanently removes <strong>{displayName}</strong>&apos;s Driveway Rewards card (
              <span className="font-mono font-bold text-navy">{member.referralCode}</span>,{' '}
              {member.stamps}/4 stamps, {member.availableRewards} available reward
              {member.availableRewards === 1 ? '' : 's'}), clears their saved garage, immediately
              deactivates their invite code, and locks their account until they explicitly sign up
              again.
            </p>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-crimson"
          >
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100"
          >
            Keep Member
          </button>
          <button
            type="button"
            disabled={deleting}
            data-testid="confirm-delete-loyalty-member-btn"
            onClick={() => void handleConfirm()}
            className="px-5 py-2 rounded-xl text-sm font-extrabold bg-crimson hover:bg-crimson-dark text-white shadow disabled:opacity-60"
          >
            {deleting ? 'Deactivating...' : 'Yes, Permanently Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
