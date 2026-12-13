import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Award, Bell, Phone, X } from 'lucide-react';
import type {
  CustomerNotification,
  LoyaltyMember,
  SiteBranding,
  TabKey,
} from '../types/booking';
import { BUSINESS_PHONE_DISPLAY, BUSINESS_PHONE_HREF } from '../utils/constants';
import { formatRelativeTime } from '../utils/bookingLogic';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activeTab: TabKey;
  siteBranding: SiteBranding;
  loyaltyMember: LoyaltyMember | null;
  onSwitchTab: (tab: TabKey) => void;
  notifications: CustomerNotification[];
  hasPendingQuote: boolean;
  browserNotifPermission: NotificationPermission | 'unsupported';
  onRequestBrowserAlerts: () => void;
  onMarkAllRead: () => void;
  onClearNotifs: () => void;
  onSelectNotification: (notif: CustomerNotification) => void;
  liveBanner: { appointmentId: string; title: string; sub: string } | null;
  onReviewBanner: () => void;
  onDismissBanner: () => void;
}

const NAV_TABS: Array<{ key: TabKey; label: string; isPrimary?: boolean }> = [
  { key: 'how-it-works', label: 'How It Works' },
  { key: 'book-now', label: 'Book Now', isPrimary: true },
  { key: 'services', label: 'Packages' },
  { key: 'service-area', label: 'Service Area' },
  { key: 'meet-mechanic', label: 'Meet Your Mechanic' },
  { key: 'appointments', label: 'My Appointments' },
  { key: 'faq', label: 'FAQ' },
];

export function Header({
  activeTab,
  siteBranding,
  loyaltyMember,
  onSwitchTab,
  notifications,
  hasPendingQuote,
  browserNotifPermission,
  onRequestBrowserAlerts,
  onMarkAllRead,
  onClearNotifs,
  onSelectNotification,
  liveBanner,
  onReviewBanner,
  onDismissBanner,
}: HeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const loyaltyLabel = loyaltyMember ? 'My Rewards' : 'Loyalty Sign In';
  const hasUnlockedReward = Boolean(loyaltyMember && loyaltyMember.availableRewards > 0);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-navy/95 backdrop-blur-md text-white border-b border-slate-700/70 shadow-lg">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        {/* Desktop 1-row / Mobile 2-row compact top bar */}
        <div className="flex items-center justify-between gap-2 py-2.5">
          {/* Zone 1: Brand Lockup */}
          <button
            type="button"
            onClick={() => onSwitchTab('how-it-works')}
            className="flex items-center gap-2 group text-left min-w-0 shrink sm:shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-xl"
            aria-label="Skip The Shop L.L.C. Home"
          >
            <BrandLogo
              variant="dark-surface"
              customLogoUrl={siteBranding.logoDataUrl}
              className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 transition-transform duration-150 group-hover:scale-105"
            />
            <span className="font-slab font-extrabold text-[13px] sm:text-[15px] tracking-wide text-white whitespace-nowrap truncate sm:overflow-visible">
              SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation Links */}
          <nav
            aria-label="Main Navigation"
            className="hidden xl:flex items-center gap-0.5"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              if (tab.isPrimary) {
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => onSwitchTab(tab.key)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`whitespace-nowrap shrink-0 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 ${
                      isActive
                        ? 'bg-crimson text-white ring-2 ring-white/80'
                        : 'bg-crimson hover:bg-crimson-dark text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                );
              }
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onSwitchTab(tab.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`whitespace-nowrap shrink-0 px-2 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 ${
                    isActive
                      ? 'bg-white text-navy shadow-sm'
                      : 'text-chrome-light hover:text-white hover:bg-white/10'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.key === 'appointments' && hasPendingQuote && (
                    <span className="text-[10px] font-extrabold text-crimson-light uppercase">
                      Quote
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Loyalty Sign In / My Rewards + Call/Text + Notifications Bell */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onSwitchTab('loyalty')}
              aria-current={activeTab === 'loyalty' ? 'page' : undefined}
              className={`hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-2 rounded-lg text-xs font-bold border transition-colors ${
                activeTab === 'loyalty'
                  ? 'bg-amber-400 text-navy border-amber-300 shadow-sm'
                  : hasUnlockedReward
                    ? 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border-amber-300/60'
                    : 'bg-white/10 hover:bg-white/20 text-white border-chrome/30'
              }`}
            >
              <Award
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeTab === 'loyalty' ? 'text-navy' : 'text-amber-300'
                }`}
                aria-hidden="true"
              />
              <span>{loyaltyLabel}</span>
              {hasUnlockedReward && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[10px] font-black leading-none">
                  $35
                </span>
              )}
            </button>

            <a
              href={BUSINESS_PHONE_HREF}
              className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/20 border border-chrome/30 text-white font-semibold text-[11px] sm:text-xs px-2.5 sm:px-3 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <Phone className="w-3.5 h-3.5 text-crimson-light shrink-0" aria-hidden="true" />
              <span className="hidden 2xl:inline">Call/Text:</span>
              <span>{BUSINESS_PHONE_DISPLAY}</span>
            </a>

            {/* Notifications Bell */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                className="relative p-2 rounded-lg border border-slate-500/70 bg-navy-light/60 hover:bg-navy-light text-chrome-light hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="Quote and Appointment Notifications"
                aria-expanded={dropdownOpen}
              >
                <Bell className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-crimson text-white text-[11px] font-extrabold flex items-center justify-center shadow border border-white tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2.5 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                  <div className="bg-navy text-white px-4 py-3 flex items-center justify-between">
                    <div>
                      <h3 className="font-slab font-bold text-sm">Quote &amp; Status Alerts</h3>
                      <p className="text-[11px] text-chrome">
                        Real-time updates for your appointments
                      </p>
                    </div>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-[11px] font-semibold text-crimson-light hover:text-white underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 font-medium">
                      {browserNotifPermission === 'granted'
                        ? 'Browser notifications enabled'
                        : browserNotifPermission === 'denied'
                          ? 'Using live banner & bell alerts'
                          : 'Get instant alerts when your quote is ready'}
                    </span>
                    {browserNotifPermission === 'default' && (
                      <button
                        type="button"
                        onClick={onRequestBrowserAlerts}
                        className="bg-navy hover:bg-crimson text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg whitespace-nowrap transition-colors"
                      >
                        Enable Alerts
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center">
                        <p className="text-sm font-bold text-navy">No quote alerts yet</p>
                        <p className="text-xs text-slate-500 mt-1">
                          As soon as your oil &amp; filter quote is updated, you will see an alert
                          right here so you can Confirm or Decline.
                        </p>
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setDropdownOpen(false);
                            onSelectNotification(n);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                            n.unread ? 'bg-crimson/5' : 'bg-white'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-navy truncate">
                                {n.title}
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {formatRelativeTime(n.timestamp)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                              {n.message}
                            </p>
                            {n.type === 'quote' && (
                              <span className="inline-block mt-1.5 text-[11px] font-bold text-crimson">
                                Tap to Confirm or Decline →
                              </span>
                            )}
                          </div>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="bg-offwhite px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownOpen(false);
                        onSwitchTab('appointments');
                      }}
                      className="font-bold text-navy hover:text-crimson"
                    >
                      Go to My Appointments →
                    </button>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearNotifs}
                        className="text-slate-500 hover:text-slate-700 font-medium"
                      >
                        Clear list
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tablet & Mobile Compact Scrollable Tab Strip (<= 15% sticky height cap) */}
        <nav
          aria-label="Mobile Navigation Tabs"
          className="flex xl:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 pt-1.5 border-t border-slate-700/60"
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            if (tab.isPrimary) {
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onSwitchTab(tab.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`whitespace-nowrap shrink-0 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-crimson text-white ring-2 ring-white/80'
                      : 'bg-crimson hover:bg-crimson-dark text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              );
            }
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSwitchTab(tab.key)}
                aria-current={isActive ? 'page' : undefined}
                className={`whitespace-nowrap shrink-0 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-white text-navy shadow-sm'
                    : 'text-chrome-light hover:text-white hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onSwitchTab('loyalty')}
            aria-current={activeTab === 'loyalty' ? 'page' : undefined}
            className={`whitespace-nowrap shrink-0 px-3 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === 'loyalty'
                ? 'bg-amber-400 text-navy shadow-sm'
                : 'bg-white/10 text-amber-200 hover:text-white hover:bg-white/20'
            }`}
          >
            <Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{loyaltyLabel}</span>
          </button>
        </nav>
      </div>

      {/* Live Quote Alert Banner */}
      {liveBanner && (
        <div className="bg-crimson text-white shadow-xl border-t border-white/25">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-3">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-white text-crimson font-black text-xs shrink-0">
                !
              </span>
              <div>
                <p className="font-slab font-extrabold text-xs sm:text-sm leading-snug">
                  {liveBanner.title}
                </p>
                <p className="text-[11px] sm:text-xs text-red-100">{liveBanner.sub}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={onReviewBanner}
                className="bg-white hover:bg-offwhite text-navy font-extrabold text-xs px-3.5 py-2 rounded-lg shadow transition-colors whitespace-nowrap"
              >
                Review, Confirm or Decline →
              </button>
              <button
                type="button"
                onClick={onDismissBanner}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-crimson-dark"
                aria-label="Dismiss quote banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
