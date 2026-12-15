import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Car,
  Check,
  Edit3,
  Gauge,
  MapPin,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { GarageVehicle, PackageName } from '../types/booking';
import { OIL_TYPES, OTHER_VEHICLE_MAKE, PARTS_OPTIONS } from '../utils/constants';
import {
  findCanonicalVehicleMake,
  formatEngineFromNHTSA,
  formatNumberWithCommas,
  isValidVin,
  parseMileageValue,
  sanitizeVin,
  toTitleCase,
} from '../utils/bookingLogic';
import { sanitizeGarageVehicleInput } from '../utils/garageLogic';
import { VehicleMakeField } from './VehicleMakeField';

interface MyGarageSectionProps {
  vehicles: GarageVehicle[];
  defaultAddress?: string;
  onSaveVehicle: (
    input: Omit<GarageVehicle, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ) => Promise<void>;
  onDeleteVehicle: (vehicleId: string) => Promise<void>;
  onBookVehicle: (vehicle: GarageVehicle) => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MyGarageSection({
  vehicles,
  defaultAddress = '',
  onSaveVehicle,
  onDeleteVehicle,
  onBookVehicle,
  onShowToast,
}: MyGarageSectionProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [nickname, setNickname] = useState('');
  const [vin, setVin] = useState('');
  const [year, setYear] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [engine, setEngine] = useState('');
  const [driveType, setDriveType] = useState('');
  const [fuelType, setFuelType] = useState('');
  const [mileageDisplay, setMileageDisplay] = useState('');
  const [preferredPackage, setPreferredPackage] = useState<PackageName>('Full Service Package');
  const [preferredOilType, setPreferredOilType] = useState<string>(OIL_TYPES[0].value);
  const [preferredPartsOption, setPreferredPartsOption] = useState<string>(PARTS_OPTIONS[0].value);
  const [savedAddress, setSavedAddress] = useState(defaultAddress);
  const [decodingVin, setDecodingVin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setNickname('');
    setVin('');
    setYear('');
    setMake('');
    setModel('');
    setEngine('');
    setDriveType('');
    setFuelType('');
    setMileageDisplay('');
    setPreferredPackage('Full Service Package');
    setPreferredOilType(OIL_TYPES[0].value);
    setPreferredPartsOption(PARTS_OPTIONS[0].value);
    setSavedAddress(defaultAddress);
    setFormError('');
  };

  const openAddForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (v: GarageVehicle) => {
    setEditingId(v.id);
    setNickname(v.nickname || '');
    setVin(v.vin || '');
    setYear(v.year || '');
    setMake(v.make || '');
    setModel(v.model || '');
    setEngine(v.engine || '');
    setDriveType(v.driveType || '');
    setFuelType(v.fuelType || '');
    setMileageDisplay(v.lastMileage > 0 ? formatNumberWithCommas(v.lastMileage) : '');
    setPreferredPackage(v.preferredPackage || 'Full Service Package');
    setPreferredOilType(v.preferredOilType || OIL_TYPES[0].value);
    setPreferredPartsOption(v.preferredPartsOption || PARTS_OPTIONS[0].value);
    setSavedAddress(v.savedAddress || defaultAddress);
    setFormError('');
    setFormOpen(true);
  };

  const handleDecodeVin = async () => {
    const clean = sanitizeVin(vin);
    setVin(clean);
    if (clean.length !== 17) {
      setFormError(`Enter a full 17-character VIN to decode (currently ${clean.length}/17).`);
      return;
    }
    setFormError('');
    setDecodingVin(true);
    try {
      const resp = await fetch(
        `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(clean)}?format=json`
      );
      if (!resp.ok) throw new Error('NHTSA lookup failed');
      const data = (await resp.json()) as {
        Results?: Array<Record<string, string | undefined>>;
      };
      const res = data?.Results?.[0];
      if (!res || (!res.Make && !res.ModelYear)) {
        setFormError('Could not decode that VIN. Please enter Year, Make, and Model manually.');
        return;
      }
      const baseModel = (res.Model || '').trim();
      const trim = (res.Trim || res.Series || '').trim();
      const rawDecodedMake = (res.Make || '').trim();
      setYear((res.ModelYear || '').trim());
      setMake(findCanonicalVehicleMake(rawDecodedMake) || toTitleCase(rawDecodedMake));
      setModel([baseModel, trim].filter(Boolean).join(' ').trim());
      setEngine(formatEngineFromNHTSA(res));
      setDriveType((res.DriveType || '').trim());
      setFuelType((res.FuelTypePrimary || '').trim());
      onShowToast('Vehicle specs decoded from VIN!');
    } catch {
      setFormError('Could not reach NHTSA VIN decoder. Please fill in your vehicle details manually.');
    } finally {
      setDecodingVin(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanYear = year.replace(/\D/g, '').slice(0, 4);
    if (cleanYear.length !== 4) {
      setFormError('Please enter a valid 4-digit vehicle year (e.g. 2020).');
      return;
    }
    if (!make.trim() || make.trim().toLowerCase() === OTHER_VEHICLE_MAKE.toLowerCase()) {
      setFormError('Please select a vehicle Make (or specify your make if you selected Other).');
      return;
    }
    if (!model.trim()) {
      setFormError('Please enter your vehicle Model.');
      return;
    }
    if (!engine.trim()) {
      setFormError('Please enter your vehicle engine size/type (e.g. 1.5L I4 or 2.7L V6).');
      return;
    }

    setSaving(true);
    try {
      const payload = sanitizeGarageVehicleInput({
        nickname,
        vin,
        year: cleanYear,
        make,
        model,
        engine,
        driveType,
        fuelType,
        lastMileage: parseMileageValue(mileageDisplay),
        preferredPackage,
        preferredOilType,
        preferredPartsOption,
        savedAddress,
      });
      await onSaveVehicle(payload, editingId || undefined);
      setFormOpen(false);
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save vehicle.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="my-garage-section" className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl p-5 sm:p-6 chrome-border">
        <div>
          <h2 className="font-slab text-xl sm:text-2xl font-black text-navy flex items-center gap-2">
            <Car className="w-5 h-5 text-crimson shrink-0" aria-hidden="true" />
            <span>My Garage</span>
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-navy/10 text-navy tabular-nums">
              {vehicles.length} {vehicles.length === 1 ? 'Vehicle' : 'Vehicles'}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Save your family vehicles once—hit <strong>Book Now</strong> anytime to autofill your
            entire booking form, update your mileage, and submit in seconds.
          </p>
        </div>

        {!formOpen && (
          <button
            type="button"
            data-testid="add-garage-vehicle-btn"
            onClick={openAddForm}
            className="inline-flex items-center justify-center gap-1.5 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl shadow transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add New Vehicle</span>
          </button>
        )}
      </div>

      {/* Add / Edit Vehicle Form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          data-testid="garage-vehicle-form"
          className="bg-white rounded-3xl p-5 sm:p-7 border-2 border-navy/20 shadow-lg space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
            <div>
              <h3 className="font-slab text-lg font-black text-navy">
                {editingId ? 'Edit Saved Vehicle' : 'Add a Vehicle to My Garage'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Decode by 17-digit VIN or enter vehicle details manually.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              aria-label="Cancel vehicle form"
              className="p-2 rounded-lg text-slate-500 hover:text-navy hover:bg-slate-100"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* VIN Auto-Decode Bar */}
          <div className="bg-offwhite rounded-2xl p-4 border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="garageVin" className="block text-xs font-bold text-navy">
                17-Digit VIN{' '}
                <span className="font-normal text-slate-600">
                  (Recommended — required when submitting quotes; auto-fills specs)
                </span>
              </label>
              <span
                className={`text-xs font-mono font-bold tabular-nums ${
                  isValidVin(vin) ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {vin.length}/17
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="garageVin"
                type="text"
                maxLength={17}
                value={vin}
                onChange={(e) => setVin(sanitizeVin(e.target.value))}
                placeholder="e.g. 2HKRW2H58LH601234"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
              <button
                type="button"
                disabled={decodingVin}
                onClick={() => void handleDecodeVin()}
                className="inline-flex items-center justify-center gap-1.5 bg-navy hover:bg-navy-light disabled:opacity-60 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors whitespace-nowrap"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>{decodingVin ? 'Decoding...' : 'Decode VIN'}</span>
              </button>
            </div>
          </div>

          {/* Core Vehicle Fields */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-start">
            <div>
              <label htmlFor="garageYear" className="block text-xs font-bold text-navy mb-1">
                Year *
              </label>
              <input
                id="garageYear"
                type="text"
                required
                maxLength={4}
                value={year}
                onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="2020"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none tabular-nums"
              />
            </div>
            <VehicleMakeField
              id="garageMake"
              customInputId="garageMakeCustom"
              label="Make"
              customLabel="Specify Make"
              required
              value={make}
              onChange={setMake}
              labelClassName="block text-xs font-bold text-navy mb-1"
              selectClassName="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              inputClassName="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
            />
            <div>
              <label htmlFor="garageModel" className="block text-xs font-bold text-navy mb-1">
                Model &amp; Trim *
              </label>
              <input
                id="garageModel"
                type="text"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="CR-V EX"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
            </div>
            <div>
              <label htmlFor="garageEngine" className="block text-xs font-bold text-navy mb-1">
                Engine *
              </label>
              <input
                id="garageEngine"
                type="text"
                required
                value={engine}
                onChange={(e) => setEngine(e.target.value)}
                placeholder="1.5L I4 Turbo"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="garageNickname" className="block text-xs font-bold text-navy mb-1">
                Nickname <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                id="garageNickname"
                type="text"
                maxLength={50}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Family SUV or Work Truck"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              />
            </div>
            <div>
              <label htmlFor="garageMileage" className="block text-xs font-bold text-navy mb-1">
                Current Mileage
              </label>
              <input
                id="garageMileage"
                type="text"
                inputMode="numeric"
                value={mileageDisplay}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  setMileageDisplay(digits ? formatNumberWithCommas(parseInt(digits, 10)) : '');
                }}
                placeholder="e.g. 54,200"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="garagePackage" className="block text-xs font-bold text-navy mb-1">
                Preferred Service Package
              </label>
              <select
                id="garagePackage"
                value={preferredPackage}
                onChange={(e) => setPreferredPackage(e.target.value as PackageName)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              >
                <option value="Full Service Package">Full Service Package ($50 Labor)</option>
                <option value="Basic Service">Basic Service ($35 Labor)</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="garageOilType" className="block text-xs font-bold text-navy mb-1">
                Preferred Oil Type
              </label>
              <select
                id="garageOilType"
                value={preferredOilType}
                onChange={(e) => setPreferredOilType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              >
                {OIL_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="garagePartsOption" className="block text-xs font-bold text-navy mb-1">
                Default Oil &amp; Filter Supply
              </label>
              <select
                id="garagePartsOption"
                value={preferredPartsOption}
                onChange={(e) => setPreferredPartsOption(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
              >
                {PARTS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="garageAddress" className="block text-xs font-bold text-navy mb-1">
              Default Driveway / Workplace Address{' '}
              <span className="font-normal text-slate-400">(Optional — autofills when booking)</span>
            </label>
            <input
              id="garageAddress"
              type="text"
              value={savedAddress}
              onChange={(e) => setSavedAddress(e.target.value)}
              placeholder="e.g. 123 Maple St, South Jordan, UT 84095"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy focus:ring-2 focus:ring-navy/20 outline-none"
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-crimson"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="save-garage-vehicle-submit"
              className="inline-flex items-center gap-1.5 bg-navy hover:bg-navy-light disabled:opacity-60 text-white font-extrabold text-xs sm:text-sm px-5 py-2.5 rounded-xl shadow transition-colors"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save to My Garage'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Vehicle Cards List */}
      {vehicles.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 sm:p-10 chrome-border text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-navy/10 text-navy flex items-center justify-center mx-auto">
            <Car className="w-7 h-7 text-crimson" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-slab text-xl font-black text-navy">Your Garage is Empty</h3>
            <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
              Add your household vehicles here (or check &ldquo;Save to My Garage&rdquo; during
              booking) so your next oil change takes just one tap.
            </p>
          </div>
          {!formOpen && (
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm px-5 py-3 rounded-xl shadow transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Your First Vehicle</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {vehicles.map((v) => {
            const title = `${v.year} ${v.make} ${v.model}`;
            const isDeleting = confirmDeleteId === v.id;
            return (
              <article
                key={v.id}
                data-testid="garage-vehicle-card"
                className="bg-white rounded-2xl p-5 chrome-border shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {v.nickname && (
                        <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-crimson bg-crimson/10 px-2 py-0.5 rounded-md mb-1">
                          {v.nickname}
                        </span>
                      )}
                      <h3 className="font-slab text-lg font-black text-navy leading-snug">
                        {title}
                      </h3>
                      <p className="text-xs text-slate-600 font-medium mt-0.5">
                        {v.engine || 'Engine not specified'}
                        {v.driveType ? ` · ${v.driveType}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(v)}
                        aria-label={`Edit ${title}`}
                        className="p-2 rounded-lg text-slate-500 hover:text-navy hover:bg-slate-100 transition-colors"
                      >
                        <Edit3 className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(isDeleting ? null : v.id)}
                        aria-label={`Remove ${title} from garage`}
                        className="p-2 rounded-lg text-slate-500 hover:text-crimson hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="bg-offwhite rounded-xl px-3 py-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Gauge className="w-3 h-3 text-navy" aria-hidden="true" />
                        Last Mileage
                      </span>
                      <span className="font-bold text-navy tabular-nums block mt-0.5">
                        {v.lastMileage > 0 ? `${v.lastMileage.toLocaleString()} mi` : 'Not recorded'}
                      </span>
                    </div>
                    <div className="bg-offwhite rounded-xl px-3 py-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Wrench className="w-3 h-3 text-crimson" aria-hidden="true" />
                        Saved Setup
                      </span>
                      <span className="font-bold text-navy block mt-0.5 truncate">
                        {v.preferredPackage === 'Basic Service' ? 'Basic ($35)' : 'Full ($50)'} ·{' '}
                        {v.preferredOilType}
                      </span>
                    </div>
                  </div>

                  {v.vin && (
                    <p className="text-[11px] font-mono text-slate-500">
                      VIN: <span className="font-bold text-slate-700">{v.vin}</span>
                    </p>
                  )}

                  {v.savedAddress && (
                    <p className="text-xs text-slate-600 flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-crimson shrink-0" aria-hidden="true" />
                      <span className="truncate">{v.savedAddress}</span>
                    </p>
                  )}
                </div>

                {isDeleting ? (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-crimson">Remove this vehicle?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-xs font-bold text-slate-600 hover:text-navy px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteVehicle(v.id);
                          setConfirmDeleteId(null);
                        }}
                        className="text-xs font-extrabold text-white bg-crimson hover:bg-crimson-dark px-3 py-1.5 rounded-lg"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="garage-book-now-btn"
                    onClick={() => onBookVehicle(v)}
                    aria-label={`Book Now for ${title}`}
                    className="w-full inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-xs sm:text-sm px-4 py-3 rounded-xl shadow transition-colors"
                  >
                    <span>Book Now — Autofill &amp; Update Mileage</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
