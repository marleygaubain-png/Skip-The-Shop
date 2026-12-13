import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  LockOpen,
  MapPin,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import type { Appointment, BookedSlot } from '../../types/booking';
import { HOURLY_TIME_FRAMES } from '../../utils/constants';
import {
  formatCurrency,
  getTodayDateString,
} from '../../utils/bookingLogic';
import {
  classifyScheduleSlot,
  shiftDateString,
} from '../../utils/ownerLogic';

interface OwnerScheduleTabProps {
  appointments: Appointment[];
  bookedSlots: BookedSlot[];
  onBlockSlot: (date: string, timeFrame: string) => Promise<void>;
  onUnblockSlot: (date: string, timeFrame: string) => Promise<void>;
  onBulkBlockOpen: (date: string, timeFrames: string[]) => Promise<void>;
  onBulkUnblockManual: (date: string, timeFrames: string[]) => Promise<void>;
  onJumpToAppointment: (appointmentId: string) => void;
}

export function OwnerScheduleTab({
  appointments,
  bookedSlots,
  onBlockSlot,
  onUnblockSlot,
  onBulkBlockOpen,
  onBulkUnblockManual,
  onJumpToAppointment,
}: OwnerScheduleTabProps) {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const slotStates = useMemo(
    () =>
      HOURLY_TIME_FRAMES.map((timeFrame) => ({
        timeFrame,
        state: classifyScheduleSlot(selectedDate, timeFrame, appointments, bookedSlots),
      })),
    [selectedDate, appointments, bookedSlots]
  );

  const openTimeFrames = useMemo(
    () =>
      slotStates
        .filter((s) => s.state.kind === 'open' || s.state.kind === 'pending')
        .map((s) => s.timeFrame),
    [slotStates]
  );

  const blockedTimeFrames = useMemo(
    () => slotStates.filter((s) => s.state.kind === 'blocked').map((s) => s.timeFrame),
    [slotStates]
  );

  const handleSingleBlock = async (timeFrame: string) => {
    setBusySlot(timeFrame);
    try {
      await onBlockSlot(selectedDate, timeFrame);
    } finally {
      setBusySlot(null);
    }
  };

  const handleSingleUnblock = async (timeFrame: string) => {
    setBusySlot(timeFrame);
    try {
      await onUnblockSlot(selectedDate, timeFrame);
    } finally {
      setBusySlot(null);
    }
  };

  const handleBulkBlock = async () => {
    if (openTimeFrames.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkBlockOpen(selectedDate, openTimeFrames);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkUnblock = async () => {
    if (blockedTimeFrames.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkUnblockManual(selectedDate, blockedTimeFrames);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <section aria-label="Hourly Schedule 8AM to 5PM" className="tab-panel-active space-y-5">
      {/* Top Date Controls & Bulk Actions */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 chrome-border space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-slab text-xl font-extrabold text-navy flex items-center gap-2">
              <Calendar className="w-5 h-5 text-crimson" aria-hidden="true" />
              <span>Hourly Schedule (8:00 AM – 5:00 PM)</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Blocking an hour immediately hides it from the Customer Site Book Now &amp; Reschedule
              dropdowns.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateString(d, -1))}
              className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-navy font-bold text-xs px-3 py-2 rounded-xl transition-colors"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Prev</span>
            </button>

            <input
              type="date"
              aria-label="Schedule date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="bg-offwhite border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-navy tabular-nums"
            />

            <button
              type="button"
              onClick={() => setSelectedDate(getTodayDateString())}
              className="bg-navy hover:bg-navy-light text-white font-bold text-xs px-3 py-2 rounded-xl transition-colors"
            >
              Today
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateString(d, 1))}
              className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-navy font-bold text-xs px-3 py-2 rounded-xl transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 4-State Legend + Bulk Buttons */}
        <div className="pt-3 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-white border border-slate-300 inline-block" />
              Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-500 inline-block" />
              Confirmed / Locked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-400 inline-block" />
              Pending / Quoted
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-crimson inline-block" />
              Owner-Blocked
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy || openTimeFrames.length === 0}
              onClick={() => void handleBulkBlock()}
              className="inline-flex items-center gap-1.5 bg-red-50 hover:bg-crimson text-crimson hover:text-white border border-red-200 disabled:opacity-50 font-bold text-xs px-3.5 py-2 rounded-xl transition-colors"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Block All Open Hours</span>
            </button>

            <button
              type="button"
              disabled={bulkBusy || blockedTimeFrames.length === 0}
              onClick={() => void handleBulkUnblock()}
              className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-navy text-navy hover:text-white border border-slate-300 disabled:opacity-50 font-bold text-xs px-3.5 py-2 rounded-xl transition-colors"
            >
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unblock Manual Blocks ({blockedTimeFrames.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* 13 Hourly Slot Cards Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {slotStates.map(({ timeFrame, state }) => {
          const isBusy = busySlot === timeFrame || bulkBusy;

          if (state.kind === 'confirmed') {
            const appt = state.appointment;
            const amount =
              appt.totalQuote !== null && appt.totalQuote !== undefined
                ? appt.totalQuote
                : appt.laborPrice;
            return (
              <div
                key={timeFrame}
                className="rounded-2xl p-4 bg-emerald-50 border-2 border-emerald-300 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-slab text-base font-black text-emerald-950 flex items-center gap-1.5 tabular-nums">
                      <Clock className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                      {timeFrame}
                    </span>
                    <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-600 text-white">
                      {appt.status}
                    </span>
                  </div>
                  <p className="font-slab font-extrabold text-sm text-navy">
                    {appt.customerName}{' '}
                    <span className="font-mono text-xs font-bold text-slate-500">
                      ({appt.code})
                    </span>
                  </p>
                  <p className="text-xs font-semibold text-slate-700">
                    {appt.year} {appt.make} {appt.model} · ${formatCurrency(amount)}
                  </p>
                  <p className="text-xs text-slate-600 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{appt.address}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onJumpToAppointment(appt.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs py-2 rounded-xl transition-colors"
                >
                  <span>Open Card</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          }

          if (state.kind === 'blocked') {
            return (
              <div
                key={timeFrame}
                className="rounded-2xl p-4 bg-red-50 border-2 border-crimson/40 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-slab text-base font-black text-crimson flex items-center gap-1.5 tabular-nums">
                      <Lock className="w-4 h-4 text-crimson" aria-hidden="true" />
                      {timeFrame}
                    </span>
                    <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded bg-crimson text-white">
                      Owner-Blocked
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">
                    Hidden from customers on Book Now &amp; Reschedule for {selectedDate}.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSingleUnblock(timeFrame)}
                  className="w-full inline-flex items-center justify-center gap-1.5 bg-white hover:bg-navy text-navy hover:text-white border border-slate-300 font-extrabold text-xs py-2 rounded-xl transition-colors disabled:opacity-50"
                >
                  <LockOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Unblock Hour</span>
                </button>
              </div>
            );
          }

          if (state.kind === 'pending') {
            const first = state.appointments[0];
            return (
              <div
                key={timeFrame}
                className="rounded-2xl p-4 bg-amber-50 border-2 border-amber-300 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-slab text-base font-black text-amber-950 flex items-center gap-1.5 tabular-nums">
                      <ShieldAlert className="w-4 h-4 text-amber-700" aria-hidden="true" />
                      {timeFrame}
                    </span>
                    <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-500 text-white">
                      {first.status}
                    </span>
                  </div>
                  <p className="font-slab font-extrabold text-sm text-navy">
                    {first.customerName} ({first.code})
                  </p>
                  <p className="text-xs text-slate-700">
                    {first.year} {first.make} {first.model}
                    {state.appointments.length > 1
                      ? ` (+${state.appointments.length - 1} more)`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onJumpToAppointment(first.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs py-2 px-2.5 rounded-xl transition-colors"
                  >
                    <span>Quote / Confirm</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSingleBlock(timeFrame)}
                    className="bg-white hover:bg-crimson text-crimson hover:text-white border border-red-200 font-bold text-xs py-2 px-3 rounded-xl transition-colors disabled:opacity-50"
                  >
                    Block
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={timeFrame}
              className="rounded-2xl p-4 bg-white chrome-border flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-slab text-base font-black text-navy flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    {timeFrame}
                  </span>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    Open
                  </span>
                </div>
                <p className="text-xs text-slate-500">Available for customer booking.</p>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleSingleBlock(timeFrame)}
                className="w-full inline-flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-crimson text-navy hover:text-white font-bold text-xs py-2 rounded-xl transition-colors disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Block Slot</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
