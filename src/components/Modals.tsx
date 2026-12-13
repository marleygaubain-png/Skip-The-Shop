import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle } from 'lucide-react';
import type { Appointment, BookedSlot, ServiceRadiusResult } from '../types/booking';
import { BUSINESS_PHONE_DISPLAY, BUSINESS_PHONE_HREF } from '../utils/constants';
import {
  getAvailableSlotsForDate,
  getDefaultTomorrowDate,
  getTodayDateString,
} from '../utils/bookingLogic';

interface OutsideRadiusModalProps {
  result: ServiceRadiusResult | null;
  onClose: () => void;
  onViewCoveredCities: () => void;
}

export function OutsideRadiusModal({
  result,
  onClose,
  onViewCoveredCities,
}: OutsideRadiusModalProps) {
  if (!result) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outside-radius-title"
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border-2 border-crimson">
        <p className="inline-flex items-center gap-1.5 text-crimson text-xs font-extrabold uppercase tracking-wider mb-2">
          <AlertCircle className="w-4 h-4" aria-hidden="true" />
          <span>Outside 25-Mile Service Area</span>
        </p>
        <h3
          id="outside-radius-title"
          className="font-slab text-xl sm:text-2xl font-extrabold text-navy"
        >
          We&apos;re So Sorry — You&apos;re Outside Our Current Mileage Restriction
        </h3>
        <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
          We truly appreciate you considering <strong>Skip The Shop L.L.C.</strong> Unfortunately,
          the address entered
          {result.matchedLabel ? ` (${result.matchedLabel})` : ''}{' '}
          {result.distanceMiles !== null && result.distanceMiles !== undefined ? (
            <>
              is approximately <strong>{result.distanceMiles} miles</strong> away
            </>
          ) : (
            'falls outside our current service territory'
          )}
          , which is outside our current <strong>25-mile mobile mileage restriction</strong>.
        </p>
        <div className="mt-4 bg-offwhite rounded-xl p-3.5 border border-slate-200 text-xs text-slate-700 space-y-1.5">
          <p className="font-bold text-navy">Major Serviceable Areas Include:</p>
          <p>
            West Valley City, Lehi, South Jordan, West Jordan, Riverton, Herriman, Draper, Sandy,
            Bluffdale, Midvale, Murray, Taylorsville, Kearns, Magna, Salt Lake City, Millcreek,
            Holladay, Cottonwood Heights, North Salt Lake, Woods Cross, Saratoga Springs, Eagle
            Mountain, Highland, Alpine, American Fork, Pleasant Grove, Lindon, Vineyard, Orem,
            Tooele, Stansbury Park &amp; Grantsville.
          </p>
        </div>
        <p className="text-xs text-slate-500 mt-3">
          Work inside one of the cities above? You can book an oil change right at your workplace
          parking lot. Questions? Call or text{' '}
          <a href={BUSINESS_PHONE_HREF} className="font-bold text-crimson underline">
            {BUSINESS_PHONE_DISPLAY}
          </a>
          .
        </p>
        <div className="flex flex-wrap justify-end gap-2.5 mt-5 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onViewCoveredCities}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-navy bg-slate-100 hover:bg-slate-200 transition-colors"
          >
            View Covered Cities
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-crimson hover:bg-crimson-dark text-white shadow transition-colors"
          >
            Update Address
          </button>
        </div>
      </div>
    </div>
  );
}

interface DeclineQuoteModalProps {
  appointment: Appointment | null;
  onClose: () => void;
  onConfirmDecline: (appointment: Appointment, reason: string) => Promise<void>;
}

export function DeclineQuoteModal({
  appointment,
  onClose,
  onConfirmDecline,
}: DeclineQuoteModalProps) {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setReason('');
  }, [appointment?.id]);

  if (!appointment) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirmDecline(appointment, reason);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="decline-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
        <p className="text-xs font-bold text-crimson mb-1">Decline Quote · {appointment.code}</p>
        <h3 id="decline-modal-title" className="font-slab text-xl font-extrabold text-navy">
          Decline This Quote?
        </h3>
        <p className="text-sm text-slate-600 mt-1">
          No hard feelings at all. Optionally let us know if you&apos;d like to provide your own
          oil/filter instead, switch packages, or hold off for now.
        </p>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="declineReasonInput"
              className="block text-sm font-semibold text-slate-700 mb-1"
            >
              Optional Reason / Note
            </label>
            <textarea
              id="declineReasonInput"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. I'd like to provide my own oil & filter—can we re-quote Labor/Travel only?"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-navy outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Go Back
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-sm font-bold bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white shadow"
            >
              {saving ? 'Updating...' : 'Decline Quote'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface RescheduleModalProps {
  appointment: Appointment | null;
  appointments: Appointment[];
  publicBookedSlots: BookedSlot[];
  onClose: () => void;
  onSaveReschedule: (
    appointment: Appointment,
    newDate: string,
    newTimeFrame: string
  ) => Promise<void>;
}

export function RescheduleModal({
  appointment,
  appointments,
  publicBookedSlots,
  onClose,
  onSaveReschedule,
}: RescheduleModalProps) {
  const [newDate, setNewDate] = useState(getDefaultTomorrowDate);
  const [newSlot, setNewSlot] = useState('9:00 AM');
  const [saving, setSaving] = useState(false);

  const openSlots = useMemo(() => {
    if (!appointment) return [];
    return getAvailableSlotsForDate(newDate, appointments, publicBookedSlots, appointment.id);
  }, [appointment, newDate, appointments, publicBookedSlots]);

  useEffect(() => {
    if (!appointment) return;
    const targetDate = appointment.date || getDefaultTomorrowDate();
    setNewDate(targetDate);
    const initialOpen = getAvailableSlotsForDate(
      targetDate,
      appointments,
      publicBookedSlots,
      appointment.id
    );
    if (appointment.timeFrame && initialOpen.includes(appointment.timeFrame)) {
      setNewSlot(appointment.timeFrame);
    } else if (initialOpen.length > 0) {
      setNewSlot(initialOpen.includes('9:00 AM') ? '9:00 AM' : initialOpen[0]);
    } else {
      setNewSlot('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointment?.id]);

  useEffect(() => {
    if (!appointment) return;
    if (openSlots.length === 0) {
      setNewSlot('');
    } else if (newSlot && !openSlots.includes(newSlot)) {
      setNewSlot(openSlots.includes('9:00 AM') ? '9:00 AM' : openSlots[0]);
    }
  }, [appointment, openSlots, newSlot]);

  if (!appointment) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSlot) return;
    setSaving(true);
    try {
      await onSaveReschedule(appointment, newDate, newSlot);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reschedule-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <h3 id="reschedule-modal-title" className="font-slab text-xl font-extrabold text-navy">
          Reschedule Appointment ({appointment.code})
        </h3>
        <p className="text-sm text-slate-600 mt-1">
          Pick a new date and any open hourly arrival time frame from 8:00 AM to 5:00 PM.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="rescheduleDateInput"
              className="block text-sm font-semibold text-slate-700 mb-1"
            >
              New Preferred Date *
            </label>
            <input
              id="rescheduleDateInput"
              type="date"
              required
              min={getTodayDateString()}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-navy focus:border-navy outline-none tabular-nums"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm font-semibold text-slate-700">
                New Hourly Time Frame (8:00 AM – 5:00 PM) *
              </span>
              <span className="text-xs font-extrabold text-crimson tabular-nums">
                {newSlot || 'Fully Booked'}
              </span>
            </div>

            {openSlots.length === 0 ? (
              <div className="bg-red-50 border border-red-200 text-crimson rounded-xl p-3.5 text-xs font-semibold">
                All hourly slots are confirmed for {newDate}. Please select another date.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {openSlots.map((slot) => {
                  const selected = slot === newSlot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setNewSlot(slot)}
                      className={`rounded-xl border px-2.5 py-2 text-xs sm:text-sm text-center transition-colors tabular-nums ${
                        selected
                          ? 'bg-crimson text-white border-crimson font-extrabold shadow'
                          : 'bg-offwhite hover:bg-navy/5 text-navy border-slate-300 font-semibold'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !newSlot}
              className="px-5 py-2.5 rounded-xl text-sm font-bold bg-navy hover:bg-navy-light disabled:opacity-60 text-white shadow"
            >
              {saving ? 'Saving...' : 'Save New Time'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CancelModalProps {
  appointment: Appointment | null;
  onClose: () => void;
  onConfirmCancel: (appointment: Appointment) => Promise<void>;
}

export function CancelModal({ appointment, onClose, onConfirmCancel }: CancelModalProps) {
  const [cancelling, setCancelling] = useState(false);

  if (!appointment) return null;

  const handleConfirm = async () => {
    setCancelling(true);
    try {
      await onConfirmCancel(appointment);
      onClose();
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
        <h3 id="cancel-modal-title" className="font-slab text-xl font-extrabold text-navy">
          Cancel Appointment ({appointment.code})?
        </h3>
        <p className="text-sm text-slate-600 mt-2">
          Are you sure you want to cancel this mobile oil change appointment? You can book a new
          driveway slot anytime.
        </p>
        <div className="flex justify-end gap-2 mt-6">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Keep Appointment
          </button>
          <button
            type="button"
            disabled={cancelling}
            onClick={() => void handleConfirm()}
            className="px-5 py-2.5 rounded-xl text-sm font-bold bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white shadow"
          >
            {cancelling ? 'Cancelling...' : 'Yes, Cancel It'}
          </button>
        </div>
      </div>
    </div>
  );
}
