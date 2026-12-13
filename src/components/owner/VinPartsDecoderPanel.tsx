import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  ExternalLink,
  Gauge,
  Loader2,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { Appointment, VinPartsLookupResult } from '../../types/booking';
import { sanitizeVin } from '../../utils/bookingLogic';

interface VinPartsDecoderPanelProps {
  appointment: Appointment;
  onApplySpecsToInvoice: (result: VinPartsLookupResult) => void;
  onShowToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function VinPartsDecoderPanel({
  appointment,
  onApplySpecsToInvoice,
  onShowToast,
}: VinPartsDecoderPanelProps) {
  const [vinInput, setVinInput] = useState<string>(() => sanitizeVin(appointment.vin || ''));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VinPartsLookupResult | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [copiedPart, setCopiedPart] = useState<string | null>(null);

  const cleanVin = sanitizeVin(vinInput);
  const hasValidVin = cleanVin.length === 17;
  const hasVehicleFallback = Boolean(
    appointment.year.trim() && appointment.make.trim() && appointment.model.trim()
  );

  const handleDecode = async () => {
    if (!hasValidVin && !hasVehicleFallback) {
      setError('Enter a 17-character VIN (or ensure Year, Make & Model are filled) to decode specs.');
      return;
    }

    setLoading(true);
    setError(null);
    setCollapsed(false);

    try {
      const resp = await fetch('/api/vin-parts-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vin: hasValidVin ? cleanVin : '',
          year: appointment.year,
          make: appointment.make,
          model: appointment.model,
          engine: appointment.engine,
        }),
      });

      const payload = (await resp.json().catch(() => null)) as
        | (VinPartsLookupResult & { error?: string })
        | null;

      if (!resp.ok || !payload || payload.error) {
        throw new Error(
          payload?.error || `Parts lookup failed (HTTP ${resp.status}). Please retry.`
        );
      }

      setResult(payload);
      onShowToast(
        `Decoded factory parts & specs for ${payload.vehicle.year} ${payload.vehicle.make} ${payload.vehicle.model}.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not decode parts right now. Please try again.';
      setError(msg);
      onShowToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyPart = async (partNumber: string, label: string) => {
    const trimmed = partNumber.trim();
    if (!trimmed) return;
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopiedPart(trimmed);
      onShowToast(`Copied ${label}: ${trimmed}`, 'info');
      setTimeout(() => setCopiedPart((cur) => (cur === trimmed ? null : cur)), 1600);
    } catch {
      onShowToast(`${label}: ${trimmed}`, 'info');
    }
  };

  return (
    <div
      className="rounded-xl border border-slate-300 bg-white overflow-hidden shadow-xs"
      data-testid={`vin-decoder-panel-${appointment.id}`}
    >
      {/* Top Action Bar */}
      <div className="bg-navy text-white px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-crimson/25 border border-crimson-light/40 flex items-center justify-center shrink-0">
            <Wrench className="w-4 h-4 text-crimson-light" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h4 className="font-slab font-extrabold text-sm text-white leading-tight">
              VIN Factory Parts &amp; Service Specs Decoder
            </h4>
            <p className="text-[11px] text-chrome mt-0.5">
              Official NHTSA VIN decode + OEM part cross-references, oil capacity, wiper sizes &amp;
              tire PSI
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`vin-lookup-input-${appointment.id}`} className="sr-only">
            17-digit VIN for parts lookup
          </label>
          <input
            id={`vin-lookup-input-${appointment.id}`}
            type="text"
            maxLength={17}
            value={vinInput}
            onChange={(e) => setVinInput(sanitizeVin(e.target.value))}
            placeholder="17-digit VIN..."
            className="w-44 sm:w-48 bg-navy-dark/80 border border-slate-600 rounded-lg px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-400 uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-crimson-light"
          />

          <button
            type="button"
            disabled={loading || (!hasValidVin && !hasVehicleFallback)}
            onClick={() => void handleDecode()}
            className="inline-flex items-center justify-center gap-1.5 bg-crimson hover:bg-crimson-dark disabled:opacity-50 text-white font-extrabold text-xs px-3.5 py-2 rounded-lg shadow transition-colors whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Decoding VIN &amp; Parts...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {hasValidVin
                    ? 'Decode Factory Parts & Specs (VIN)'
                    : 'Look Up Parts & Specs (Y/M/M)'}
                </span>
              </>
            )}
          </button>

          {result && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand decoded parts specs' : 'Collapse decoded parts specs'}
              className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-2.5 py-2 rounded-lg transition-colors"
            >
              {collapsed ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Show</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hide</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Loading Indicator */}
      {loading && (
        <div className="px-4 py-4 bg-slate-50 border-t border-slate-200 flex items-center gap-3 text-xs text-navy">
          <Loader2 className="w-4 h-4 text-crimson animate-spin shrink-0" aria-hidden="true" />
          <span>
            Querying NHTSA vPIC VIN specs and cross-referencing factory OEM part numbers, oil
            capacity, wiper sizes, and recommended cold tire pressures...
          </span>
        </div>
      )}

      {/* Error Message */}
      {error && !loading && (
        <div
          role="alert"
          className="px-4 py-3 bg-red-50 border-t border-red-200 flex items-start gap-2 text-xs text-crimson font-semibold"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Decoded Results */}
      {result && !collapsed && (
        <div className="p-4 sm:p-5 bg-slate-50/70 space-y-4 border-t border-slate-200">
          {/* Verified Vehicle Banner + 1-Click Fill Invoice */}
          <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                Decoded Vehicle Specs {result.vehicle.vin ? `· VIN ${result.vehicle.vin}` : ''}
              </p>
              <p className="font-slab font-extrabold text-sm sm:text-base text-navy mt-0.5">
                {[result.vehicle.year, result.vehicle.make, result.vehicle.model, result.vehicle.trim]
                  .filter(Boolean)
                  .join(' ')}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {[
                  result.vehicle.engine,
                  result.vehicle.engineModel ? `Code: ${result.vehicle.engineModel}` : '',
                  result.vehicle.driveType,
                  result.vehicle.fuelType,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onApplySpecsToInvoice(result)}
              className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Fill Specs Into Invoice</span>
            </button>
          </div>

          {/* 4-Card Parts & Fluid Matrix */}
          <div className="grid sm:grid-cols-2 gap-3">
            {/* Motor Oil */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-crimson">
                Motor Oil Specification
              </p>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-slab text-lg font-black text-navy">
                  {result.oil.viscosity || 'Verify manual'}
                </span>
                <span className="text-xs font-extrabold text-navy bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-md tabular-nums">
                  {result.oil.capacityQuarts
                    ? `${result.oil.capacityQuarts} Quarts`
                    : 'Verify capacity'}
                </span>
              </div>
              {result.oil.oilType && (
                <p className="text-xs text-slate-700">
                  <strong className="text-navy">Type:</strong> {result.oil.oilType}
                </p>
              )}
              {result.oil.oemSpec && (
                <p className="text-xs text-slate-700">
                  <strong className="text-navy">OEM Spec:</strong> {result.oil.oemSpec}
                </p>
              )}
              {result.oil.capacityNote && (
                <p className="text-[11px] text-slate-500">{result.oil.capacityNote}</p>
              )}
            </div>

            {/* Oil Filter */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-crimson">
                  Oil Filter (OEM &amp; Cross-Refs)
                </p>
                {result.oilFilter.filterStyle && (
                  <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                    {result.oilFilter.filterStyle}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <div className="text-xs min-w-0">
                  <span className="text-slate-500 font-semibold">
                    {result.oilFilter.oemBrand || 'Factory OEM'}:{' '}
                  </span>
                  <span className="font-mono font-extrabold text-navy">
                    {result.oilFilter.oemPartNumber || 'Verify by VIN'}
                  </span>
                </div>
                {result.oilFilter.oemPartNumber && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyPart(result.oilFilter.oemPartNumber, 'OEM Oil Filter')
                    }
                    className="text-[11px] font-bold text-navy hover:text-crimson inline-flex items-center gap-1 shrink-0"
                    aria-label="Copy OEM oil filter part number"
                  >
                    {copiedPart === result.oilFilter.oemPartNumber ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <ClipboardCopy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
              {result.oilFilter.crossReferences.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.oilFilter.crossReferences.map((ref, idx) => (
                    <button
                      key={`${ref.brand}-${ref.partNumber}-${idx}`}
                      type="button"
                      onClick={() => void handleCopyPart(ref.partNumber, `${ref.brand} Oil Filter`)}
                      className="text-[11px] bg-white hover:bg-slate-100 border border-slate-200 rounded-md px-2 py-1 text-left transition-colors"
                      title="Click to copy part number"
                    >
                      <span className="font-bold text-slate-600">{ref.brand}:</span>{' '}
                      <span className="font-mono font-bold text-navy">{ref.partNumber}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Engine Air Filter */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-crimson">
                Engine Air Filter (OEM &amp; Cross-Refs)
              </p>
              <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                <div className="text-xs min-w-0">
                  <span className="text-slate-500 font-semibold">
                    {result.airFilter.oemBrand || 'Factory OEM'}:{' '}
                  </span>
                  <span className="font-mono font-extrabold text-navy">
                    {result.airFilter.oemPartNumber || 'Verify by VIN'}
                  </span>
                </div>
                {result.airFilter.oemPartNumber && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyPart(result.airFilter.oemPartNumber, 'OEM Air Filter')
                    }
                    className="text-[11px] font-bold text-navy hover:text-crimson inline-flex items-center gap-1 shrink-0"
                    aria-label="Copy OEM air filter part number"
                  >
                    {copiedPart === result.airFilter.oemPartNumber ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <ClipboardCopy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
              {result.airFilter.crossReferences.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.airFilter.crossReferences.map((ref, idx) => (
                    <button
                      key={`${ref.brand}-${ref.partNumber}-${idx}`}
                      type="button"
                      onClick={() => void handleCopyPart(ref.partNumber, `${ref.brand} Air Filter`)}
                      className="text-[11px] bg-white hover:bg-slate-100 border border-slate-200 rounded-md px-2 py-1 text-left transition-colors"
                      title="Click to copy part number"
                    >
                      <span className="font-bold text-slate-600">{ref.brand}:</span>{' '}
                      <span className="font-mono font-bold text-navy">{ref.partNumber}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Wiper Blades (Left & Right Separate) */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-crimson">
                  Wiper Blades (Left &amp; Right)
                </p>
                {result.wipers.armType && (
                  <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                    {result.wipers.armType}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Left (Driver)
                  </span>
                  <span className="font-slab font-extrabold text-sm text-navy">
                    {result.wipers.driverSizeInches || 'Verify'}
                  </span>
                  {result.wipers.driverOemPartNumber && (
                    <span className="block font-mono text-[10px] text-slate-600 truncate">
                      OEM: {result.wipers.driverOemPartNumber}
                    </span>
                  )}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Right (Passenger)
                  </span>
                  <span className="font-slab font-extrabold text-sm text-navy">
                    {result.wipers.passengerSizeInches || 'Verify'}
                  </span>
                  {result.wipers.passengerOemPartNumber && (
                    <span className="block font-mono text-[10px] text-slate-600 truncate">
                      OEM: {result.wipers.passengerOemPartNumber}
                    </span>
                  )}
                </div>
              </div>
              {result.wipers.rearSizeInches &&
                result.wipers.rearSizeInches.toLowerCase() !== 'none' && (
                  <p className="text-[11px] text-slate-600">
                    <strong className="text-navy">Rear Wiper:</strong> {result.wipers.rearSizeInches}
                  </p>
                )}
              {result.wipers.crossReferences.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.wipers.crossReferences.map((ref, idx) => (
                    <span
                      key={`${ref.brand}-${ref.partNumber}-${idx}`}
                      className="text-[11px] bg-white border border-slate-200 rounded-md px-2 py-0.5"
                    >
                      <span className="font-bold text-slate-600">{ref.brand}:</span>{' '}
                      <span className="font-mono font-bold text-navy">{ref.partNumber}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Tire Pressure & Torque Service Specs Strip */}
          <div className="grid md:grid-cols-2 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-navy flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-crimson" aria-hidden="true" />
                <span>Recommended Cold Tire Pressure</span>
              </p>
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Front</span>
                  <span className="font-slab font-extrabold text-sm text-navy tabular-nums">
                    {result.tirePressure.frontPsi || 'Door jamb'}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Rear</span>
                  <span className="font-slab font-extrabold text-sm text-navy tabular-nums">
                    {result.tirePressure.rearPsi || 'Door jamb'}
                  </span>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Spare</span>
                  <span className="font-slab font-extrabold text-sm text-navy tabular-nums">
                    {result.tirePressure.sparePsi || 'N/A'}
                  </span>
                </div>
              </div>
              {result.tirePressure.note && (
                <p className="text-[11px] text-slate-500">{result.tirePressure.note}</p>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-navy">
                Torque &amp; Drain Plug Specs
              </p>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs pt-0.5">
                <div>
                  <dt className="text-[10px] font-bold uppercase text-slate-500">Drain Plug Torque</dt>
                  <dd className="font-semibold text-navy">
                    {result.serviceSpecs.drainPlugTorque || 'Verify spec'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase text-slate-500">
                    Crush Washer / Gasket
                  </dt>
                  <dd className="font-semibold text-navy">
                    {result.serviceSpecs.drainPlugGasket || 'Inspect / replace'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase text-slate-500">
                    Filter Housing Torque
                  </dt>
                  <dd className="font-semibold text-navy">
                    {result.serviceSpecs.filterHousingTorque || 'Hand-tight + 3/4 turn'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase text-slate-500">Lug Nut Torque</dt>
                  <dd className="font-semibold text-navy">
                    {result.serviceSpecs.lugNutTorque || 'Verify spec'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Mechanic Notes */}
          {result.mechanicNotes.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-1">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                Mechanic Service Tips
              </p>
              <ul className="list-disc pl-4 space-y-0.5 text-xs text-amber-950">
                {result.mechanicNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Grounding Sources + Disclaimer */}
          <div className="flex flex-col gap-2 pt-1 border-t border-slate-200">
            {result.sources.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-slate-500">Sources:</span>
                {result.sources.map((src, idx) => (
                  <a
                    key={`${src.uri}-${idx}`}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 bg-white hover:bg-slate-100 border border-slate-200 text-navy font-semibold px-2 py-0.5 rounded-md transition-colors max-w-[220px]"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
            <p className="text-[11px] text-slate-500 italic">{result.disclaimer}</p>
          </div>
        </div>
      )}
    </div>
  );
}
