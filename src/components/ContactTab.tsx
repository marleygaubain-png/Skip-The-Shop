import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  Car,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  ScanLine,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { CONTACT_TOPICS, OTHER_VEHICLE_MAKE } from '../utils/constants';
import { isValidVin, sanitizeVin } from '../utils/bookingLogic';
import {
  FREE_TRAVEL_RADIUS_MILES,
  MAX_STANDARD_RADIUS_MILES,
} from '../utils/travelFeeLogic';
import {
  validateContactMessageInput,
  type ContactDraftInput,
} from '../utils/reviewsContactLogic';
import { VehicleMakeField } from './VehicleMakeField';

interface ContactTabProps {
  onSubmitMessage: (input: ContactDraftInput) => Promise<void>;
  onBookNow: () => void;
  onGoToFaq: () => void;
}

export function ContactTab({ onSubmitMessage, onBookNow, onGoToFaq }: ContactTabProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState<string>(CONTACT_TOPICS[0]);
  const [vehicleMode, setVehicleMode] = useState<'vin' | 'manual'>('vin');
  const [vin, setVin] = useState('');
  const [vehicleYear, setVehicleYear] = useState('');
  const [vehicleMake, setVehicleMake] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentReceipt, setSentReceipt] = useState<{ name: string; email: string } | null>(null);

  const isQuoteInquiry = topic === 'Quote or Parts Inquiry';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanVin = sanitizeVin(vin);
    if (isQuoteInquiry && !isValidVin(cleanVin)) {
      setFormError(
        'A valid 17-character VIN is required to submit a quote or parts inquiry (letters I, O, and Q are not used in VINs).'
      );
      document.getElementById('contact-vin')?.focus();
      return;
    }

    if (
      vehicleMode === 'manual' &&
      vehicleMake.trim().toLowerCase() === OTHER_VEHICLE_MAKE.toLowerCase()
    ) {
      setFormError('Please specify your vehicle make in the "Specify Make" field.');
      document.getElementById('contact-makeCustom')?.focus();
      return;
    }

    const manualSummary = [vehicleYear.trim(), vehicleMake.trim(), vehicleModel.trim()]
      .filter((part) => part && part.toLowerCase() !== OTHER_VEHICLE_MAKE.toLowerCase())
      .join(' ');
    const combinedVehicle = [
      cleanVin ? `VIN: ${cleanVin}` : '',
      manualSummary,
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 80);

    const draft: ContactDraftInput = {
      name,
      email,
      topic,
      vehicle: combinedVehicle,
      message,
    };

    const validationError = validateContactMessageInput(draft);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitMessage(draft);
      setSentReceipt({ name: name.trim(), email: email.trim() });
      setName('');
      setEmail('');
      setTopic(CONTACT_TOPICS[0]);
      setVehicleMode('vin');
      setVin('');
      setVehicleYear('');
      setVehicleMake('');
      setVehicleModel('');
      setMessage('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send your message right now.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="tab-panel-active max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="mb-8">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-crimson">
          Contact &amp; Inquiries
        </p>
        <h1 className="font-slab text-3xl sm:text-4xl font-extrabold text-charcoal mt-1">
          Send Us a Message
        </h1>
        <p className="text-sm sm:text-base text-slate-600 mt-2 max-w-2xl">
          Have a question about synthetic oil grades, multi-vehicle household appointments,
          workplace fleet visits, or our workmanship warranty? Send an email inquiry below and we
          will reply promptly.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Message Form */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
          {sentReceipt ? (
            <div
              role="status"
              className="py-6 text-center space-y-4"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
              </div>
              <h2 className="font-slab text-2xl font-extrabold text-charcoal">
                Message Received, {sentReceipt.name}!
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                Thank you for reaching out to Skip The Shop L.L.C. We have logged your inquiry and
                will reply directly to{' '}
                <span className="font-bold text-charcoal">{sentReceipt.email}</span> during
                service hours.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSentReceipt(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-charcoal font-bold text-sm transition-colors"
                >
                  Send Another Message
                </button>
                <button
                  type="button"
                  onClick={onBookNow}
                  className="px-5 py-2.5 rounded-xl bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm transition-colors"
                >
                  Schedule Service Online →
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Full Name <span className="text-crimson">*</span>
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Email Address <span className="text-crimson">*</span>
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="contact-topic"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Topic
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(e) => {
                      setTopic(e.target.value);
                      setFormError(null);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                  >
                    {CONTACT_TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Vehicle Identification (VIN Priority + Make/Model Option) */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-charcoal">
                      Vehicle Details{' '}
                      {isQuoteInquiry ? (
                        <span className="text-crimson">(17-Digit VIN Required for Quote *)</span>
                      ) : (
                        <span className="font-normal text-slate-500 normal-case">
                          (Optional — VIN recommended for fastest lookup)
                        </span>
                      )}
                    </span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Contact vehicle entry method"
                    className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-slate-200"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vehicleMode === 'vin'}
                      onClick={() => setVehicleMode('vin')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition-all ${
                        vehicleMode === 'vin'
                          ? 'bg-crimson text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <ScanLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>17-Digit VIN (Priority)</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={vehicleMode === 'manual'}
                      onClick={() => setVehicleMode('manual')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-extrabold transition-all ${
                        vehicleMode === 'manual'
                          ? 'bg-charcoal text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Car className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Year, Make &amp; Model</span>
                    </button>
                  </div>

                  {vehicleMode === 'manual' && (
                    <div className="space-y-3">
                      <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-950">
                        <AlertCircle
                          className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <p className="font-semibold leading-snug">
                          <strong>Note:</strong> Your <strong>17-character VIN is required</strong>{' '}
                          when submitting a quote request so we verify exact oil capacity &amp; OEM
                          filter fitment.
                        </p>
                      </div>

                      <div className="grid sm:grid-cols-3 gap-3 items-start">
                        <div>
                          <label
                            htmlFor="contact-year"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Year
                          </label>
                          <input
                            id="contact-year"
                            type="text"
                            maxLength={4}
                            value={vehicleYear}
                            onChange={(e) =>
                              setVehicleYear(e.target.value.replace(/\D/g, '').slice(0, 4))
                            }
                            placeholder="2020"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none tabular-nums"
                          />
                        </div>
                        <VehicleMakeField
                          id="contact-make"
                          customInputId="contact-makeCustom"
                          label="Make"
                          customLabel="Specify Make"
                          value={vehicleMake}
                          onChange={setVehicleMake}
                          labelClassName="block text-xs font-bold text-slate-700 mb-1"
                          selectClassName="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                          inputClassName="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                        />
                        <div>
                          <label
                            htmlFor="contact-model"
                            className="block text-xs font-bold text-slate-700 mb-1"
                          >
                            Model
                          </label>
                          <input
                            id="contact-model"
                            type="text"
                            maxLength={40}
                            value={vehicleModel}
                            onChange={(e) => setVehicleModel(e.target.value)}
                            placeholder="e.g., Outback"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {(vehicleMode === 'vin' || isQuoteInquiry) && (
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="contact-vin"
                          className="block text-xs font-bold text-slate-700"
                        >
                          17-Digit VIN {isQuoteInquiry && <span className="text-crimson">*</span>}
                        </label>
                        <span
                          className={`text-xs font-mono font-bold tabular-nums ${
                            isValidVin(vin)
                              ? 'text-emerald-700'
                              : isQuoteInquiry
                                ? 'text-crimson'
                                : 'text-slate-500'
                          }`}
                        >
                          {vin.length}/17 {isQuoteInquiry ? (isValidVin(vin) ? '✓' : 'required') : ''}
                        </span>
                      </div>
                      <input
                        id="contact-vin"
                        type="text"
                        required={isQuoteInquiry}
                        maxLength={17}
                        autoComplete="off"
                        spellCheck={false}
                        value={vin}
                        onChange={(e) => {
                          setVin(sanitizeVin(e.target.value));
                          setFormError(null);
                        }}
                        placeholder="e.g., 2HKRW2H58LH601234"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase tracking-wider text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  How Can We Help? <span className="text-crimson">*</span>
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={5}
                  maxLength={1500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share your question, city, or special oil/filter request..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-crimson focus:ring-2 focus:ring-crimson/20 outline-none resize-y"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-crimson"
                >
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500">
                  We reply by email during service hours (8:00 AM – 5:00 PM).
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 bg-crimson hover:bg-crimson-dark text-white font-extrabold text-sm px-7 py-3 rounded-xl shadow transition-colors disabled:opacity-60"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Sending Message...' : 'Send Message'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Side Info Cards (Zero Phone Number Displayed Here) */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-charcoal text-white rounded-2xl p-6 border border-charcoal-border space-y-4">
            <h2 className="font-slab text-lg font-extrabold">Service Hours &amp; Coverage</h2>
            <div className="space-y-3 text-sm text-slate-300">
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-crimson-light mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold text-white">Hourly Appointment Slots</p>
                  <p className="text-xs text-slate-400">8:00 AM – 5:00 PM (Mon – Sat)</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-crimson-light mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold text-white">Mobile Service Range</p>
                  <p className="text-xs text-slate-400">
                    Free dispatch within {FREE_TRAVEL_RADIUS_MILES} miles · Standard service up to{' '}
                    {MAX_STANDARD_RADIUS_MILES} driving miles across Northern Utah.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-crimson-light mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold text-white">Email Inquiry Response</p>
                  <p className="text-xs text-slate-400">
                    Use this Contact Form for quotes, multi-car driveway discounts, or warranty
                    questions.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck
                  className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-bold text-white">Need Voice Support?</p>
                  <p className="text-xs text-slate-400">
                    Our Call Only line is available inside the Services &amp; Pricing menu at the
                    top of the page.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
            <h3 className="font-slab text-base font-extrabold text-charcoal">
              Looking for Quick Answers?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Check our FAQ for instant details on oil types, transparent travel fees, optional
              add-ons, and our service guarantee.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={onGoToFaq}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-charcoal font-bold text-xs transition-colors"
              >
                Browse Frequently Asked Questions
              </button>
              <button
                type="button"
                onClick={onBookNow}
                className="w-full py-2.5 px-4 rounded-xl bg-charcoal hover:bg-crimson text-white font-extrabold text-xs transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                <span>Book an Oil Change Online</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
