import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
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
  BookedSlot,
  ContactMessage,
  GarageVehicle,
  LoyaltyHistoryEntry,
  LoyaltyMember,
  QuoteLineItems,
  ReferralCodeLookupResult,
  SiteBranding,
  WebsiteReview,
} from './types/booking';
import {
  buildSlotId,
  normalizeStatus,
  sanitizeAppointmentInput,
  sanitizeQuoteLineItems,
  type CustomerQuoteRemovalResult,
} from './utils/bookingLogic';
import { sanitizeGarageVehicleInput } from './utils/garageLogic';
import { extractAuthErrorCode } from './utils/authError';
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

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Ensure sign-in persists across reloads without blocking the click gesture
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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeToAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

let signInInFlight: Promise<User | null> | null = null;

function isInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function completeGoogleRedirectSignIn(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

export async function signInWithGoogle(): Promise<User | null> {
  if (signInInFlight) {
    return signInInFlight;
  }

  const run = (async (): Promise<User | null> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      return result.user;
    } catch (error) {
      const code = extractAuthErrorCode(error);
      // On standalone hosts (e.g. Vercel on mobile Safari/Chrome), automatically fall back
      // to full-page redirect if the browser blocks popups. Never redirect inside an iframe.
      if (
        !isInsideIframe() &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return null;
      }
      throw error;
    }
  })();

  signInInFlight = run.finally(() => {
    signInInFlight = null;
  });

  return signInInFlight;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function createCodedAuthError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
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

export async function signInWithEmailPasswordCloud(
  email: string,
  password: string
): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  const isOwnerAccount =
    cred.user.emailVerified &&
    cred.user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase();

  if (!isOwnerAccount) {
    const [memberSnap, deactivatedSnap] = await Promise.all([
      getDoc(doc(db, 'loyaltyMembers', cred.user.uid)),
      getDoc(doc(db, 'deactivatedAccounts', cred.user.uid)).catch(() => null),
    ]);
    if (!memberSnap.exists() || Boolean(deactivatedSnap?.exists())) {
      await signOut(auth);
      throw createCodedAuthError(
        'auth/account-deactivated',
        'This account has been deactivated. Switch to Create Account to sign up again.'
      );
    }
  }
  return cred.user;
}

export async function sendPasswordResetCloud(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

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
      // Skip candidate if denied (e.g., inactive/orphaned code doc)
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
  const firstName = params.firstName.trim().slice(0, 60);
  const lastName = params.lastName.trim().slice(0, 60);
  const name = `${firstName} ${lastName}`.trim().slice(0, 120);
  const email = params.email.trim().toLowerCase().slice(0, 160);
  const phone = params.phone.trim().slice(0, 30);
  const referredBy = normalizeReferralCodeInput(params.referredBy || '');

  const referralCode = await findAvailableReferralCodeCloud(firstName, lastName, phone);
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

  // Atomically clear any prior owner deactivation tombstone when the customer signs up again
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

export async function signUpLoyaltyWithEmailPasswordCloud(params: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone: string;
  referredBy?: string;
}): Promise<{ user: User; member: LoyaltyMember }> {
  const trimmedEmail = params.email.trim();
  const fullName = `${params.firstName.trim()} ${params.lastName.trim()}`.trim();
  let signedUser: User;

  try {
    const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, params.password);
    signedUser = cred.user;
  } catch (createErr) {
    const code = extractAuthErrorCode(createErr);
    if (code !== 'auth/email-already-in-use') {
      throw createErr;
    }

    // If this email belonged to a previously deleted/deactivated customer, allow clean re-signup
    let existingCred;
    try {
      existingCred = await signInWithEmailAndPassword(auth, trimmedEmail, params.password);
    } catch {
      throw createCodedAuthError(
        'auth/re-signup-password-mismatch',
        'This email was previously registered. Enter your previous password to re-register, or click Forgot Password to reset it first.'
      );
    }

    const existingMemberSnap = await getDoc(doc(db, 'loyaltyMembers', existingCred.user.uid));
    if (existingMemberSnap.exists()) {
      await signOut(auth);
      throw createErr;
    }

    signedUser = existingCred.user;
  }

  try {
    await updateProfile(signedUser, { displayName: fullName });
  } catch {
    // Non-fatal if displayName update fails
  }

  const member = await createLoyaltyProfileCloud(signedUser.uid, {
    firstName: params.firstName,
    lastName: params.lastName,
    email: trimmedEmail,
    phone: params.phone,
    referredBy: params.referredBy,
  });
  return { user: signedUser, member };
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
        'Please sign in or create a free Driveway Rewards account to apply a referral code.',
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
      deleteRefs.set(codeRef.path, codeRef);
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
  const travel = resolveAppointmentTravelFields({
    distanceFromBaseMiles:
      typeof data.distanceFromBaseMiles === 'number' ? data.distanceFromBaseMiles : null,
    distanceMiles: typeof data.distanceMiles === 'number' ? data.distanceMiles : null,
    freeRadiusMiles: typeof data.freeRadiusMiles === 'number' ? data.freeRadiusMiles : undefined,
    travelRatePerMile:
      typeof data.travelRatePerMile === 'number' ? data.travelRatePerMile : undefined,
    finalTravelFee: typeof data.finalTravelFee === 'number' ? data.finalTravelFee : undefined,
    travelFeeWaived: Boolean(data.travelFeeWaived),
  });
  return {
    id,
    code: String(data.code || ''),
    customerUid: (data.customerUid as string) || null,
    customerName: String(data.customerName || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    address: String(data.address || ''),
    distanceFromBaseMiles: travel.distanceMiles,
    distanceMiles: travel.distanceMiles,
    freeRadiusMiles: travel.freeRadiusMiles,
    travelRatePerMile: travel.travelRatePerMile,
    billableTravelMiles: travel.billableTravelMiles,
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
  const path = 'siteSettings/branding';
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
  const q = query(collection(db, path), limit(150));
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
  const distMiles =
    typeof sanitized.distanceFromBaseMiles === 'number' &&
    Number.isFinite(sanitized.distanceFromBaseMiles)
      ? sanitized.distanceFromBaseMiles
      : null;

  try {
    await setDoc(docRef, {
      code: sanitized.code,
      customerUid: uid,
      customerName: sanitized.customerName,
      phone: sanitized.phone,
      email: sanitized.email,
      address: sanitized.address,
      distanceFromBaseMiles: distMiles,
      distanceMiles: distMiles,
      freeRadiusMiles: sanitized.freeRadiusMiles ?? 5,
      travelRatePerMile: sanitized.travelRatePerMile ?? 3,
      billableTravelMiles: sanitized.billableTravelMiles ?? 0,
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

  batch.set(docRef, {
    code: sanitized.code,
    customerUid: ownerUid,
    customerName: sanitized.customerName,
    phone: sanitized.phone,
    email: sanitized.email,
    address: sanitized.address,
    distanceFromBaseMiles: sanitized.distanceFromBaseMiles,
    distanceMiles: sanitized.distanceMiles ?? sanitized.distanceFromBaseMiles,
    freeRadiusMiles: sanitized.freeRadiusMiles ?? 5,
    travelRatePerMile: sanitized.travelRatePerMile ?? 3,
    billableTravelMiles: sanitized.billableTravelMiles ?? 0,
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
  distanceMiles?: number | null;
  freeRadiusMiles?: number;
  travelRatePerMile?: number;
  billableTravelMiles?: number;
  calculatedTravelFee?: number;
  finalTravelFee?: number;
  travelFeeWaived?: boolean;
  isOutsideStandardRadius?: boolean;
}): Promise<void> {
  const path = `appointments/${params.appointmentId}`;
  const travel = resolveAppointmentTravelFields({
    distanceMiles: params.distanceMiles ?? null,
    freeRadiusMiles: params.freeRadiusMiles,
    travelRatePerMile: params.travelRatePerMile,
    finalTravelFee: params.finalTravelFee,
    travelFeeWaived: Boolean(params.travelFeeWaived),
  });
  const safeLabor = Number.isFinite(params.laborPrice)
    ? Math.max(0, Math.min(500, Math.round(params.laborPrice * 100) / 100))
    : 0;
  const safeParts = Number.isFinite(params.partsQuote)
    ? Math.max(0, Math.min(2000, Math.round(params.partsQuote * 100) / 100))
    : 0;
  const safeTotal = Number.isFinite(params.totalQuote)
    ? Math.max(0, Math.min(4500, Math.round(params.totalQuote * 100) / 100))
    : Math.max(
        0,
        Math.min(4500, Math.round((safeLabor + safeParts + travel.finalTravelFee) * 100) / 100)
      );
  try {
    await updateDoc(doc(db, 'appointments', params.appointmentId), {
      laborPrice: safeLabor,
      partsQuote: safeParts,
      totalQuote: safeTotal,
      quoteLineItems: sanitizeQuoteLineItems(params.quoteLineItems),
      mechanicNote: params.mechanicNote.trim().slice(0, 600),
      distanceFromBaseMiles: travel.distanceMiles,
      distanceMiles: travel.distanceMiles,
      freeRadiusMiles: travel.freeRadiusMiles,
      travelRatePerMile: travel.travelRatePerMile,
      billableTravelMiles: travel.billableTravelMiles,
      calculatedTravelFee: travel.calculatedTravelFee,
      finalTravelFee: travel.finalTravelFee,
      travelFeeWaived: travel.travelFeeWaived,
      isOutsideStandardRadius: travel.isOutsideStandardRadius,
      status: 'Quoted',
      quoteUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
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

  batch.update(doc(db, 'appointments', appt.id), {
    status: newStatus,
    updatedAt: serverTimestamp(),
  });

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
  const apptSnap = await getDocs(collection(db, 'appointments'));
  const slotSnap = await getDocs(collection(db, 'bookedSlots'));

  const deleteRefs: Array<ReturnType<typeof doc>> = [
    ...apptSnap.docs.map((d) => d.ref),
    ...slotSnap.docs.map((d) => d.ref),
  ];
  const deactivateUids: string[] = [];

  if (options?.includeLoyalty) {
    const [membersSnap, codesSnap] = await Promise.all([
      getDocs(collection(db, 'loyaltyMembers')),
      getDocs(collection(db, 'referralCodes')),
    ]);
    for (const mDoc of membersSnap.docs) {
      deactivateUids.push(mDoc.id);
      deleteRefs.push(mDoc.ref);
      const garageSnap = await getDocs(collection(db, 'loyaltyMembers', mDoc.id, 'garage'));
      for (const gDoc of garageSnap.docs) {
        deleteRefs.push(gDoc.ref);
      }
    }
    for (const cDoc of codesSnap.docs) {
      deleteRefs.push(cDoc.ref);
    }
  }

  if (options?.includeReviews) {
    const reviewsSnap = await getDocs(collection(db, 'websiteReviews'));
    for (const rDoc of reviewsSnap.docs) {
      deleteRefs.push(rDoc.ref);
    }
  }

  // Commit deletes in chunks of 400 to stay safely below Firestore 500-op batch ceiling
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

  // Write deactivation tombstones for wiped loyalty accounts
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
      batch.delete(doc(db, 'bookedSlots', oldSlotId));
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
    batch.delete(doc(db, 'bookedSlots', slotId));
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
  input: ReviewDraftInput
): Promise<WebsiteReview> {
  const clean = sanitizeWebsiteReviewInput(input);
  const docRef = doc(collection(db, 'websiteReviews'));
  const path = `websiteReviews/${docRef.id}`;
  const payload = {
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

export async function createContactMessageCloud(
  input: ContactDraftInput
): Promise<ContactMessage> {
  const clean = sanitizeContactMessageInput(input);
  const docRef = doc(collection(db, 'contactMessages'));
  const path = `contactMessages/${docRef.id}`;
  const payload = {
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


