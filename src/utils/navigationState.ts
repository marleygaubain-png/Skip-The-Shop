import type { AccountSubTab, OwnerTabKey, TabKey } from '../types/booking';

export const CUSTOMER_TAB_STORAGE_KEY = 'sts_customer_active_tab_v1';
export const CUSTOMER_ACCOUNT_SUBTAB_STORAGE_KEY = 'sts_customer_account_subtab_v1';
export const OWNER_TAB_STORAGE_KEY = 'sts_owner_active_tab_v1';

export const VALID_CUSTOMER_TABS: readonly TabKey[] = [
  'home',
  'account',
  'book-now',
  'services',
  'service-area',
  'testimonials',
  'meet-mechanic',
  'faq',
  'contact',
] as const;

export const VALID_ACCOUNT_SUBTABS: readonly AccountSubTab[] = [
  'appointments',
  'garage',
  'rewards',
] as const;

export const VALID_OWNER_TABS: readonly OwnerTabKey[] = [
  'dispatch',
  'schedule',
  'accounting',
  'inbox',
  'loyalty',
  'payments',
  'branding',
] as const;

export function isValidCustomerTab(value: unknown): value is TabKey {
  return (
    typeof value === 'string' &&
    (VALID_CUSTOMER_TABS as readonly string[]).includes(value)
  );
}

export function isValidAccountSubTab(value: unknown): value is AccountSubTab {
  return (
    typeof value === 'string' &&
    (VALID_ACCOUNT_SUBTABS as readonly string[]).includes(value)
  );
}

export function isValidOwnerTab(value: unknown): value is OwnerTabKey {
  return (
    typeof value === 'string' &&
    (VALID_OWNER_TABS as readonly string[]).includes(value)
  );
}

export function isOwnerRoute(pathname: string, hash: string, search = ''): boolean {
  const cleanPath = (pathname || '').trim().toLowerCase();
  const cleanHash = (hash || '').trim().toLowerCase();
  if (cleanPath === '/owner' || cleanPath.startsWith('/owner/')) return true;
  if (cleanHash === '#owner' || cleanHash.startsWith('#owner/')) return true;
  if (search) {
    try {
      const params = new URLSearchParams(search);
      if (params.get('owner') === '1') return true;
    } catch {
      // Ignore malformed query string
    }
  }
  return false;
}

export function parseCustomerTabFromHash(
  rawHash: string
): { tab: TabKey; accountSubTab?: AccountSubTab } | null {
  const cleaned = (rawHash || '').replace(/^#\/?/, '').trim().toLowerCase();
  if (!cleaned || cleaned === 'owner' || cleaned.startsWith('owner/')) {
    return null;
  }

  const [tabSegment, subSegment] = cleaned.split('/');
  if (!isValidCustomerTab(tabSegment)) {
    return null;
  }

  if (tabSegment === 'account' && isValidAccountSubTab(subSegment)) {
    return { tab: 'account', accountSubTab: subSegment };
  }

  return { tab: tabSegment };
}

export function serializeCustomerTabHash(
  tab: TabKey,
  accountSubTab: AccountSubTab
): string {
  if (tab === 'home') return '';
  if (tab === 'account') {
    return `#account/${accountSubTab}`;
  }
  return `#${tab}`;
}

export function resolveInitialCustomerTab(params: {
  hash?: string | null;
  storedTab?: string | null;
  storedAccountSubTab?: string | null;
}): { tab: TabKey; accountSubTab: AccountSubTab } {
  const fallbackSubTab: AccountSubTab = isValidAccountSubTab(params.storedAccountSubTab)
    ? params.storedAccountSubTab
    : 'appointments';

  const fromHash = parseCustomerTabFromHash(params.hash || '');
  if (fromHash) {
    return {
      tab: fromHash.tab,
      accountSubTab: fromHash.accountSubTab ?? fallbackSubTab,
    };
  }

  if (isValidCustomerTab(params.storedTab)) {
    return {
      tab: params.storedTab,
      accountSubTab: fallbackSubTab,
    };
  }

  return {
    tab: 'home',
    accountSubTab: fallbackSubTab,
  };
}

export function resolveInitialOwnerTab(storedOwnerTab?: string | null): OwnerTabKey {
  if (isValidOwnerTab(storedOwnerTab)) {
    return storedOwnerTab;
  }
  return 'dispatch';
}
