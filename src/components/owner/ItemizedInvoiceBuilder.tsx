import { useState } from 'react';
import { AlertTriangle, MapPin, RotateCcw } from 'lucide-react';
import type { Appointment, QuoteLineItems } from '../../types/booking';
import {
  computeItemizedPartsTotal,
  formatCurrency,
  isMechanicProvidingParts,
  resolveAddonSupply,
} from '../../utils/bookingLogic';
import {
  INVOICE_AIR_FILTER_BRAND_OPTIONS,
  INVOICE_OIL_BRAND_OPTIONS,
  INVOICE_OIL_FILTER_BRAND_OPTIONS,
  INVOICE_WIPER_BLADE_BRAND_OPTIONS,
  OIL_VISCOSITY_SUGGESTIONS,
  OTHER_BRAND_OPTION,
  WIPER_SIZE_OPTIONS,
  ZERO_LABOR_ADDONS,
} from '../../utils/constants';
import { siteConfig } from '../../config/siteConfig';
import { computeQuoteTotal } from '../../utils/ownerLogic';
import {
  formatCustomerTravelLine,
  type TravelFeeBreakdown,
} from '../../utils/travelFeeLogic';

interface ItemizedInvoiceBuilderProps {
  appointment: Appointment;
  laborInput: string;
  onLaborInputChange: (value: string) => void;
  flatTravelFeeInput: string;
  onFlatTravelFeeChange: (value: string) => void;
  travelFeeWaived: boolean;
  onTravelFeeWaivedChange: (waived: boolean) => void;
  travelBreakdown: TravelFeeBreakdown;
  quoteLineItems: QuoteLineItems;
  onChangeLineItems: (next: QuoteLineItems) => void;
  mechanicNote: string;
  onMechanicNoteChange: (value: string) => void;
}

function MoneyInput({
  id,
  value,
  max,
  disabled,
  onChange,
  ariaLabel,
}: {
  id: string;
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (num: number) => void;
  ariaLabel?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState<string>(value ? String(value) : '');

  const displayValue = focused ? raw : value > 0 ? value.toFixed(2) : '';

  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400"
      >
        $
      </span>
      <input
        id={id}
        aria-label={ariaLabel}
        type="number"
        min="0"
        max={max}
        step="0.01"
        disabled={disabled}
        placeholder="0.00"
        value={displayValue}
        onFocus={() => {
          setFocused(true);
          setRaw(value > 0 ? String(value) : '');
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onChange={(e) => {
          const text = e.target.value;
          setRaw(text);
          const parsed = parseFloat(text);
          if (!Number.isFinite(parsed) || parsed < 0) {
            onChange(0);
          } else {
            onChange(Number(Math.min(max, parsed).toFixed(2)));
          }
        }}
        className="w-full bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-300 rounded-lg pl-6 pr-2.5 py-2 text-xs sm:text-sm font-bold text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
      />
    </div>
  );
}

export function ItemizedInvoiceBuilder({
  appointment,
  laborInput,
  onLaborInputChange,
  flatTravelFeeInput,
  onFlatTravelFeeChange,
  travelFeeWaived,
  onTravelFeeWaivedChange,
  travelBreakdown,
  quoteLineItems,
  onChangeLineItems,
  mechanicNote,
  onMechanicNoteChange,
}: ItemizedInvoiceBuilderProps) {
  const parsedLabor = Math.max(0, Math.min(500, parseFloat(laborInput) || 0));
  const partsSubtotal = computeItemizedPartsTotal(quoteLineItems);
  const grandTotal = computeQuoteTotal(
    parsedLabor,
    partsSubtotal,
    travelBreakdown.finalTravelFee
  );

  const customerProvidingOil = !isMechanicProvidingParts(appointment.partsOption);
  const airFilterRequested = appointment.addons.includes(ZERO_LABOR_ADDONS[0].value);
  const wipersRequested = appointment.addons.includes(ZERO_LABOR_ADDONS[1].value);
  const airSupply = resolveAddonSupply(appointment.airFilterSupply, appointment.partsOption);
  const wiperSupply = resolveAddonSupply(appointment.wiperSupply, appointment.partsOption);
  const isOverriddenFromZoneDefault =
    !travelFeeWaived &&
    travelBreakdown.zoneId !== 'zone-3' &&
    flatTravelFeeInput.trim() !== '' &&
    Number(flatTravelFeeInput) !== travelBreakdown.calculatedTravelFee;

  const customerTravelPreview = formatCustomerTravelLine({
    finalTravelFee: travelBreakdown.finalTravelFee,
    travelFeeWaived: travelBreakdown.travelFeeWaived,
    zoneId: travelBreakdown.zoneId,
    isCustomQuote: travelBreakdown.isCustomQuote,
  });

  const viscosityListId = `oil-viscosity-list-${appointment.id}`;

  const updateOil = (patch: Partial<QuoteLineItems['oil']>) => {
    onChangeLineItems({
      ...quoteLineItems,
      oil: { ...quoteLineItems.oil, ...patch },
    });
  };

  const updateOilFilter = (patch: Partial<QuoteLineItems['oilFilter']>) => {
    onChangeLineItems({
      ...quoteLineItems,
      oilFilter: { ...quoteLineItems.oilFilter, ...patch },
    });
  };

  const updateAirFilter = (patch: Partial<QuoteLineItems['airFilter']>) => {
    onChangeLineItems({
      ...quoteLineItems,
      airFilter: { ...quoteLineItems.airFilter, ...patch },
    });
  };

  const updateWiperLeft = (patch: Partial<QuoteLineItems['wiperLeft']>) => {
    onChangeLineItems({
      ...quoteLineItems,
      wiperLeft: { ...quoteLineItems.wiperLeft, ...patch },
    });
  };

  const updateWiperRight = (patch: Partial<QuoteLineItems['wiperRight']>) => {
    onChangeLineItems({
      ...quoteLineItems,
      wiperRight: { ...quoteLineItems.wiperRight, ...patch },
    });
  };

  return (
    <div className="space-y-3" data-testid={`itemized-invoice-builder-${appointment.id}`}>
      <datalist id={viscosityListId}>
        {OIL_VISCOSITY_SUGGESTIONS.map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>

      {/* Row 1: Service Package Labor + Live Totals */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 grid sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-4">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Line 1 · Service Package Labor
          </p>
          <p className="text-xs font-bold text-navy mt-0.5">{appointment.packageType}</p>
        </div>
        <div className="sm:col-span-2">
          <label
            htmlFor={`labor-${appointment.id}`}
            className="block text-[11px] font-bold text-navy mb-1"
          >
            Labor ($)
          </label>
          <input
            id={`labor-${appointment.id}`}
            type="number"
            min="0"
            max="500"
            step="0.01"
            value={laborInput}
            onChange={(e) => onLaborInputChange(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-sm font-bold text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
          />
        </div>
        <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-center">
          <span className="block text-[10px] font-bold uppercase text-slate-500">Travel</span>
          <span
            className={`font-slab text-sm font-extrabold tabular-nums ${
              travelBreakdown.travelFeeWaived
                ? 'text-emerald-700'
                : travelBreakdown.finalTravelFee > 0
                  ? 'text-crimson'
                  : 'text-emerald-700'
            }`}
            data-testid={`invoice-travel-total-${appointment.id}`}
          >
            ${formatCurrency(travelBreakdown.finalTravelFee)}
          </span>
        </div>
        <div className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-center">
          <span className="block text-[10px] font-bold uppercase text-slate-500">Parts</span>
          <span className="font-slab text-sm font-extrabold text-navy tabular-nums">
            ${formatCurrency(partsSubtotal)}
          </span>
        </div>
        <div className="sm:col-span-2 bg-navy text-white rounded-lg px-2.5 py-2 text-center border border-slate-700">
          <span className="block text-[10px] font-bold uppercase text-chrome">Final Total</span>
          <span
            className="font-slab text-base font-black text-white tabular-nums"
            data-testid={`invoice-grand-total-${appointment.id}`}
          >
            ${formatCurrency(grandTotal)}
          </span>
        </div>
      </div>

      {/* Line 2: Flat Service Zone & Mobile Travel Fee */}
      <div
        className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
          travelBreakdown.isCustomQuote
            ? 'bg-amber-50/70 border-amber-300'
            : travelBreakdown.finalTravelFee > 0
              ? 'bg-white border-navy/25'
              : 'bg-white border-slate-200'
        }`}
        data-testid={`travel-fee-section-${appointment.id}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Line 2 · Flat Service Zone &amp; Travel Fee ($0 Zone 1 · +$20 Zone 2 · Custom Zone 3)
            </p>
            <p className="text-xs text-slate-700 mt-0.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-crimson shrink-0" aria-hidden="true" />
              <span className="font-semibold text-navy truncate">{appointment.address}</span>
            </p>
          </div>
          {travelBreakdown.travelFeeWaived ? (
            <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900 border border-emerald-300">
              Travel Fee Waived ($0.00)
            </span>
          ) : travelBreakdown.isCustomQuote ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-amber-100 text-amber-950 border border-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
              <span>Zone 3 Out-of-Area — Set Custom Flat Fee Below</span>
            </span>
          ) : travelBreakdown.finalTravelFee === 0 ? (
            <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
              {travelBreakdown.zoneName} · Included ($0)
            </span>
          ) : (
            <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-md bg-red-50 text-crimson border border-red-200 tabular-nums">
              {travelBreakdown.zoneId === 'zone-3'
                ? `Zone 3 Custom Flat Fee: +$${formatCurrency(travelBreakdown.finalTravelFee)}`
                : `Flat Travel Fee: +$${formatCurrency(travelBreakdown.finalTravelFee)}`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-5">
            <span className="block text-[11px] font-bold text-slate-600 mb-1">
              Quick Flat Zone Presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {siteConfig.ownerTravelFeePresets.map((preset) => {
                const isActive =
                  !travelFeeWaived &&
                  !travelBreakdown.isCustomQuote &&
                  travelBreakdown.finalTravelFee === preset.amount;
                return (
                  <button
                    key={preset.zoneId}
                    type="button"
                    data-testid={`travel-preset-${preset.amount}-${appointment.id}`}
                    onClick={() => {
                      onTravelFeeWaivedChange(false);
                      onFlatTravelFeeChange(String(preset.amount));
                    }}
                    className={`px-2.5 py-2 rounded-lg text-xs font-extrabold border transition-colors ${
                      isActive
                        ? 'bg-navy text-white border-navy'
                        : 'bg-slate-50 hover:bg-slate-100 text-navy border-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              Matched: <strong className="text-navy">{travelBreakdown.zoneName}</strong>
              {travelBreakdown.matchedCity ? ` (${travelBreakdown.matchedCity})` : ''}
            </p>
          </div>

          <div className="sm:col-span-4">
            <div className="flex items-center justify-between gap-1 mb-1">
              <label
                htmlFor={`travel-override-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600"
              >
                Flat Travel Fee ($)
              </label>
              {isOverriddenFromZoneDefault && (
                <button
                  type="button"
                  onClick={() => onFlatTravelFeeChange(String(travelBreakdown.calculatedTravelFee))}
                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-crimson hover:underline"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Zone Default (${travelBreakdown.calculatedTravelFee})</span>
                </button>
              )}
            </div>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400"
              >
                $
              </span>
              <input
                id={`travel-override-${appointment.id}`}
                data-testid={`travel-fee-override-${appointment.id}`}
                type="number"
                min="0"
                max="2000"
                step="0.01"
                disabled={travelFeeWaived}
                placeholder={
                  travelBreakdown.zoneId === 'zone-3'
                    ? 'Enter custom flat $ (e.g. 35)'
                    : travelBreakdown.calculatedTravelFee.toFixed(2)
                }
                value={travelFeeWaived ? '0.00' : flatTravelFeeInput}
                onChange={(e) => onFlatTravelFeeChange(e.target.value)}
                className="w-full bg-white disabled:bg-slate-100 disabled:text-slate-400 border border-slate-300 rounded-lg pl-6 pr-2.5 py-2 text-xs sm:text-sm font-bold text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>
          </div>

          <div className="sm:col-span-3">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50/70 px-3 py-2 cursor-pointer transition-colors">
              <input
                type="checkbox"
                data-testid={`travel-fee-waive-${appointment.id}`}
                checked={travelFeeWaived}
                onChange={(e) => onTravelFeeWaivedChange(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 rounded shrink-0"
              />
              <span className="text-xs font-extrabold text-navy leading-tight">
                Waive Travel Fee ($0.00)
                <span className="block text-[10px] font-normal text-slate-500">
                  Multi-car / neighbor stack
                </span>
              </span>
            </label>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Customer Quote Line:
          </span>
          <span
            className="font-semibold text-navy tabular-nums"
            data-testid={`travel-customer-preview-${appointment.id}`}
          >
            {customerTravelPreview}
          </span>
        </div>
      </div>

      {/* Line 2: Motor Oil */}
      <div
        className={`rounded-xl border p-3.5 transition-colors ${
          quoteLineItems.oil.included
            ? 'bg-white border-slate-200'
            : 'bg-slate-100/70 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={quoteLineItems.oil.included}
              onChange={(e) => updateOil({ included: e.target.checked })}
              className="w-4 h-4 accent-crimson rounded"
            />
            <span className="font-slab font-extrabold text-xs sm:text-sm text-navy">
              Motor Oil
            </span>
          </label>
          <span className="text-[11px] font-semibold text-slate-500">
            {quoteLineItems.oil.included
              ? `Requested: ${appointment.oilType}`
              : customerProvidingOil
                ? 'Customer providing own oil ($0.00)'
                : 'Excluded from parts quote ($0.00)'}
          </span>
        </div>

        {quoteLineItems.oil.included && (
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
            <div className="col-span-1 sm:col-span-2">
              <label
                htmlFor={`oil-quarts-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Quarts Needed
              </label>
              <input
                id={`oil-quarts-${appointment.id}`}
                type="text"
                maxLength={16}
                placeholder="e.g. 5.0"
                value={quoteLineItems.oil.quarts}
                onChange={(e) => updateOil({ quarts: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold text-navy tabular-nums focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            <div className="col-span-1 sm:col-span-2">
              <label
                htmlFor={`oil-viscosity-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Oil Weight
              </label>
              <input
                id={`oil-viscosity-${appointment.id}`}
                type="text"
                list={viscosityListId}
                maxLength={24}
                placeholder="e.g. 0W-20"
                value={quoteLineItems.oil.viscosity}
                onChange={(e) => updateOil({ viscosity: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            <div className="col-span-2 sm:col-span-5">
              <label
                htmlFor={`oil-brand-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Oil Brand Quoted
              </label>
              <select
                id={`oil-brand-${appointment.id}`}
                value={quoteLineItems.oil.brand}
                onChange={(e) => updateOil({ brand: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              >
                {INVOICE_OIL_BRAND_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {quoteLineItems.oil.brand === OTHER_BRAND_OPTION && (
                <input
                  id={`oil-custom-brand-${appointment.id}`}
                  aria-label="Specify custom motor oil brand"
                  type="text"
                  maxLength={60}
                  placeholder="Enter specific oil brand..."
                  value={quoteLineItems.oil.customBrand}
                  onChange={(e) => updateOil({ customBrand: e.target.value })}
                  className="mt-1.5 w-full bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              )}
            </div>

            <div className="col-span-2 sm:col-span-3">
              <label
                htmlFor={`oil-cost-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Oil Cost
              </label>
              <MoneyInput
                id={`oil-cost-${appointment.id}`}
                value={quoteLineItems.oil.cost}
                max={500}
                onChange={(cost) => updateOil({ cost })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Line 3: Oil Filter */}
      <div
        className={`rounded-xl border p-3.5 transition-colors ${
          quoteLineItems.oilFilter.included
            ? 'bg-white border-slate-200'
            : 'bg-slate-100/70 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={quoteLineItems.oilFilter.included}
              onChange={(e) => updateOilFilter({ included: e.target.checked })}
              className="w-4 h-4 accent-crimson rounded"
            />
            <span className="font-slab font-extrabold text-xs sm:text-sm text-navy">
              Oil Filter
            </span>
          </label>
          <span className="text-[11px] font-semibold text-slate-500">
            {quoteLineItems.oilFilter.included
              ? 'Mechanic-supplied oil filter'
              : customerProvidingOil
                ? 'Customer providing own oil filter ($0.00)'
                : 'Excluded from parts quote ($0.00)'}
          </span>
        </div>

        {quoteLineItems.oilFilter.included && (
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
            <div className="col-span-2 sm:col-span-5">
              <label
                htmlFor={`oil-filter-brand-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Oil Filter Brand
              </label>
              <select
                id={`oil-filter-brand-${appointment.id}`}
                value={quoteLineItems.oilFilter.brand}
                onChange={(e) => updateOilFilter({ brand: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              >
                {INVOICE_OIL_FILTER_BRAND_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {quoteLineItems.oilFilter.brand === OTHER_BRAND_OPTION && (
                <input
                  id={`oil-filter-custom-brand-${appointment.id}`}
                  aria-label="Specify custom oil filter brand"
                  type="text"
                  maxLength={60}
                  placeholder="Enter specific oil filter brand..."
                  value={quoteLineItems.oilFilter.customBrand}
                  onChange={(e) => updateOilFilter({ customBrand: e.target.value })}
                  className="mt-1.5 w-full bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              )}
            </div>

            <div className="col-span-1 sm:col-span-4">
              <label
                htmlFor={`oil-filter-part-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Part # (Optional)
              </label>
              <input
                id={`oil-filter-part-${appointment.id}`}
                type="text"
                maxLength={40}
                placeholder="e.g. 57356 / 15400-PLM-A02"
                value={quoteLineItems.oilFilter.partNumber}
                onChange={(e) => updateOilFilter({ partNumber: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-xs text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            <div className="col-span-1 sm:col-span-3">
              <label
                htmlFor={`oil-filter-cost-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Oil Filter Cost
              </label>
              <MoneyInput
                id={`oil-filter-cost-${appointment.id}`}
                value={quoteLineItems.oilFilter.cost}
                max={300}
                onChange={(cost) => updateOilFilter({ cost })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Line 4: Engine Air Filter */}
      <div
        className={`rounded-xl border p-3.5 transition-colors ${
          quoteLineItems.airFilter.included
            ? 'bg-white border-emerald-300'
            : 'bg-slate-100/70 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={quoteLineItems.airFilter.included}
              onChange={(e) => updateAirFilter({ included: e.target.checked })}
              className="w-4 h-4 accent-crimson rounded"
            />
            <span className="font-slab font-extrabold text-xs sm:text-sm text-navy">
              Engine Air Filter
            </span>
          </label>
          <span
            className={`text-[11px] font-bold ${
              airFilterRequested
                ? airSupply === 'mechanic'
                  ? 'text-emerald-700'
                  : 'text-slate-600'
                : 'text-slate-500'
            }`}
          >
            {airFilterRequested
              ? airSupply === 'mechanic'
                ? 'Customer requested mechanic quote ($0 FREE install labor)'
                : 'Customer providing own air filter ($0 FREE install labor)'
              : 'Not requested by customer (check to add)'}
          </span>
        </div>

        {quoteLineItems.airFilter.included && (
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
            <div className="col-span-2 sm:col-span-5">
              <label
                htmlFor={`air-filter-brand-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Air Filter Brand
              </label>
              <select
                id={`air-filter-brand-${appointment.id}`}
                value={quoteLineItems.airFilter.brand}
                onChange={(e) => updateAirFilter({ brand: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              >
                {INVOICE_AIR_FILTER_BRAND_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {quoteLineItems.airFilter.brand === OTHER_BRAND_OPTION && (
                <input
                  id={`air-filter-custom-brand-${appointment.id}`}
                  aria-label="Specify custom air filter brand"
                  type="text"
                  maxLength={60}
                  placeholder="Enter specific air filter brand..."
                  value={quoteLineItems.airFilter.customBrand}
                  onChange={(e) => updateAirFilter({ customBrand: e.target.value })}
                  className="mt-1.5 w-full bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              )}
            </div>

            <div className="col-span-1 sm:col-span-4">
              <label
                htmlFor={`air-filter-part-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Part # (Optional)
              </label>
              <input
                id={`air-filter-part-${appointment.id}`}
                type="text"
                maxLength={40}
                placeholder="e.g. WA10417"
                value={quoteLineItems.airFilter.partNumber}
                onChange={(e) => updateAirFilter({ partNumber: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-xs text-navy focus:outline-none focus:ring-2 focus:ring-navy"
              />
            </div>

            <div className="col-span-1 sm:col-span-3">
              <label
                htmlFor={`air-filter-cost-${appointment.id}`}
                className="block text-[11px] font-bold text-slate-600 mb-1"
              >
                Air Filter Cost
              </label>
              <MoneyInput
                id={`air-filter-cost-${appointment.id}`}
                value={quoteLineItems.airFilter.cost}
                max={300}
                onChange={(cost) => updateAirFilter({ cost })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Lines 5 & 6: Wiper Blades — Separate Left (Driver) & Right (Passenger) */}
      <div
        className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
          quoteLineItems.wiperLeft.included || quoteLineItems.wiperRight.included
            ? 'bg-white border-emerald-300'
            : 'bg-slate-100/70 border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="font-slab font-extrabold text-xs sm:text-sm text-navy">
              Wiper Blades (Left &amp; Right Separate)
            </span>
          </div>
          <span
            className={`text-[11px] font-bold ${
              wipersRequested
                ? wiperSupply === 'mechanic'
                  ? 'text-emerald-700'
                  : 'text-slate-600'
                : 'text-slate-500'
            }`}
          >
            {wipersRequested
              ? wiperSupply === 'mechanic'
                ? 'Customer requested mechanic quote ($0 FREE install labor)'
                : 'Customer providing own blades ($0 FREE install labor)'
              : 'Not requested by customer (check Left/Right below to add)'}
          </span>
        </div>

        {/* Left (Driver Side) Wiper Blade */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={quoteLineItems.wiperLeft.included}
              onChange={(e) => updateWiperLeft({ included: e.target.checked })}
              className="w-4 h-4 accent-crimson rounded"
            />
            <span className="text-xs font-extrabold text-navy">
              Left Wiper Blade (Driver Side)
            </span>
          </label>

          {quoteLineItems.wiperLeft.included && (
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
              <div className="col-span-1 sm:col-span-2">
                <label
                  htmlFor={`wiper-left-size-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Left Size
                </label>
                <select
                  id={`wiper-left-size-${appointment.id}`}
                  value={quoteLineItems.wiperLeft.size}
                  onChange={(e) => updateWiperLeft({ size: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                >
                  <option value="">Size...</option>
                  {WIPER_SIZE_OPTIONS.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-1 sm:col-span-4">
                <label
                  htmlFor={`wiper-left-brand-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Left Blade Brand
                </label>
                <select
                  id={`wiper-left-brand-${appointment.id}`}
                  value={quoteLineItems.wiperLeft.brand}
                  onChange={(e) => updateWiperLeft({ brand: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                >
                  {INVOICE_WIPER_BLADE_BRAND_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {quoteLineItems.wiperLeft.brand === OTHER_BRAND_OPTION && (
                  <input
                    id={`wiper-left-custom-brand-${appointment.id}`}
                    aria-label="Specify custom left wiper blade brand"
                    type="text"
                    maxLength={60}
                    placeholder="Enter specific brand..."
                    value={quoteLineItems.wiperLeft.customBrand}
                    onChange={(e) => updateWiperLeft({ customBrand: e.target.value })}
                    className="mt-1.5 w-full bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                  />
                )}
              </div>

              <div className="col-span-1 sm:col-span-3">
                <label
                  htmlFor={`wiper-left-part-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Part # (Opt.)
                </label>
                <input
                  id={`wiper-left-part-${appointment.id}`}
                  type="text"
                  maxLength={40}
                  placeholder="e.g. 26A"
                  value={quoteLineItems.wiperLeft.partNumber}
                  onChange={(e) => updateWiperLeft({ partNumber: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-xs text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              </div>

              <div className="col-span-1 sm:col-span-3">
                <label
                  htmlFor={`wiper-left-cost-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Left Blade Cost
                </label>
                <MoneyInput
                  id={`wiper-left-cost-${appointment.id}`}
                  value={quoteLineItems.wiperLeft.cost}
                  max={200}
                  onChange={(cost) => updateWiperLeft({ cost })}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right (Passenger Side) Wiper Blade */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={quoteLineItems.wiperRight.included}
              onChange={(e) => updateWiperRight({ included: e.target.checked })}
              className="w-4 h-4 accent-crimson rounded"
            />
            <span className="text-xs font-extrabold text-navy">
              Right Wiper Blade (Passenger Side)
            </span>
          </label>

          {quoteLineItems.wiperRight.included && (
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
              <div className="col-span-1 sm:col-span-2">
                <label
                  htmlFor={`wiper-right-size-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Right Size
                </label>
                <select
                  id={`wiper-right-size-${appointment.id}`}
                  value={quoteLineItems.wiperRight.size}
                  onChange={(e) => updateWiperRight({ size: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                >
                  <option value="">Size...</option>
                  {WIPER_SIZE_OPTIONS.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-1 sm:col-span-4">
                <label
                  htmlFor={`wiper-right-brand-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Right Blade Brand
                </label>
                <select
                  id={`wiper-right-brand-${appointment.id}`}
                  value={quoteLineItems.wiperRight.brand}
                  onChange={(e) => updateWiperRight({ brand: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                >
                  {INVOICE_WIPER_BLADE_BRAND_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                {quoteLineItems.wiperRight.brand === OTHER_BRAND_OPTION && (
                  <input
                    id={`wiper-right-custom-brand-${appointment.id}`}
                    aria-label="Specify custom right wiper blade brand"
                    type="text"
                    maxLength={60}
                    placeholder="Enter specific brand..."
                    value={quoteLineItems.wiperRight.customBrand}
                    onChange={(e) => updateWiperRight({ customBrand: e.target.value })}
                    className="mt-1.5 w-full bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                  />
                )}
              </div>

              <div className="col-span-1 sm:col-span-3">
                <label
                  htmlFor={`wiper-right-part-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Part # (Opt.)
                </label>
                <input
                  id={`wiper-right-part-${appointment.id}`}
                  type="text"
                  maxLength={40}
                  placeholder="e.g. 16A"
                  value={quoteLineItems.wiperRight.partNumber}
                  onChange={(e) => updateWiperRight({ partNumber: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-xs text-navy focus:outline-none focus:ring-2 focus:ring-navy"
                />
              </div>

              <div className="col-span-1 sm:col-span-3">
                <label
                  htmlFor={`wiper-right-cost-${appointment.id}`}
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Right Blade Cost
                </label>
                <MoneyInput
                  id={`wiper-right-cost-${appointment.id}`}
                  value={quoteLineItems.wiperRight.cost}
                  max={200}
                  onChange={(cost) => updateWiperRight({ cost })}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mechanic Note */}
      <div>
        <label
          htmlFor={`note-${appointment.id}`}
          className="block text-xs font-bold text-navy mb-1"
        >
          Mechanic Note to Customer (Optional)
        </label>
        <input
          id={`note-${appointment.id}`}
          type="text"
          maxLength={600}
          placeholder="e.g. Quoted Mobil 1 0W-20 + OEM filter & Bosch ICON blades — ready for your approval!"
          value={mechanicNote}
          onChange={(e) => onMechanicNoteChange(e.target.value)}
          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-navy"
        />
      </div>
    </div>
  );
}
