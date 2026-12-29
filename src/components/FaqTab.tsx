import { ArrowRight, Mail } from 'lucide-react';
import type { TabKey } from '../types/booking';
import { FAQ_ITEMS } from '../utils/constants';

interface FaqTabProps {
  onSwitchTab: (tab: TabKey) => void;
}

export function FaqTab({ onSwitchTab }: FaqTabProps) {
  return (
    <section
      aria-label="Frequently Asked Questions"
      className="tab-panel-active py-10 sm:py-14 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <p className="font-condensed uppercase text-crimson font-bold text-xs sm:text-sm tracking-[0.18em]">
            Everything You Need To Know
          </p>
          <h2 className="font-slab text-3xl font-extrabold heading-embossed-navy mt-1">
            Common Questions
          </h2>
          <p className="text-sm text-slate-600 mt-2 max-w-2xl mx-auto leading-relaxed">
            Clear answers on upfront quotes, $25 slot deposits, factory warranty protection,
            driveway prep, Utah weather rescheduling, and multi-car visits.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => (
            <details
              key={item.question}
              open={idx === 0}
              className="group card-chrome-enamel rounded-xl p-4 sm:p-5 cursor-pointer"
            >
              <summary className="flex items-center justify-between gap-4 font-bold text-navy list-none text-sm sm:text-base">
                <span>{item.question}</span>
                <span
                  aria-hidden="true"
                  className="text-crimson font-bold text-xl leading-none transition-transform group-open:rotate-45 shrink-0"
                >
                  +
                </span>
              </summary>
              <p className="text-slate-600 text-sm mt-3 leading-relaxed">{item.answer}</p>
            </details>
          ))}
        </div>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onSwitchTab('book-now')}
            className="btn-enamel-red inline-flex items-center justify-center gap-2 font-extrabold text-sm sm:text-base px-7 py-3.5 rounded-xl"
          >
            <span>Book Your Driveway Oil Change</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab('contact')}
            className="btn-chrome-light inline-flex items-center justify-center gap-2 font-bold text-sm px-5 py-3.5 rounded-xl"
          >
            <Mail className="w-4 h-4 text-crimson" aria-hidden="true" />
            <span>Still Have a Question? Contact Us</span>
          </button>
        </div>
      </div>
    </section>
  );
}
