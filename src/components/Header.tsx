import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarCheck,
  Car,
  ChevronDown,
  ExternalLink,
  Gift,
  LogIn,
  MapPin,
  Menu,
  MessageSquareHeart,
  PhoneCall,
  Sparkles,
  UserCircle2,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import type {
  CustomerNotification,
  LoyaltyMember,
  SiteBranding,
  TabKey,
} from '../types/booking';
import {
  BUSINESS_PHONE_DISPLAY,
  BUSINESS_PHONE_HREF,
  GOOGLE_REVIEWS_URL,
} from '../utils/constants';
import { formatRelativeTime } from '../utils/bookingLogic';
import { BrandLogo } from './BrandLogo';

export type NavDropdownKey = 'home' | 'services' | 'book' | 'testimonials' | 'account';
export type AccountNavIntent = 'login' | 'signup' | 'garage' | 'appointments' | 'rewards';
export type BookNavIntent = 'schedule' | 'quote';
export type HomeSectionId = 'overview' | 'why-choose-us' | 'current-specials';

export interface NavigateOptions {
  section?: HomeSectionId;
  accountIntent?: AccountNavIntent;
  bookIntent?: BookNavIntent;
}

interface HeaderProps {
  activeTab: TabKey;
  siteBranding: SiteBranding;
  loyaltyMember: LoyaltyMember | null;
  isSignedIn: boolean;
  onNavigate: (tab: TabKey, options?: NavigateOptions) => void;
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

export function Header({
  activeTab,
  siteBranding,
  loyaltyMember,
  isSignedIn,
  onNavigate,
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
  const [openMenu, setOpenMenu] = useState<NavDropdownKey | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<NavDropdownKey | null>(null);

  const headerRef = useRef<HTMLElement | null>(null);
  const unreadCount = notifications.filter((n) => n.unread).length;
  const hasUnlockedReward = Boolean(loyaltyMember && loyaltyMember.availableRewards > 0);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setNotifOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const toggleMenu = (key: NavDropdownKey) => {
    setNotifOpen(false);
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const handleNavClick = (tab: TabKey, options?: NavigateOptions) => {
    setOpenMenu(null);
    setNotifOpen(false);
    setMobileMenuOpen(false);
    setMobileExpanded(null);
    onNavigate(tab, options);
  };

  const isServicesActive = activeTab === 'services' || activeTab === 'service-area';

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 bg-charcoal text-white border-b border-charcoal-border shadow-xl"
    >
      {/* Subtle crimson racing-stripe top accent */}
      <div className="h-1 bg-gradient-to-r from-crimson via-crimson-light to-crimson" />

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16 sm:h-[70px]">
          {/* LEFT: Business Logo linking to Home */}
          <button
            type="button"
            onClick={() => handleNavClick('home', { section: 'overview' })}
            className="flex items-center gap-2.5 group text-left min-w-0 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson rounded-lg py-1"
            aria-label="Skip The Shop L.L.C. Home"
          >
            <BrandLogo
              variant="dark-surface"
              customLogoUrl={siteBranding.logoDataUrl}
              className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 transition-transform duration-150 group-hover:scale-105"
            />
            <div className="min-w-0">
              <span className="block font-slab font-extrabold text-[14px] sm:text-[16px] tracking-wide text-white leading-none whitespace-nowrap">
                SKIP THE SHOP <span className="text-crimson-light">L.L.C.</span>
              </span>
              <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400 mt-1">
                Mobile Oil Changes
              </span>
            </div>
          </button>

          {/* CENTER: 4 Main Navigation Tabs — ALL with working dropdown menus */}
          <nav
            aria-label="Main Navigation"
            className="hidden lg:flex items-center gap-1"
          >
            {/* 1. HOME DROPDOWN */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('home')}
                aria-expanded={openMenu === 'home'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold transition-colors ${
                  activeTab === 'home' || openMenu === 'home'
                    ? 'bg-charcoal-surface text-white ring-1 ring-white/15'
                    : 'text-slate-200 hover:text-white hover:bg-charcoal-surface'
                }`}
              >
                <span>Home</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                    openMenu === 'home' ? 'rotate-180 text-crimson-light' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openMenu === 'home' && (
                <div
                  role="menu"
                  aria-label="Home menu"
                  className="absolute left-0 mt-2 w-60 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('home', { section: 'overview' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex flex-col"
                  >
                    <span className="text-sm font-bold text-charcoal">Overview</span>
                    <span className="text-xs text-slate-500">
                      Quick vehicle selector &amp; mobile service highlights
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('home', { section: 'why-choose-us' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex flex-col"
                  >
                    <span className="text-sm font-bold text-charcoal">Why Choose Us</span>
                    <span className="text-xs text-slate-500">
                      Master tech experience &amp; zero waiting rooms
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('home', { section: 'current-specials' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="block text-sm font-bold text-charcoal">
                        Current Specials
                      </span>
                      <span className="block text-xs text-slate-500">
                        $35 loyalty rewards &amp; free add-on install
                      </span>
                    </div>
                    <Sparkles className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            {/* 2. SERVICES & PRICING DROPDOWN (ONLY place showing Call Only phone number) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('services')}
                aria-expanded={openMenu === 'services'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold transition-colors ${
                  isServicesActive || openMenu === 'services'
                    ? 'bg-charcoal-surface text-white ring-1 ring-white/15'
                    : 'text-slate-200 hover:text-white hover:bg-charcoal-surface'
                }`}
              >
                <span>Services &amp; Pricing</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                    openMenu === 'services' ? 'rotate-180 text-crimson-light' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openMenu === 'services' && (
                <div
                  role="menu"
                  aria-label="Services and Pricing menu"
                  className="absolute left-0 mt-2 w-72 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('book-now', { bookIntent: 'schedule' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-red-50/70 transition-colors flex items-center gap-3"
                  >
                    <CalendarCheck className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-sm font-extrabold text-crimson">Book Now</span>
                      <span className="block text-xs text-slate-500">
                        Reserve your driveway or workplace slot
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('services')}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                  >
                    <Wrench className="w-4 h-4 text-charcoal shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-sm font-bold text-charcoal">Services</span>
                      <span className="block text-xs text-slate-500">
                        Full Service, Basic Oil Change, Filters &amp; Wipers
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('service-area')}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                  >
                    <MapPin className="w-4 h-4 text-charcoal shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-sm font-bold text-charcoal">
                        Serviceable Area
                      </span>
                      <span className="block text-xs text-slate-500">
                        5-mi free zone &amp; 20-mi driving coverage
                      </span>
                    </div>
                  </button>
                  <div className="my-1.5 border-t border-slate-200" />
                  <a
                    role="menuitem"
                    href={BUSINESS_PHONE_HREF}
                    onClick={() => setOpenMenu(null)}
                    className="w-full text-left px-4 py-2.5 bg-slate-50 hover:bg-slate-100 transition-colors flex items-center gap-3"
                  >
                    <PhoneCall className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-sm font-extrabold text-charcoal tabular-nums">
                        Call Only: {BUSINESS_PHONE_DISPLAY}
                      </span>
                      <span className="block text-[11px] font-medium text-slate-500">
                        Voice calls only (no SMS texting)
                      </span>
                    </div>
                  </a>
                </div>
              )}
            </div>

            {/* 3. BOOK ONLINE DROPDOWN */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('book')}
                aria-expanded={openMenu === 'book'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-extrabold transition-colors ${
                  activeTab === 'book-now' || openMenu === 'book'
                    ? 'bg-crimson text-white ring-2 ring-white/30 shadow-md'
                    : 'bg-crimson hover:bg-crimson-dark text-white shadow-sm'
                }`}
              >
                <span>Book Online</span>
                <ChevronDown
                  className={`w-4 h-4 text-white/90 transition-transform duration-150 ${
                    openMenu === 'book' ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openMenu === 'book' && (
                <div
                  role="menu"
                  aria-label="Book Online menu"
                  className="absolute left-0 mt-2 w-64 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('book-now', { bookIntent: 'schedule' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex flex-col"
                  >
                    <span className="text-sm font-bold text-charcoal">Schedule Appointment</span>
                    <span className="text-xs text-slate-500">
                      Pick your vehicle, package, and hourly window
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('book-now', { bookIntent: 'quote' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex flex-col"
                  >
                    <span className="text-sm font-bold text-charcoal">Request a Quote</span>
                    <span className="text-xs text-slate-500">
                      Get an itemized upfront estimate with zero obligation
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('account', { accountIntent: 'appointments' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex flex-col"
                  >
                    <span className="text-sm font-bold text-charcoal">
                      Check Appointment Status
                    </span>
                    <span className="text-xs text-slate-500">
                      Confirm quotes, adjust items, or reschedule
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* 4. TESTIMONIALS DROPDOWN */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('testimonials')}
                aria-expanded={openMenu === 'testimonials'}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-bold transition-colors ${
                  activeTab === 'testimonials' || openMenu === 'testimonials'
                    ? 'bg-charcoal-surface text-white ring-1 ring-white/15'
                    : 'text-slate-200 hover:text-white hover:bg-charcoal-surface'
                }`}
              >
                <span>Testimonials</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                    openMenu === 'testimonials' ? 'rotate-180 text-crimson-light' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openMenu === 'testimonials' && (
                <div
                  role="menu"
                  aria-label="Testimonials menu"
                  className="absolute left-0 mt-2 w-64 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50"
                >
                  <a
                    role="menuitem"
                    href={GOOGLE_REVIEWS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpenMenu(null)}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="block text-sm font-bold text-charcoal">Google Reviews</span>
                      <span className="block text-xs text-slate-500">
                        View &amp; post on our Google Business Profile
                      </span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('testimonials')}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="block text-sm font-bold text-charcoal">Website Reviews</span>
                      <span className="block text-xs text-slate-500">
                        Read &amp; submit reviews right here (no Google needed)
                      </span>
                    </div>
                    <MessageSquareHeart
                      className="w-4 h-4 text-crimson shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}
            </div>
          </nav>

          {/* FAR RIGHT: Alerts Bell + My Account (User Icon Dropdown) + Mobile Menu Button */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setNotifOpen((o) => !o);
                }}
                className="relative p-2 rounded-lg border border-charcoal-border bg-charcoal-surface hover:bg-slate-800 text-slate-200 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson"
                aria-label="Quote and Appointment Notifications"
                aria-expanded={notifOpen}
              >
                <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 rounded-full bg-crimson text-white text-[10px] font-extrabold flex items-center justify-center shadow border border-charcoal tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2.5 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                  <div className="bg-charcoal text-white px-4 py-3 flex items-center justify-between">
                    <div>
                      <h3 className="font-slab font-bold text-sm">Quote &amp; Status Alerts</h3>
                      <p className="text-[11px] text-slate-300">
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
                        className="bg-charcoal hover:bg-crimson text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg whitespace-nowrap transition-colors"
                      >
                        Enable Alerts
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center">
                        <p className="text-sm font-bold text-charcoal">No quote alerts yet</p>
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
                            setNotifOpen(false);
                            onSelectNotification(n);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                            n.unread ? 'bg-crimson/5' : 'bg-white'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-charcoal truncate">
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
                      onClick={() => handleNavClick('account', { accountIntent: 'appointments' })}
                      className="font-bold text-charcoal hover:text-crimson"
                    >
                      Go to My Account →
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

            {/* FAR RIGHT: My Account (User Icon Dropdown for Login, Sign Up, Saved Vehicles) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleMenu('account')}
                aria-expanded={openMenu === 'account'}
                aria-haspopup="menu"
                aria-label="My Account"
                className={`inline-flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold border transition-colors ${
                  activeTab === 'account' || openMenu === 'account'
                    ? 'bg-white text-charcoal border-white shadow-sm'
                    : 'bg-charcoal-surface border-charcoal-border text-white hover:border-slate-500'
                }`}
              >
                <UserCircle2
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === 'account' || openMenu === 'account'
                      ? 'text-crimson'
                      : 'text-crimson-light'
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">My Account</span>
                {hasPendingQuote && (
                  <span className="px-1.5 py-0.5 rounded bg-crimson text-white text-[10px] font-extrabold leading-none">
                    Quote
                  </span>
                )}
                {!hasPendingQuote && hasUnlockedReward && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold leading-none">
                    $35
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 hidden sm:inline transition-transform duration-150 ${
                    openMenu === 'account' ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openMenu === 'account' && (
                <div
                  role="menu"
                  aria-label="My Account menu"
                  className="absolute right-0 mt-2 w-64 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 py-1.5 z-50"
                >
                  {isSignedIn && loyaltyMember ? (
                    <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/80">
                      <p className="text-xs font-extrabold text-charcoal truncate">
                        {loyaltyMember.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{loyaltyMember.email}</p>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavClick('account', { accountIntent: 'login' })}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                      >
                        <LogIn className="w-4 h-4 text-crimson shrink-0" aria-hidden="true" />
                        <div>
                          <span className="block text-sm font-bold text-charcoal">Login</span>
                          <span className="block text-xs text-slate-500">
                            Access quotes, garage &amp; rewards
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNavClick('account', { accountIntent: 'signup' })}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                      >
                        <UserPlus className="w-4 h-4 text-charcoal shrink-0" aria-hidden="true" />
                        <div>
                          <span className="block text-sm font-bold text-charcoal">Sign Up</span>
                          <span className="block text-xs text-slate-500">
                            Create a free account &amp; earn $35 rewards
                          </span>
                        </div>
                      </button>
                      <div className="my-1 border-t border-slate-200" />
                    </>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('account', { accountIntent: 'garage' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                  >
                    <Car className="w-4 h-4 text-charcoal shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-sm font-bold text-charcoal">Saved Vehicles</span>
                      <span className="block text-xs text-slate-500">
                        Manage My Garage &amp; oil specs
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('account', { accountIntent: 'appointments' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                  >
                    <CalendarCheck className="w-4 h-4 text-charcoal shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-sm font-bold text-charcoal">
                        My Appointments
                      </span>
                      <span className="block text-xs text-slate-500">
                        Track status, confirm quotes &amp; reschedule
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavClick('account', { accountIntent: 'rewards' })}
                    className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                  >
                    <Gift className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <div>
                      <span className="block text-sm font-bold text-charcoal">
                        Driveway Rewards
                      </span>
                      <span className="block text-xs text-slate-500">
                        $35 off every 5th oil change + $5 referrals
                      </span>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Mobile Hamburger Toggle */}
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setNotifOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              className="lg:hidden p-2 rounded-lg border border-charcoal-border bg-charcoal-surface hover:bg-slate-800 text-white transition-colors"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE DRAWER MENU (Expandable dropdown groups matching desktop 4 tabs) */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden bg-charcoal-surface border-t border-charcoal-border px-4 py-3 space-y-2 max-h-[80vh] overflow-y-auto"
        >
          {/* Mobile Home */}
          <div className="rounded-xl border border-charcoal-border overflow-hidden bg-charcoal/70">
            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => (prev === 'home' ? null : 'home'))}
              aria-expanded={mobileExpanded === 'home'}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold text-white"
            >
              <span>Home</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  mobileExpanded === 'home' ? 'rotate-180 text-crimson-light' : ''
                }`}
              />
            </button>
            {mobileExpanded === 'home' && (
              <div className="border-t border-charcoal-border bg-charcoal px-2 py-2 space-y-1">
                <button
                  type="button"
                  onClick={() => handleNavClick('home', { section: 'overview' })}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Overview
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('home', { section: 'why-choose-us' })}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Why Choose Us
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('home', { section: 'current-specials' })}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Current Specials
                </button>
              </div>
            )}
          </div>

          {/* Mobile Services & Pricing (Call Only phone number inside dropdown only) */}
          <div className="rounded-xl border border-charcoal-border overflow-hidden bg-charcoal/70">
            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => (prev === 'services' ? null : 'services'))}
              aria-expanded={mobileExpanded === 'services'}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold text-white"
            >
              <span>Services &amp; Pricing</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  mobileExpanded === 'services' ? 'rotate-180 text-crimson-light' : ''
                }`}
              />
            </button>
            {mobileExpanded === 'services' && (
              <div className="border-t border-charcoal-border bg-charcoal px-2 py-2 space-y-1">
                <button
                  type="button"
                  onClick={() => handleNavClick('book-now', { bookIntent: 'schedule' })}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-crimson-light hover:bg-charcoal-surface font-extrabold"
                >
                  Book Now
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('services')}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Services
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('service-area')}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Serviceable Area
                </button>
                <a
                  href={BUSINESS_PHONE_HREF}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-extrabold text-white bg-charcoal-surface border border-charcoal-border tabular-nums"
                >
                  <PhoneCall className="w-4 h-4 text-crimson-light shrink-0" aria-hidden="true" />
                  <span>Call Only: {BUSINESS_PHONE_DISPLAY}</span>
                </a>
              </div>
            )}
          </div>

          {/* Mobile Book Online */}
          <div className="rounded-xl border border-crimson/50 overflow-hidden bg-crimson/15">
            <button
              type="button"
              onClick={() => setMobileExpanded((prev) => (prev === 'book' ? null : 'book'))}
              aria-expanded={mobileExpanded === 'book'}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-extrabold text-white"
            >
              <span>Book Online</span>
              <ChevronDown
                className={`w-4 h-4 text-white/80 transition-transform ${
                  mobileExpanded === 'book' ? 'rotate-180' : ''
                }`}
              />
            </button>
            {mobileExpanded === 'book' && (
              <div className="border-t border-crimson/30 bg-charcoal px-2 py-2 space-y-1">
                <button
                  type="button"
                  onClick={() => handleNavClick('book-now', { bookIntent: 'schedule' })}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Schedule Appointment
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('book-now', { bookIntent: 'quote' })}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Request a Quote
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('account', { accountIntent: 'appointments' })}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Check Appointment Status
                </button>
              </div>
            )}
          </div>

          {/* Mobile Testimonials */}
          <div className="rounded-xl border border-charcoal-border overflow-hidden bg-charcoal/70">
            <button
              type="button"
              onClick={() =>
                setMobileExpanded((prev) => (prev === 'testimonials' ? null : 'testimonials'))
              }
              aria-expanded={mobileExpanded === 'testimonials'}
              className="w-full flex items-center justify-between px-4 py-3 text-sm font-bold text-white"
            >
              <span>Testimonials</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  mobileExpanded === 'testimonials' ? 'rotate-180 text-crimson-light' : ''
                }`}
              />
            </button>
            {mobileExpanded === 'testimonials' && (
              <div className="border-t border-charcoal-border bg-charcoal px-2 py-2 space-y-1">
                <a
                  href={GOOGLE_REVIEWS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  <span>Google Reviews</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => handleNavClick('testimonials')}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-charcoal-surface hover:text-white font-semibold"
                >
                  Website Reviews
                </button>
              </div>
            )}
          </div>
        </nav>
      )}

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
                className="bg-white hover:bg-offwhite text-charcoal font-extrabold text-xs px-3.5 py-2 rounded-lg shadow transition-colors whitespace-nowrap"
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
