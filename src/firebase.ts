import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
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
  SiteBranding,
} from './types/booking';
import {
  buildSlotId,
  normalizeStatus,
  sanitizeAppointmentInput,
} from './utils/bookingLogic';
import { OWNER_BLOCK_APPOINTMENT_ID } from './utils/constants';
import { sanitizeBrandingInput } from './utils/ownerLogic';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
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
  return {
    id,
    code: String(data.code || ''),
    customerUid: (data.customerUid as string) || null,
    customerName: String(data.customerName || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    address: String(data.address || ''),
    distanceFromBaseMiles:
      typeof data.distanceFromBaseMiles === 'number' ? data.distanceFromBaseMiles : null,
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
    partBrandPreferences: String(data.partBrandPreferences || ''),
    addons: Array.isArray(data.addons) ? data.addons.map(String) : [],
    notes: String(data.notes || ''),
    notifySms: Boolean(data.notifySms),
    notifyEmail: Boolean(data.notifyEmail),
    partsQuote: typeof data.partsQuote === 'number' ? data.partsQuote : null,
    totalQuote: typeof data.totalQuote === 'number' ? data.totalQuote : null,
    mechanicNote: String(data.mechanicNote || ''),
    customerDeclineNote: String(data.customerDeclineNote || ''),
    status: normalizeStatus(String(data.status || 'Estimate Requested')),
    quoteUpdatedAt: data.quoteUpdatedAt ? toMillis(data.quoteUpdatedAt) : null,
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
  const sanitized = sanitizeAppointmentInput({
    ...draft,
    customerUid: uid,
    status: 'Estimate Requested',
    partsQuote: null,
    totalQuote: null,
    mechanicNote: '',
    customerDeclineNote: '',
    quoteUpdatedAt: null,
  });

  const docRef = doc(collection(db, 'appointments'));
  const path = `appointments/${docRef.id}`;
  const batch = writeBatch(db);
  batch.set(docRef, {
    code: sanitized.code,
    customerUid: uid,
    customerName: sanitized.customerName,
    phone: sanitized.phone,
    email: sanitized.email,
    address: sanitized.address,
    distanceFromBaseMiles: sanitized.distanceFromBaseMiles,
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
    partBrandPreferences: sanitized.partBrandPreferences || '',
    addons: sanitized.addons,
    notes: sanitized.notes,
    notifySms: sanitized.notifySms,
    notifyEmail: sanitized.notifyEmail,
    partsQuote: null,
    totalQuote: null,
    mechanicNote: '',
    customerDeclineNote: '',
    status: 'Estimate Requested',
    quoteUpdatedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...sanitized,
    id: docRef.id,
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
    partBrandPreferences: sanitized.partBrandPreferences || '',
    addons: sanitized.addons,
    notes: sanitized.notes,
    notifySms: sanitized.notifySms,
    notifyEmail: sanitized.notifyEmail,
    partsQuote: sanitized.partsQuote,
    totalQuote: sanitized.totalQuote,
    mechanicNote: sanitized.mechanicNote,
    customerDeclineNote: '',
    status: allowedStatus,
    quoteUpdatedAt: hasQuote ? serverTimestamp() : null,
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
  mechanicNote: string;
}): Promise<void> {
  const path = `appointments/${params.appointmentId}`;
  try {
    await updateDoc(doc(db, 'appointments', params.appointmentId), {
      laborPrice: params.laborPrice,
      partsQuote: params.partsQuote,
      totalQuote: params.totalQuote,
      mechanicNote: params.mechanicNote.trim().slice(0, 600),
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

export async function ownerWipeDatabaseCloud(): Promise<void> {
  const apptSnap = await getDocs(collection(db, 'appointments'));
  const slotSnap = await getDocs(collection(db, 'bookedSlots'));

  const refs = [
    ...apptSnap.docs.map((d) => d.ref),
    ...slotSnap.docs.map((d) => d.ref),
  ];

  // Commit in chunks of 400 to stay safely below Firestore 500-op batch ceiling
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + 400)) {
      batch.delete(ref);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'appointments');
    }
  }
}

export async function confirmCloudAppointment(appt: Appointment): Promise<void> {
  const apptPath = `appointments/${appt.id}`;
  const slotId = buildSlotId(appt.date, appt.timeFrame);
  const batch = writeBatch(db);
  batch.update(doc(db, 'appointments', appt.id), {
    status: 'Confirmed',
    updatedAt: serverTimestamp(),
  });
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
