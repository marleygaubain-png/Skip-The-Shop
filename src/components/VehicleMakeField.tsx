import { useEffect, useRef, useState } from 'react';
import { OTHER_VEHICLE_MAKE, US_VEHICLE_MAKES } from '../utils/constants';
import { resolveMakeDropdownState } from '../utils/bookingLogic';

interface VehicleMakeFieldProps {
  id: string;
  customInputId?: string;
  label?: string;
  customLabel?: string;
  required?: boolean;
  value: string;
  onChange: (nextMake: string) => void;
  placeholder?: string;
  customPlaceholder?: string;
  labelClassName?: string;
  selectClassName?: string;
  inputClassName?: string;
  wrapperClassName?: string;
  autoFocusCustomOnSelect?: boolean;
}

export function VehicleMakeField({
  id,
  customInputId,
  label,
  customLabel = 'Specify Make',
  required = false,
  value,
  onChange,
  placeholder = 'Select make',
  customPlaceholder = 'Enter vehicle make (e.g. DeLorean, Classic)',
  labelClassName = 'block text-xs font-bold text-slate-700 mb-1.5',
  selectClassName = 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-charcoal focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none',
  inputClassName,
  wrapperClassName = '',
  autoFocusCustomOnSelect = true,
}: VehicleMakeFieldProps) {
  const resolved = resolveMakeDropdownState(value);
  const [isOtherActive, setIsOtherActive] = useState(
    resolved.selectValue === OTHER_VEHICLE_MAKE
  );
  const [customText, setCustomText] = useState(resolved.customMake);
  const lastEmittedRef = useRef<string>(value);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const resolvedCustomId = customInputId || `${id}Custom`;

  // Sync only when parent updates `value` externally (e.g., VIN decode, garage prefill, or reset)
  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    const next = resolveMakeDropdownState(value);
    setIsOtherActive(next.selectValue === OTHER_VEHICLE_MAKE);
    setCustomText(next.customMake);
  }, [value]);

  const currentSelectValue = isOtherActive ? OTHER_VEHICLE_MAKE : resolved.selectValue;

  const handleSelectChange = (selected: string) => {
    if (selected === OTHER_VEHICLE_MAKE) {
      setIsOtherActive(true);
      const nextValue = customText.trim() ? customText : OTHER_VEHICLE_MAKE;
      lastEmittedRef.current = nextValue;
      onChange(nextValue);
      if (autoFocusCustomOnSelect) {
        window.setTimeout(() => {
          customInputRef.current?.focus();
        }, 30);
      }
      return;
    }

    setIsOtherActive(false);
    setCustomText('');
    lastEmittedRef.current = selected;
    onChange(selected);
  };

  const handleCustomTextChange = (nextText: string) => {
    setIsOtherActive(true);
    setCustomText(nextText);
    const emitted = nextText.trim() ? nextText : OTHER_VEHICLE_MAKE;
    lastEmittedRef.current = emitted;
    onChange(emitted);
  };

  return (
    <div className={`space-y-2 ${wrapperClassName}`.trim()}>
      <div>
        {label && (
          <label htmlFor={id} className={labelClassName}>
            {label} {required && <span className="text-crimson">*</span>}
          </label>
        )}
        <select
          id={id}
          required={required}
          value={currentSelectValue}
          onChange={(e) => handleSelectChange(e.target.value)}
          className={selectClassName}
        >
          <option value="">{placeholder}</option>
          {US_VEHICLE_MAKES.map((m) => (
            <option key={m} value={m}>
              {m === OTHER_VEHICLE_MAKE ? 'Other (Specify below)' : m}
            </option>
          ))}
        </select>
      </div>

      {isOtherActive && (
        <div>
          <label htmlFor={resolvedCustomId} className={labelClassName}>
            {customLabel} {required && <span className="text-crimson">*</span>}
          </label>
          <input
            ref={customInputRef}
            id={resolvedCustomId}
            type="text"
            required={required}
            maxLength={60}
            value={customText}
            onChange={(e) => handleCustomTextChange(e.target.value)}
            placeholder={customPlaceholder}
            className={inputClassName || selectClassName}
          />
        </div>
      )}
    </div>
  );
}
