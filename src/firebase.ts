import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  Appointment,
  AppointmentStatus,
  AuthorizedAdminEmail,
  BookedSlot,
  ContactMessage,
  DepositPaymentMethod,
  DepositStatus,
  FinalPaymentStatus,
  GarageVehicle,
  LoyaltyHistoryEntry,
  LoyaltyMember,
  QuoteLineItems,
  ReferralCodeLookupResult,
  SiteBranding,
  SitePaymentSettings,
  WebsiteReview,
} from './types/booking';
import {
  buildOwnerQuoteCloudPayload,
  buildSlotId,
  normalizeStatus,
  sanitizeAppointmentInput,
  sanitizeQuoteLineItems,
  type CustomerQuoteRemovalResult,
} from './utils/bookingLogic';
import {
  normalizeDepositMethod,
  normalizeDepositStatus,
  normalizeFinalPaymentStatus,
  sanitizePaymentSettingsInput,
} from './utils/depositLogic';
import { sanitizeGarageVehicleInput } from './utils/garageLogic';
import { OWNER_BLOCK_APPOINTMENT_ID, OWNER_EMAIL } from './utils/constants';
import { resolveAppointmentTravelFields } from './utils/travelFeeLogic';
import {
  applyStampDelta,
  generateBaseReferralCode,
  normalizeReferralCodeInput,
  redeemLoyaltyReward,
} from './utils/loyaltyLogic';
import { sanitizeBrandingInput } from './utils/ownerLogic';
import {
  sanitizeContactMessageInput,
  sanitizeWebsiteReviewInput,
  type ContactDraftInput,
  type ReviewDraftInput,
} from './utils/reviewsContactLogic';

// Normalize numeric 127.0.0.1 loopback to localhost so Firebase Auth popup domains match
if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
  const normalizedUrl = new URL(window.location.href);
  normalizedUrl.hostname = 'localhost';
  window.location.replace(normalizedUrl.toString());
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Ignore persistence restrictions in private browsing modes
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function subscribeToAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      // Authenticated connectivity check on user's own profile path
      void getDocFromServer(doc(db, 'loyaltyMembers', user.uid)).catch((error) => {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      });
    }
    callback(user);
  });
}

let signInInFlight: Promise<User | null> | null = null;

export function isEmbeddedPreviewIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
    const standaloneUrl = new URL(window.location.href);
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return null;
  }

  if (signInInFlight) {
    return signInInFlight;
  }

  const run = (async (): Promise<User | null> => {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  })();

  signInInFlight = run.finally(() => {
    signInInFlight = null;
  });

  return signInInFlight;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function isAccountDeactivatedCloud(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'deactivatedAccounts', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function hasActiveLoyaltyProfileCloud(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'loyaltyMembers', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export function subscribeDeactivatedAccount(
  uid: string,
  onUpdate: (deactivated: boolean) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'deactivatedAccounts', uid),
    (snap) => {
      onUpdate(snap.exists());
    },
    (error) => {
      console.warn(`Deactivated account listener warning (deactivatedAccounts/${uid}):`, error.message);
    }
  );
}

// ==================== AUTHORIZED OWNER & STAFF GOOGLE ACCOUNTS ====================
export async function checkIsAuthorizedAdminCloud(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) return false;
  const emailLower = user.email.trim().toLowerCase();
  if (emailLower === OWNER_EMAIL.toLowerCase()) return true;
  try {
    const snap = await getDoc(doc(db, 'adminEmails', emailLower));
    return snap.exists();
  } catch {
    return false;
  }
}

export function subscribeSelfAdminEmailStatus(
  email: string,
  onUpdate: (isAuthorized: boolean) => void
): Unsubscribe {
  const emailLower = email.trim().toLowerCase();
  if (!emailLower) {
    onUpdate(false);
    return () => {};
  }
  if (emailLower === OWNER_EMAIL.toLowerCase()) {
    onUpdate(true);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'adminEmails', emailLower),
    (snap) => {
      onUpdate(snap.exists());
    },
    () => {
      onUpdate(false);
    }
  );
}

export function subscribeAuthorizedAdminEmails(
  onUpdate: (items: AuthorizedAdminEmail[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'adminEmails';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AuthorizedAdminEmail[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          email: String(d.email || docSnap.id).toLowerCase(),
          name: String(d.name || ''),
          roleTitle: String(d.roleTitle || 'Authorized Staff'),
          receiveAlerts: d.receiveAlerts !== false,
          addedByEmail: String(d.addedByEmail || ''),
          createdAt: toMillis(d.createdAt),
        });
      });
      list.sort((a, b) => a.email.localeCompare(b.email));
      onUpdate(list);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function addAuthorizedAdminEmailCloud(params: {
  email: string;
  name: string;
  roleTitle: string;
  receiveAlerts: boolean;
  addedByEmail: string;
}): Promise<void> {
  const emailLower = params.email.trim().toLowerCase().slice(0, 160);
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$/.test(emailLower)) {
    throw new Error('Please enter a valid Google email address.');
  }
  const path = `adminEmails/${emailLower}`;
  const adminRef = doc(db, 'adminEmails', emailLower);
  const cleanName = params.name.trim().slice(0, 80) || emailLower.split('@')[0];
  const cleanRole = params.roleTitle.trim().slice(0, 60) || 'Owner & Operator';
  const cleanAlerts = Boolean(params.receiveAlerts);
  try {
    const existingSnap = await getDoc(adminRef);
    if (existingSnap.exists()) {
      await updateDoc(adminRef, {
        name: cleanName,
        roleTitle: cleanRole,
        receiveAlerts: cleanAlerts,
      });
    } else {
      await setDoc(adminRef, {
        email: emailLower,
        name: cleanName,
        roleTitle: cleanRole,
        receiveAlerts: cleanAlerts,
        addedByEmail: params.addedByEmail.trim().toLowerCase().slice(0, 160),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAuthorizedAdminEmailCloud(email: string): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  if (emailLower === OWNER_EMAIL.toLowerCase()) {
    throw new Error('The primary owner email cannot be removed.');
  }
  const path = `adminEmails/${emailLower}`;
  try {
    await deleteDoc(doc(db, 'adminEmails', emailLower));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==================== LOYALTY & REFERRALS ====================
export async function findAvailableReferralCodeCloud(
  firstName: string,
  lastName: string,
  phone: string
): Promise<string> {
  const baseCode = generateBaseReferralCode(firstName, lastName, phone);
  const candidates = [
    baseCode,
    ...Array.from({ length: 8 }, (_, idx) => `${baseCode}${idx + 2}`),
    ...Array.from({ length: 15 }, (_, idx) => `${baseCode}${idx + 10}`),
  ];

  for (const candidate of candidates) {
    try {
      const snap = await getDoc(doc(db, 'referralCodes', candidate));
      if (!snap.exists()) {
        return candidate;
      }
    } catch {
      continue;
    }
  }

  return `${baseCode}${Date.now().toString().slice(-3)}`;
}

function mapDocToLoyaltyMember(
  uid: string,
  data: Record<string, unknown>
): LoyaltyMember {
  const rawHistory = Array.isArray(data.history) ? data.history : [];
  const history: LoyaltyHistoryEntry[] = rawHistory
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry, idx) => ({
      id: String(entry.id || `lh-${idx}`),
      date: String(entry.date || ''),
      timestamp: typeof entry.timestamp === 'number' ? entry.timestamp : Date.now(),
      type:
        entry.type === 'referral-bonus' ||
        entry.type === 'reward-unlocked' ||
        entry.type === 'reward-redeemed' ||
        entry.type === 'manual-adjustment'
          ? entry.type
          : 'stamp',
      deltaStamps: typeof entry.deltaStamps === 'number' ? entry.deltaStamps : 0,
      deltaRewards: typeof entry.deltaRewards === 'number' ? entry.deltaRewards : 0,
      note: String(entry.note || ''),
      ...(entry.appointmentCode ? { appointmentCode: String(entry.appointmentCode) } : {}),
    }));

  const firstName = String(data.firstName || '').trim();
  const lastName = String(data.lastName || '').trim();
  const fallbackName = `${firstName} ${lastName}`.trim();

  return {
    uid,
    firstName,
    lastName,
    name: String(data.name || fallbackName),
    email: String(data.email || ''),
    phone: String(data.phone || ''),
    stamps: typeof data.stamps === 'number' ? Math.max(0, Math.min(4, Math.floor(data.stamps))) : 0,
    availableRewards:
      typeof data.availableRewards === 'number'
        ? Math.max(0, Math.floor(data.availableRewards))
        : 0,
    lifetimeServices:
      typeof data.lifetimeServices === 'number'
        ? Math.max(0, Math.floor(data.lifetimeServices))
        : 0,
    referralCode: String(data.referralCode || ''),
    referredBy: String(data.referredBy || ''),
    history,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
    source: 'cloud',
  };
}

export async function createLoyaltyProfileCloud(
  uid: string,
  params: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    referredBy?: string;
  }
): Promise<LoyaltyMember> {
  const firstName = (params.firstName.trim() || 'Valued').slice(0, 60);
  const lastName = (params.lastName.trim() || 'Customer').slice(0, 60);
  const name = `${firstName} ${lastName}`.trim().slice(0, 120);
  const email = params.email.trim().toLowerCase().slice(0, 160);
  const phone = params.phone.trim().slice(0, 30);
  const rawReferredBy = normalizeReferralCodeInput(params.referredBy || '');

  const referralCode = await findAvailableReferralCodeCloud(firstName, lastName, phone);
  const referredBy =
    /^[A-Z0-9]{5,16}$/.test(rawReferredBy) && rawReferredBy !== referralCode ? rawReferredBy : '';
  const batch = writeBatch(db);
  const memberRef = doc(db, 'loyaltyMembers', uid);
  const codeRef = doc(db, 'referralCodes', referralCode);

  batch.set(memberRef, {
    uid,
    firstName,
    lastName,
    name,
    email,
    phone,
    stamps: 0,
    availableRewards: 0,
    lifetimeServices: 0,
    referralCode,
    referredBy,
    history: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(codeRef, {
    code: referralCode,
    ownerUid: uid,
    active: true,
    createdAt: serverTimestamp(),
  });

  batch.delete(doc(db, 'deactivatedAccounts', uid));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `loyaltyMembers/${uid}`);
  }

  const now = Date.now();
  return {
    uid,
    firstName,
    lastName,
    name,
    email,
    phone,
    stamps: 0,
    availableRewards: 0,
    lifetimeServices: 0,
    referralCode,
    referredBy,
    history: [],
    createdAt: now,
    updatedAt: now,
    source: 'cloud',
  };
}

export function subscribeLoyaltyMember(
  uid: string,
  onUpdate: (member: LoyaltyMember | null, meta: { fromCache: boolean }) => void
): Unsubscribe {
  const path = `loyaltyMembers/${uid}`;
  return onSnapshot(
    doc(db, 'loyaltyMembers', uid),
    (snap) => {
      const fromCache = snap.metadata.fromCache;
      if (!snap.exists()) {
        onUpdate(null, { fromCache });
        return;
      }
      onUpdate(mapDocToLoyaltyMember(snap.id, snap.data()), { fromCache });
    },
    (error) => {
      console.warn(`Loyalty member snapshot warning (${path}):`, error.message);
      onUpdate(null, { fromCache: true });
    }
  );
}

export function subscribeAllLoyaltyMembers(
  onUpdate: (members: LoyaltyMember[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'loyaltyMembers';
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const members: LoyaltyMember[] = [];
      snapshot.forEach((docSnap) => {
        members.push(mapDocToLoyaltyMember(docSnap.id, docSnap.data()));
      });
      members.sort((a, b) => b.updatedAt - a.updatedAt);
      onUpdate(members);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function lookupReferralCodeCloud(
  rawCode: string,
  currentUid?: string | null
): Promise<ReferralCodeLookupResult> {
  const code = normalizeReferralCodeInput(rawCode);
  if (!currentUid) {
    return {
      valid: false,
      code,
      error:
        'Please sign in with Google to apply a referral code.',
    };
  }
  if (!code || code.length < 5) {
    return {
      valid: false,
      code,
      error: 'Please enter a valid referral code (e.g. JD4829).',
    };
  }

  try {
    const snap = await getDoc(doc(db, 'referralCodes', code));
    if (!snap.exists()) {
      return {
        valid: false,
        code,
        error: `Referral code "${code}" was not found. Double-check the code or leave it blank.`,
      };
    }
    const data = snap.data();
    const ownerUid = String(data.ownerUid || '');
    if (data.active === false) {
      return {
        valid: false,
        code,
        error: `Referral code "${code}" is no longer active.`,
      };
    }
    if (ownerUid === currentUid) {
      return {
        valid: false,
        code,
        error: 'You cannot apply your own referral code. Share it with friends & family instead!',
      };
    }
    return {
      valid: true,
      code,
      ownerUid,
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message.toLowerCase() : '';
    const errCode =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (errCode.includes('permission-denied') || errMsg.includes('permission')) {
      return {
        valid: false,
        code,
        error: `Referral code "${code}" is no longer active.`,
      };
    }
    console.warn('Referral code lookup error:', error);
    return {
      valid: false,
      code,
      error: 'Could not verify referral code right now. You can still submit your booking.',
    };
  }
}

export async function ownerAwardLoyaltyStampCloud(
  appt: Appointment,
  member: LoyaltyMember
): Promise<{ nextMember: LoyaltyMember; unlockedRewardsCount: number }> {
  const vehicleLabel = `${appt.year} ${appt.make} ${appt.model}`.trim() || 'Oil Change';
  const { nextMember, unlockedRewardsCount } = applyStampDelta(member, 1, {
    note: `Completed oil change (${vehicleLabel})`,
    type: 'stamp',
    appointmentCode: appt.code,
    incrementLifetimeServices: true,
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'loyaltyMembers', member.uid), {
    stamps: nextMember.stamps,
    availableRewards: nextMember.availableRewards,
    lifetimeServices: nextMember.lifetimeServices,
    history: nextMember.history,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'appointments', appt.id), {
    loyaltyStampAwarded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `loyaltyMembers/${member.uid}`);
  }

  return { nextMember, unlockedRewardsCount };
}

export async function ownerAwardReferrerStampCloud(
  appt: Appointment,
  referrer: LoyaltyMember
): Promise<{ nextMember: LoyaltyMember; unlockedRewardsCount: number }> {
  const { nextMember, unlockedRewardsCount } = applyStampDelta(referrer, 1, {
    note: `Referral bonus: ${appt.customerName} completed first service (${appt.code})`,
    type: 'referral-bonus',
    appointmentCode: appt.code,
    incrementLifetimeServices: false,
  });

  const batch = writeBatch(db);
  batch.update(doc(db, 'loyaltyMembers', referrer.uid), {
    stamps: nextMember.stamps,
    availableRewards: nextMember.availableRewards,
    history: nextMember.history,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'appointments', appt.id), {
    referrerStampAwarded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `loyaltyMembers/${referrer.uid}`);
  }

  return { nextMember, unlockedRewardsCount };
}

export async function ownerRedeemAppointmentRewardCloud(
  appt: Appointment,
  member: LoyaltyMember
): Promise<{ redeemed: boolean; nextMember: LoyaltyMember }> {
  const { redeemed, nextMember } = redeemLoyaltyReward(member, {
    note: `Redeemed $35 Labor Credit on ${appt.code}`,
    appointmentCode: appt.code,
  });
  if (!redeemed) {
    return { redeemed: false, nextMember: member };
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'loyaltyMembers', member.uid), {
    availableRewards: nextMember.availableRewards,
    history: nextMember.history,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'appointments', appt.id), {
    loyaltyRewardRedeemed: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `loyaltyMembers/${member.uid}`);
  }

  return { redeemed: true, nextMember };
}

export async function ownerUpdateLoyaltyMemberCloud(
  nextMember: LoyaltyMember
): Promise<void> {
  const path = `loyaltyMembers/${nextMember.uid}`;
  try {
    await updateDoc(doc(db, 'loyaltyMembers', nextMember.uid), {
      firstName: nextMember.firstName.trim().slice(0, 60),
      lastName: nextMember.lastName.trim().slice(0, 60),
      name: nextMember.name.trim().slice(0, 120),
      phone: nextMember.phone.trim().slice(0, 30),
      stamps: nextMember.stamps,
      availableRewards: nextMember.availableRewards,
      lifetimeServices: nextMember.lifetimeServices,
      history: nextMember.history,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ownerDeleteLoyaltyMemberCloud(
  member: LoyaltyMember
): Promise<void> {
  const path = `loyaltyMembers/${member.uid}`;
  try {
    const [garageSnap, ownedCodesSnap] = await Promise.all([
      getDocs(collection(db, 'loyaltyMembers', member.uid, 'garage')),
      getDocs(query(collection(db, 'referralCodes'), where('ownerUid', '==', member.uid))),
    ]);

    const deleteRefs = new Map<string, ReturnType<typeof doc>>();
    deleteRefs.set(`loyaltyMembers/${member.uid}`, doc(db, 'loyaltyMembers', member.uid));

    for (const gDoc of garageSnap.docs) {
      deleteRefs.set(gDoc.ref.path, gDoc.ref);
    }

    for (const cDoc of ownedCodesSnap.docs) {
      deleteRefs.set(cDoc.ref.path, cDoc.ref);
    }

    const normCode = normalizeReferralCodeInput(member.referralCode || '');
    if (normCode.length >= 5 && normCode.length <= 16) {
      const codeRef = doc(db, 'referralCodes', normCode);
      if (!deleteRefs.has(codeRef.path)) {
        const codeSnap = await getDoc(codeRef);
        if (codeSnap.exists() && codeSnap.data()?.ownerUid === member.uid) {
          deleteRefs.set(codeRef.path, codeRef);
        }
      }
    }

    const allDeletes = Array.from(deleteRefs.values());
    const firstChunk = allDeletes.slice(0, 399);
    const remaining = allDeletes.slice(399);

    const firstBatch = writeBatch(db);
    for (const ref of firstChunk) {
      firstBatch.delete(ref);
    }
    firstBatch.set(doc(db, 'deactivatedAccounts', member.uid), {
      uid: member.uid,
      deactivatedAt: serverTimestamp(),
    });
    await firstBatch.commit();

    for (let i = 0; i < remaining.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of remaining.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    const secs = Number((val as { seconds?: number }).seconds);
    return Number.isNaN(secs) ? Date.now() : secs * 1000;
  }
  return Date.now();
}

function mapDocToAppointment(id: string, data: Record<string, unknown>): Appointment {
  const rawLabor = typeof data.laborPrice === 'number' ? data.laborPrice : Number(data.laborPrice);
  const fallbackLabor = data.packageType === 'Basic Service' ? 35 : 50;
  const addressStr = String(data.address || '');
  const travel = resolveAppointmentTravelFields({
    address: addressStr,
    finalTravelFee: typeof data.finalTravelFee === 'number' ? data.finalTravelFee : undefined,
    travelFeeWaived: Boolean(data.travelFeeWaived),
    isOutsideStandardRadius:
      typeof data.isOutsideStandardRadius === 'boolean' ? data.isOutsideStandardRadius : undefined,
    partsQuote: typeof data.partsQuote === 'number' ? data.partsQuote : null,
    totalQuote: typeof data.totalQuote === 'number' ? data.totalQuote : null,
    status: normalizeStatus(String(data.status || 'Estimate Requested')),
  });
  return {
    id,
    code: String(data.code || ''),
    customerUid: (data.customerUid as string) || null,
    customerName: String(data.customerName || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    address: addressStr,
    travelZoneId: travel.zoneId,
    distanceFromBaseMiles: null,
    distanceMiles: null,
    freeRadiusMiles: 0,
    travelRatePerMile: 0,
    billableTravelMiles: 0,
    calculatedTravelFee: travel.calculatedTravelFee,
    finalTravelFee: travel.finalTravelFee,
    travelFeeWaived: travel.travelFeeWaived,
    isOutsideStandardRadius:
      typeof data.isOutsideStandardRadius === 'boolean'
        ? data.isOutsideStandardRadius
        : travel.isOutsideStandardRadius,
    date: String(data.date || ''),
    timeFrame: String(data.timeFrame || '9:00 AM'),
    vin: String(data.vin || ''),
    year: String(data.year || ''),
    make: String(data.make || ''),
    model: String(data.model || ''),
    engine: String(data.engine || ''),
    driveType: String(data.driveType || ''),
    fuelType: String(data.fuelType || ''),
    mileage: typeof data.mileage === 'number' ? data.mileage : 0,
    packageType:
      data.packageType === 'Basic Service' ? 'Basic Service' : 'Full Service Package',
    laborPrice: Number.isFinite(rawLabor) && rawLabor >= 0 ? rawLabor : fallbackLabor,
    oilType: String(data.oilType || 'Full Synthetic'),
    partsOption: String(data.partsOption || 'Quote oil & filter for my vehicle'),
    airFilterSupply:
      data.airFilterSupply === 'customer' || data.airFilterSupply === 'mechanic'
        ? data.airFilterSupply
        : undefined,
    wiperSupply:
      data.wiperSupply === 'customer' || data.wiperSupply === 'mechanic'
        ? data.wiperSupply
        : undefined,
    partBrandPreferences: String(data.partBrandPreferences || ''),
    addons: Array.isArray(data.addons) ? data.addons.map(String) : [],
    notes: String(data.notes || ''),
    notifySms: Boolean(data.notifySms),
    notifyEmail: Boolean(data.notifyEmail),
    partsQuote: typeof data.partsQuote === 'number' ? data.partsQuote : null,
    totalQuote: typeof data.totalQuote === 'number' ? data.totalQuote : null,
    quoteLineItems:
      data.quoteLineItems && typeof data.quoteLineItems === 'object'
        ? sanitizeQuoteLineItems(data.quoteLineItems as QuoteLineItems)
        : null,
    mechanicNote: String(data.mechanicNote || ''),
    customerDeclineNote: String(data.customerDeclineNote || ''),
    status: normalizeStatus(String(data.status || 'Estimate Requested')),
    quoteUpdatedAt: data.quoteUpdatedAt ? toMillis(data.quoteUpdatedAt) : null,
    applyLoyaltyReward: Boolean(data.applyLoyaltyReward),
    referralCodeUsed: String(data.referralCodeUsed || ''),
    referrerUid: String(data.referrerUid || ''),
    loyaltyStampAwarded: Boolean(data.loyaltyStampAwarded),
    referrerStampAwarded: Boolean(data.referrerStampAwarded),
    loyaltyRewardRedeemed: Boolean(data.loyaltyRewardRedeemed),
    depositRequired:
      typeof data.depositRequired === 'boolean' ? data.depositRequired : undefined,
    depositAmount:
      typeof data.depositAmount === 'number' && Number.isFinite(data.depositAmount)
        ? data.depositAmount
        : undefined,
    depositStatus:
      data.depositStatus !== undefined ? normalizeDepositStatus(data.depositStatus) : undefined,
    depositPaidAmount:
      typeof data.depositPaidAmount === 'number' && Number.isFinite(data.depositPaidAmount)
        ? data.depositPaidAmount
        : 0,
    depositPaidAt: data.depositPaidAt ? toMillis(data.depositPaidAt) : null,
    depositPaymentMethod: normalizeDepositMethod(data.depositPaymentMethod),
    stripeCheckoutSessionId: String(data.stripeCheckoutSessionId || ''),
    stripePaymentIntentId: String(data.stripePaymentIntentId || ''),
    customerPaymentReference: String(data.customerPaymentReference || ''),
    finalPaymentStatus:
      data.finalPaymentStatus !== undefined
        ? normalizeFinalPaymentStatus(data.finalPaymentStatus)
        : undefined,
    finalPaymentMethod: String(data.finalPaymentMethod || ''),
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
    source: 'cloud',
  };
}

export function subscribePublicBookedSlots(
  onUpdate: (slots: BookedSlot[]) => void
): Unsubscribe {
  const path = 'bookedSlots';
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const slots: BookedSlot[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const rawStatus = d.status;
        const status: BookedSlot['status'] =
          rawStatus === 'En Route' ||
          rawStatus === 'Completed' ||
          rawStatus === 'Blocked'
            ? rawStatus
            : 'Confirmed';
        slots.push({
          id: docSnap.id,
          date: String(d.date || ''),
          timeFrame: String(d.timeFrame || ''),
          appointmentId: String(d.appointmentId || ''),
          status,
          updatedAt: toMillis(d.updatedAt),
        });
      });
      onUpdate(slots);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeSiteBranding(
  onUpdate: (branding: SiteBranding | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'siteSettings', 'branding'),
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(null);
        return;
      }
      const d = docSnap.data();
      onUpdate({
        logoDataUrl: String(d.logoDataUrl || ''),
        bannerDataUrl: String(d.bannerDataUrl || ''),
        heroHeadline: String(d.heroHeadline || ''),
        heroSubheadline: String(d.heroSubheadline || ''),
        mechanicPhotoDataUrl: String(d.mechanicPhotoDataUrl || ''),
        mechanicName: String(d.mechanicName || ''),
        mechanicBio: String(d.mechanicBio || ''),
        updatedAt: d.updatedAt ? toMillis(d.updatedAt) : null,
      });
    },
    (error) => {
      console.warn('Site branding snapshot warning:', error.message);
      onUpdate(null);
    }
  );
}

export async function saveSiteBrandingCloud(draft: SiteBranding): Promise<void> {
  const path = 'siteSettings/branding';
  const clean = sanitizeBrandingInput(draft);
  try {
    await setDoc(doc(db, 'siteSettings', 'branding'), {
      logoDataUrl: clean.logoDataUrl,
      bannerDataUrl: clean.bannerDataUrl,
      heroHeadline: clean.heroHeadline,
      heroSubheadline: clean.heroSubheadline,
      mechanicPhotoDataUrl: clean.mechanicPhotoDataUrl || '',
      mechanicName: clean.mechanicName || '',
      mechanicBio: clean.mechanicBio || '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSitePaymentSettings(
  onUpdate: (settings: SitePaymentSettings) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'siteSettings', 'payments'),
    (docSnap) => {
      if (!docSnap.exists()) {
        onUpdate(sanitizePaymentSettingsInput(null));
        return;
      }
      const d = docSnap.data();
      onUpdate(
        sanitizePaymentSettingsInput({
          ...(d as Partial<SitePaymentSettings>),
          updatedAt: d.updatedAt ? toMillis(d.updatedAt) : null,
        })
      );
    },
    (error) => {
      console.warn('Site payment settings snapshot warning:', error.message);
      onUpdate(sanitizePaymentSettingsInput(null));
    }
  );
}

export async function saveSitePaymentSettingsCloud(
  draft: SitePaymentSettings
): Promise<void> {
  const path = 'siteSettings/payments';
  const clean = sanitizePaymentSettingsInput(draft);
  try {
    await setDoc(doc(db, 'siteSettings', 'payments'), {
      depositEnabled: clean.depositEnabled,
      defaultDepositAmount: clean.defaultDepositAmount,
      refundPolicyText: clean.refundPolicyText,
      venmoEnabled: clean.venmoEnabled,
      venmoHandle: clean.venmoHandle,
      zelleEnabled: clean.zelleEnabled,
      zelleHandle: clean.zelleHandle,
      cashAppEnabled: clean.cashAppEnabled,
      cashAppHandle: clean.cashAppHandle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCustomerAppointments(
  uid: string,
  onUpdate: (appointments: Appointment[]) => void
): Unsubscribe {
  const path = 'appointments';
  const q = query(collection(db, path), where('customerUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Appointment[] = [];
      snapshot.forEach((docSnap) => {
        items.push(mapDocToAppointment(docSnap.id, docSnap.data()));
      });
      items.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchCustomerAppointmentsFromServer(
  uid: string
): Promise<Appointment[]> {
  const path = 'appointments';
  const q = query(collection(db, path), where('customerUid', '==', uid), limit(50));
  try {
    let snapshot;
    try {
      snapshot = await getDocsFromServer(q);
    } catch {
      snapshot = await getDocs(q);
    }
    const items: Appointment[] = [];
    snapshot.forEach((docSnap) => {
      items.push(mapDocToAppointment(docSnap.id, docSnap.data()));
    });
    items.sort((a, b) => b.createdAt - a.createdAt);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeOwnerAppointments(
  onUpdate: (appointments: Appointment[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'appointments';
  const q = query(collection(db, path), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Appointment[] = [];
      snapshot.forEach((docSnap) => {
        items.push(mapDocToAppointment(docSnap.id, docSnap.data()));
      });
      items.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(items);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCloudAppointment(
  uid: string,
  draft: Omit<Appointment, 'id'>
): Promise<Appointment> {
  const safePackage: Appointment['packageType'] =
    draft.packageType === 'Basic Service' ? 'Basic Service' : 'Full Service Package';
  const safeLaborPrice = safePackage === 'Basic Service' ? 35 : 50;

  const sanitized = sanitizeAppointmentInput({
    ...draft,
    customerUid: uid,
    packageType: safePackage,
    laborPrice: safeLaborPrice,
    status: 'Estimate Requested',
    partsQuote: null,
    totalQuote: null,
    quoteLineItems: null,
    mechanicNote: '',
    customerDeclineNote: '',
    quoteUpdatedAt: null,
  });

  const hasValidReferralPair =
    Boolean(sanitized.referralCodeUsed) &&
    /^[A-Z0-9]{5,16}$/.test(sanitized.referralCodeUsed || '') &&
    Boolean(sanitized.referrerUid) &&
    sanitized.referrerUid !== uid;

  const docRef = doc(collection(db, 'appointments'));
  const path = `appointments/${docRef.id}`;
  const travelFee = Number.isFinite(sanitized.calculatedTravelFee)
    ? sanitized.calculatedTravelFee ?? 0
    : 0;

  try {
    await setDoc(docRef, {
      code: sanitized.code,
      customerUid: uid,
      customerName: sanitized.customerName,
      phone: sanitized.phone,
      email: sanitized.email,
      address: sanitized.address,
      distanceFromBaseMiles: null,
      distanceMiles: null,
      freeRadiusMiles: 0,
      travelRatePerMile: 0,
      billableTravelMiles: 0,
      calculatedTravelFee: travelFee,
      finalTravelFee: travelFee,
      travelFeeWaived: false,
      isOutsideStandardRadius: Boolean(sanitized.isOutsideStandardRadius),
      date: sanitized.date,
      timeFrame: sanitized.timeFrame,
      vin: sanitized.vin,
      year: sanitized.year,
      make: sanitized.make,
      model: sanitized.model,
      engine: sanitized.engine,
      driveType: sanitized.driveType,
      fuelType: sanitized.fuelType,
      mileage: sanitized.mileage,
      packageType: safePackage,
      laborPrice: safeLaborPrice,
      oilType: sanitized.oilType,
      partsOption: sanitized.partsOption,
      airFilterSupply: sanitized.airFilterSupply || '',
      wiperSupply: sanitized.wiperSupply || '',
      partBrandPreferences: sanitized.partBrandPreferences || '',
      addons: sanitized.addons,
      notes: sanitized.notes,
      notifySms: Boolean(sanitized.notifySms),
      notifyEmail: Boolean(sanitized.notifyEmail),
      partsQuote: null,
      totalQuote: null,
      quoteLineItems: null,
      mechanicNote: '',
      customerDeclineNote: '',
      status: 'Estimate Requested',
      quoteUpdatedAt: null,
      applyLoyaltyReward: Boolean(sanitized.applyLoyaltyReward),
      referralCodeUsed: hasValidReferralPair ? sanitized.referralCodeUsed || '' : '',
      referrerUid: hasValidReferralPair ? sanitized.referrerUid || '' : '',
      loyaltyStampAwarded: false,
      referrerStampAwarded: false,
      loyaltyRewardRedeemed: false,
      depositRequired: false,
      depositAmount: 0,
      depositStatus: 'not_required',
      depositPaidAmount: 0,
      depositPaidAt: null,
      depositPaymentMethod: '',
      stripeCheckoutSessionId: '',
      stripePaymentIntentId: '',
      customerPaymentReference: '',
      finalPaymentStatus: 'unpaid',
      finalPaymentMethod: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...sanitized,
    id: docRef.id,
    packageType: safePackage,
    laborPrice: safeLaborPrice,
    referralCodeUsed: hasValidReferralPair ? sanitized.referralCodeUsed || '' : '',
    referrerUid: hasValidReferralPair ? sanitized.referrerUid || '' : '',
    depositRequired: false,
    depositAmount: 0,
    depositStatus: 'not_required',
    depositPaidAmount: 0,
    depositPaidAt: null,
    depositPaymentMethod: '',
    finalPaymentStatus: 'unpaid',
    finalPaymentMethod: '',
    source: 'cloud',
  };
}

export async function ownerCreateCloudAppointment(
  ownerUid: string,
  draft: Omit<Appointment, 'id'>
): Promise<Appointment> {
  const sanitized = sanitizeAppointmentInput({
    ...draft,
    customerUid: ownerUid,
  });

  const allowedStatus: AppointmentStatus =
    sanitized.status === 'Confirmed' || sanitized.status === 'Quoted'
      ? sanitized.status
      : 'Estimate Requested';

  const hasQuote = sanitized.partsQuote !== null && sanitized.totalQuote !== null;
  const docRef = doc(collection(db, 'appointments'));
  const path = `appointments/${docRef.id}`;
  const batch = writeBatch(db);

  const reqDep =
    allowedStatus === 'Quoted' && (sanitized.depositAmount ?? 25) > 0
      ? Number(Math.min(sanitized.depositAmount ?? 25, sanitized.totalQuote ?? 25).toFixed(2))
      : 0;

  batch.set(docRef, {
    code: sanitized.code,
    customerUid: ownerUid,
    customerName: sanitized.customerName,
    phone: sanitized.phone,
    email: sanitized.email,
    address: sanitized.address,
    distanceFromBaseMiles: null,
    distanceMiles: null,
    freeRadiusMiles: 0,
    travelRatePerMile: 0,
    billableTravelMiles: 0,
    calculatedTravelFee: sanitized.calculatedTravelFee ?? 0,
    finalTravelFee: sanitized.finalTravelFee ?? sanitized.calculatedTravelFee ?? 0,
    travelFeeWaived: Boolean(sanitized.travelFeeWaived),
    isOutsideStandardRadius: Boolean(sanitized.isOutsideStandardRadius),
    date: sanitized.date,
    timeFrame: sanitized.timeFrame,
    vin: sanitized.vin,
    year: sanitized.year,
    make: sanitized.make,
    model: sanitized.model,
    engine: sanitized.engine,
    driveType: sanitized.driveType,
    fuelType: sanitized.fuelType,
    mileage: sanitized.mileage,
    packageType: sanitized.packageType,
    laborPrice: sanitized.laborPrice,
    oilType: sanitized.oilType,
    partsOption: sanitized.partsOption,
    airFilterSupply: sanitized.airFilterSupply || '',
    wiperSupply: sanitized.wiperSupply || '',
    partBrandPreferences: sanitized.partBrandPreferences || '',
    addons: sanitized.addons,
    notes: sanitized.notes,
    notifySms: sanitized.notifySms,
    notifyEmail: sanitized.notifyEmail,
    partsQuote: sanitized.partsQuote,
    totalQuote: sanitized.totalQuote,
    quoteLineItems: sanitized.quoteLineItems ?? null,
    mechanicNote: sanitized.mechanicNote,
    customerDeclineNote: '',
    status: allowedStatus,
    quoteUpdatedAt: hasQuote ? serverTimestamp() : null,
    applyLoyaltyReward: Boolean(sanitized.applyLoyaltyReward),
    referralCodeUsed: sanitized.referralCodeUsed || '',
    referrerUid: sanitized.referrerUid || '',
    loyaltyStampAwarded: false,
    referrerStampAwarded: false,
    loyaltyRewardRedeemed: false,
    depositRequired: reqDep > 0,
    depositAmount: reqDep,
    depositStatus: reqDep > 0 ? 'unpaid' : 'not_required',
    depositPaidAmount: 0,
    depositPaidAt: null,
    depositPaymentMethod: '',
    stripeCheckoutSessionId: '',
    stripePaymentIntentId: '',
    customerPaymentReference: '',
    finalPaymentStatus: 'unpaid',
    finalPaymentMethod: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (allowedStatus === 'Confirmed') {
    const slotId = buildSlotId(sanitized.date, sanitized.timeFrame);
    batch.set(doc(db, 'bookedSlots', slotId), {
      date: sanitized.date,
      timeFrame: sanitized.timeFrame,
      appointmentId: docRef.id,
      status: 'Confirmed',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...sanitized,
    id: docRef.id,
    status: allowedStatus,
    source: 'cloud',
  };
}

export async function ownerSendQuoteCloud(params: {
  appointmentId: string;
  laborPrice: number;
  partsQuote: number;
  totalQuote: number;
  quoteLineItems: QuoteLineItems | null;
  mechanicNote: string;
  address?: string;
  zoneId?: import('./config/siteConfig').TravelZoneId | null;
  calculatedTravelFee?: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  isOutsideStandardRadius?: boolean;
  depositRequired?: boolean;
  depositAmount?: number;
  existingDepositStatus?: Appointment['depositStatus'];
  existingDepositPaidAmount?: number;
}): Promise<void> {
  const path = `appointments/${params.appointmentId}`;
  const payload = buildOwnerQuoteCloudPayload(params);
  try {
    await updateDoc(doc(db, 'appointments', params.appointmentId), {
      ...payload,
      quoteUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ownerRecordDepositCloud(params: {
  appointment: Appointment;
  depositStatus: DepositStatus;
  depositPaidAmount: number;
  depositPaymentMethod: DepositPaymentMethod;
  confirmSlot?: boolean;
}): Promise<void> {
  const appt = params.appointment;
  const path = `appointments/${appt.id}`;
  const batch = writeBatch(db);
  const safePaid = Math.max(0, Math.min(4500, Number(params.depositPaidAmount.toFixed(2))));
  const shouldConfirm = Boolean(params.confirmSlot && normalizeStatus(appt.status) === 'Quoted');

  const updateData: Record<string, unknown> = {
    depositStatus: params.depositStatus,
    depositPaidAmount: params.depositStatus === 'paid' ? safePaid : 0,
    depositPaymentMethod: params.depositPaymentMethod,
    depositRequired: params.depositStatus !== 'waived' && params.depositStatus !== 'not_required',
    depositPaidAt: params.depositStatus === 'paid' ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
  };

  if (shouldConfirm) {
    updateData.status = 'Confirmed';
  }

  batch.update(doc(db, 'appointments', appt.id), updateData);

  if (shouldConfirm) {
    const slotId = buildSlotId(appt.date, appt.timeFrame);
    batch.set(doc(db, 'bookedSlots', slotId), {
      date: appt.date,
      timeFrame: appt.timeFrame,
      appointmentId: appt.id,
      status: 'Confirmed',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ownerRecordFinalPaymentCloud(params: {
  appointment: Appointment;
  finalPaymentStatus: FinalPaymentStatus;
  finalPaymentMethod: string;
}): Promise<void> {
  const path = `appointments/${params.appointment.id}`;
  try {
    await updateDoc(doc(db, 'appointments', params.appointment.id), {
      finalPaymentStatus: params.finalPaymentStatus,
      finalPaymentMethod: params.finalPaymentMethod.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitCustomerP2pDepositCloud(params: {
  appointment: Appointment;
  method: 'venmo' | 'zelle' | 'cashapp';
  reference: string;
  adjustments?: CustomerQuoteRemovalResult;
}): Promise<void> {
  const appt = params.appointment;
  const path = `appointments/${appt.id}`;
  const cleanRef = params.reference.trim().slice(0, 160);
  const updateData: Record<string, unknown> = {
    depositStatus: 'pending_verification',
    depositPaymentMethod: params.method,
    customerPaymentReference: cleanRef,
    updatedAt: serverTimestamp(),
  };

  if (params.adjustments?.hasChanges) {
    updateData.addons = params.adjustments.addons;
    updateData.airFilterSupply = params.adjustments.airFilterSupply;
    updateData.wiperSupply = params.adjustments.wiperSupply;
    updateData.quoteLineItems = sanitizeQuoteLineItems(params.adjustments.quoteLineItems);
    updateData.partsQuote = params.adjustments.partsQuote;
    updateData.totalQuote = params.adjustments.totalQuote;
  }

  try {
    await updateDoc(doc(db, 'appointments', appt.id), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ownerUpdateStatusCloud(
  appt: Appointment,
  newStatus: AppointmentStatus
): Promise<void> {
  const path = `appointments/${appt.id}`;
  const slotId = buildSlotId(appt.date, appt.timeFrame);
  const batch = writeBatch(db);

  const updateFields: Record<string, unknown> = {
    status: newStatus,
    updatedAt: serverTimestamp(),
  };
  if (newStatus === 'Completed' && appt.finalPaymentStatus !== 'paid') {
    updateFields.finalPaymentStatus = 'paid';
  }

  batch.update(doc(db, 'appointments', appt.id), updateFields);

  if (newStatus === 'Confirmed' || newStatus === 'En Route' || newStatus === 'Completed') {
    batch.set(doc(db, 'bookedSlots', slotId), {
      date: appt.date,
      timeFrame: appt.timeFrame,
      appointmentId: appt.id,
      status: newStatus,
      updatedAt: serverTimestamp(),
    });
  } else if (
    appt.status === 'Confirmed' ||
    appt.status === 'En Route' ||
    appt.status === 'Completed'
  ) {
    batch.delete(doc(db, 'bookedSlots', slotId));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ownerDeleteCloudAppointment(appt: Appointment): Promise<void> {
  const path = `appointments/${appt.id}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'appointments', appt.id));

  if (
    appt.status === 'Confirmed' ||
    appt.status === 'En Route' ||
    appt.status === 'Completed'
  ) {
    const slotId = buildSlotId(appt.date, appt.timeFrame);
    batch.delete(doc(db, 'bookedSlots', slotId));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function ownerBlockSlotCloud(
  date: string,
  timeFrame: string
): Promise<void> {
  const slotId = buildSlotId(date, timeFrame);
  const path = `bookedSlots/${slotId}`;
  try {
    await setDoc(doc(db, 'bookedSlots', slotId), {
      date,
      timeFrame,
      appointmentId: OWNER_BLOCK_APPOINTMENT_ID,
      status: 'Blocked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ownerUnblockSlotCloud(
  date: string,
  timeFrame: string
): Promise<void> {
  const slotId = buildSlotId(date, timeFrame);
  const path = `bookedSlots/${slotId}`;
  try {
    await deleteDoc(doc(db, 'bookedSlots', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function ownerWipeDatabaseCloud(options?: {
  includeLoyalty?: boolean;
  includeReviews?: boolean;
}): Promise<void> {
  const apptSnap = await getDocs(query(collection(db, 'appointments'), limit(500)));
  const slotSnap = await getDocs(query(collection(db, 'bookedSlots'), limit(500)));

  const deleteRefs: Array<ReturnType<typeof doc>> = [
    ...apptSnap.docs.map((d) => d.ref),
    ...slotSnap.docs.map((d) => d.ref),
  ];
  const deactivateUids: string[] = [];

  if (options?.includeLoyalty) {
    const [membersSnap, codesSnap] = await Promise.all([
      getDocs(query(collection(db, 'loyaltyMembers'), limit(500))),
      getDocs(query(collection(db, 'referralCodes'), limit(500))),
    ]);
    for (const mDoc of membersSnap.docs) {
      deactivateUids.push(mDoc.id);
      deleteRefs.push(mDoc.ref);
      const garageSnap = await getDocs(
        query(collection(db, 'loyaltyMembers', mDoc.id, 'garage'), limit(100))
      );
      for (const gDoc of garageSnap.docs) {
        deleteRefs.push(gDoc.ref);
      }
    }
    for (const cDoc of codesSnap.docs) {
      deleteRefs.push(cDoc.ref);
    }
  }

  if (options?.includeReviews) {
    const reviewsSnap = await getDocs(query(collection(db, 'websiteReviews'), limit(500)));
    for (const rDoc of reviewsSnap.docs) {
      deleteRefs.push(rDoc.ref);
    }
  }

  for (let i = 0; i < deleteRefs.length; i += 400) {
    const batch = writeBatch(db);
    for (const ref of deleteRefs.slice(i, i + 400)) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'appointments');
    }
  }

  for (let i = 0; i < deactivateUids.length; i += 400) {
    const batch = writeBatch(db);
    for (const uid of deactivateUids.slice(i, i + 400)) {
      batch.set(doc(db, 'deactivatedAccounts', uid), {
        uid,
        deactivatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'deactivatedAccounts');
    }
  }
}

export async function confirmCloudAppointment(
  appt: Appointment,
  adjustments?: CustomerQuoteRemovalResult
): Promise<void> {
  const apptPath = `appointments/${appt.id}`;
  const slotId = buildSlotId(appt.date, appt.timeFrame);
  const batch = writeBatch(db);
  if (adjustments?.hasChanges) {
    batch.update(doc(db, 'appointments', appt.id), {
      status: 'Confirmed',
      addons: adjustments.addons,
      airFilterSupply: adjustments.airFilterSupply,
      wiperSupply: adjustments.wiperSupply,
      quoteLineItems: sanitizeQuoteLineItems(adjustments.quoteLineItems),
      partsQuote: adjustments.partsQuote,
      totalQuote: adjustments.totalQuote,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(doc(db, 'appointments', appt.id), {
      status: 'Confirmed',
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'bookedSlots', slotId), {
    date: appt.date,
    timeFrame: appt.timeFrame,
    appointmentId: appt.id,
    status: 'Confirmed',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, apptPath);
  }
}

export async function declineCloudAppointment(
  appointmentId: string,
  reason: string
): Promise<void> {
  const path = `appointments/${appointmentId}`;
  try {
    await updateDoc(doc(db, 'appointments', appointmentId), {
      status: 'Quote Declined',
      customerDeclineNote: reason.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rescheduleCloudAppointment(
  appt: Appointment,
  newDate: string,
  newTimeFrame: string
): Promise<void> {
  const path = `appointments/${appt.id}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'appointments', appt.id), {
    date: newDate,
    timeFrame: newTimeFrame,
    updatedAt: serverTimestamp(),
  });

  if (appt.status === 'Confirmed' || appt.status === 'En Route') {
    const oldSlotId = buildSlotId(appt.date, appt.timeFrame);
    const newSlotId = buildSlotId(newDate, newTimeFrame);
    if (oldSlotId !== newSlotId) {
      const oldSlotRef = doc(db, 'bookedSlots', oldSlotId);
      const oldSlotSnap = await getDoc(oldSlotRef);
      if (oldSlotSnap.exists() && oldSlotSnap.data()?.appointmentId === appt.id) {
        batch.delete(oldSlotRef);
      }
    }
    batch.set(doc(db, 'bookedSlots', newSlotId), {
      date: newDate,
      timeFrame: newTimeFrame,
      appointmentId: appt.id,
      status: appt.status,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelCloudAppointment(appt: Appointment): Promise<void> {
  const path = `appointments/${appt.id}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'appointments', appt.id), {
    status: 'Cancelled',
    updatedAt: serverTimestamp(),
  });

  if (appt.status === 'Confirmed' || appt.status === 'En Route') {
    const slotId = buildSlotId(appt.date, appt.timeFrame);
    const slotRef = doc(db, 'bookedSlots', slotId);
    const slotSnap = await getDoc(slotRef);
    if (slotSnap.exists() && slotSnap.data()?.appointmentId === appt.id) {
      batch.delete(slotRef);
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ==================== MY GARAGE SUBCOLLECTION HELPERS ====================
function mapDocToGarageVehicle(id: string, data: Record<string, unknown>): GarageVehicle {
  const clean = sanitizeGarageVehicleInput({
    nickname: String(data.nickname || ''),
    vin: String(data.vin || ''),
    year: String(data.year || ''),
    make: String(data.make || ''),
    model: String(data.model || ''),
    engine: String(data.engine || ''),
    driveType: String(data.driveType || ''),
    fuelType: String(data.fuelType || ''),
    lastMileage: typeof data.lastMileage === 'number' ? data.lastMileage : 0,
    preferredOilType: String(data.preferredOilType || ''),
    preferredPartsOption: String(data.preferredPartsOption || ''),
    preferredPackage:
      data.preferredPackage === 'Basic Service' ? 'Basic Service' : 'Full Service Package',
    airFilterSupply: data.airFilterSupply === 'customer' ? 'customer' : 'mechanic',
    wiperSupply: data.wiperSupply === 'customer' ? 'customer' : 'mechanic',
    preferOemParts: Boolean(data.preferOemParts),
    oilBrandPref: String(data.oilBrandPref || ''),
    oilFilterBrandPref: String(data.oilFilterBrandPref || ''),
    airFilterBrandPref: String(data.airFilterBrandPref || ''),
    wiperBrandPref: String(data.wiperBrandPref || ''),
    savedAddress: String(data.savedAddress || ''),
  });
  return {
    ...clean,
    id,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export function subscribeGarageVehicles(
  uid: string,
  onUpdate: (vehicles: GarageVehicle[]) => void
): Unsubscribe {
  const path = `loyaltyMembers/${uid}/garage`;
  const q = query(collection(db, 'loyaltyMembers', uid, 'garage'), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: GarageVehicle[] = [];
      snapshot.forEach((docSnap) => {
        list.push(mapDocToGarageVehicle(docSnap.id, docSnap.data()));
      });
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      onUpdate(list);
    },
    (error) => {
      console.warn(`My Garage snapshot warning (${path}):`, error.message);
      onUpdate([]);
    }
  );
}

export async function saveGarageVehicleCloud(
  uid: string,
  input: Omit<GarageVehicle, 'id' | 'createdAt' | 'updatedAt'>,
  existingVehicleId?: string
): Promise<GarageVehicle> {
  const clean = sanitizeGarageVehicleInput(input);
  const colRef = collection(db, 'loyaltyMembers', uid, 'garage');
  const docRef = existingVehicleId ? doc(colRef, existingVehicleId) : doc(colRef);
  const path = `loyaltyMembers/${uid}/garage/${docRef.id}`;

  try {
    if (existingVehicleId) {
      await updateDoc(docRef, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingVehicleId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }

  const now = Date.now();
  return {
    ...clean,
    id: docRef.id,
    createdAt: now,
    updatedAt: now,
  };
}

export async function deleteGarageVehicleCloud(
  uid: string,
  vehicleId: string
): Promise<void> {
  const path = `loyaltyMembers/${uid}/garage/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'loyaltyMembers', uid, 'garage', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==================== WEBSITE REVIEWS & CONTACT MESSAGES ====================
function mapDocToWebsiteReview(id: string, data: Record<string, unknown>): WebsiteReview {
  const clean = sanitizeWebsiteReviewInput({
    reviewerName: String(data.reviewerName || 'Verified Customer'),
    city: String(data.city || ''),
    vehicle: String(data.vehicle || ''),
    serviceType: String(data.serviceType || 'Mobile Oil Change'),
    rating: typeof data.rating === 'number' ? data.rating : 5,
    comment: String(data.comment || ''),
  });
  return {
    id,
    ...clean,
    source: 'cloud',
    createdAt: toMillis(data.createdAt),
  };
}

export function subscribeWebsiteReviews(
  onUpdate: (reviews: WebsiteReview[]) => void
): Unsubscribe {
  const path = 'websiteReviews';
  const q = query(collection(db, 'websiteReviews'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: WebsiteReview[] = [];
      snapshot.forEach((docSnap) => {
        list.push(mapDocToWebsiteReview(docSnap.id, docSnap.data()));
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (error) => {
      console.warn(`Website reviews snapshot warning (${path}):`, error.message);
      onUpdate([]);
    }
  );
}

export async function createWebsiteReviewCloud(
  uid: string,
  input: ReviewDraftInput
): Promise<WebsiteReview> {
  const clean = sanitizeWebsiteReviewInput(input);
  const docRef = doc(collection(db, 'websiteReviews'));
  const path = `websiteReviews/${docRef.id}`;
  const payload = {
    authorUid: uid,
    reviewerName: clean.reviewerName,
    city: clean.city,
    vehicle: clean.vehicle,
    serviceType: clean.serviceType,
    rating: clean.rating,
    comment: clean.comment,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: docRef.id,
    ...clean,
    source: 'cloud',
    createdAt: Date.now(),
  };
}

export async function ownerDeleteWebsiteReviewCloud(reviewId: string): Promise<void> {
  const path = `websiteReviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'websiteReviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createContactMessageCloud(
  uid: string,
  input: ContactDraftInput
): Promise<ContactMessage> {
  const clean = sanitizeContactMessageInput(input);
  const docRef = doc(collection(db, 'contactMessages'));
  const path = `contactMessages/${docRef.id}`;
  const payload = {
    senderUid: uid,
    name: clean.name,
    email: clean.email,
    topic: clean.topic,
    vehicle: clean.vehicle,
    message: clean.message,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: docRef.id,
    ...clean,
    createdAt: Date.now(),
  };
}

export function subscribeOwnerContactMessages(
  onUpdate: (messages: ContactMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'contactMessages';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ContactMessage[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          id: docSnap.id,
          name: String(d.name || ''),
          email: String(d.email || ''),
          topic: String(d.topic || 'General Question'),
          vehicle: String(d.vehicle || ''),
          message: String(d.message || ''),
          createdAt: toMillis(d.createdAt),
        });
      });
      list.sort((a, b) => b.createdAt - a.createdAt);
      onUpdate(list);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function ownerDeleteContactMessageCloud(messageId: string): Promise<void> {
  const path = `contactMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'contactMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
