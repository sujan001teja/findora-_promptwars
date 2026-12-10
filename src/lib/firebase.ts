import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref, uploadString } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { PrivateItemDetails, PublicItemReport } from '../types/findora';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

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
  path: string | null,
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

let connectionChecked = false;
export async function testFirestoreConnection(): Promise<{ ok: boolean; message?: string }> {
  if (connectionChecked) return { ok: true };
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return {
        ok: false,
        message: 'Firestore appears offline; running with local workspace.',
      };
    }
    return { ok: true };
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export async function uploadItemImageIfAvailable(
  itemId: string,
  imageDataUrl?: string,
): Promise<{ url: string; storedInFirebaseStorage: boolean }> {
  if (!imageDataUrl) {
    return { url: '', storedInFirebaseStorage: false };
  }
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return { url: '', storedInFirebaseStorage: false };
  }
  try {
    const storageRef = ref(storage, `items/${currentUser.uid}/${itemId}.jpg`);
    await uploadString(storageRef, imageDataUrl, 'data_url');
    const url = await getDownloadURL(storageRef);
    return { url, storedInFirebaseStorage: true };
  } catch {
    return { url: '', storedInFirebaseStorage: false };
  }
}

export async function persistReportToFirestore(
  item: PublicItemReport,
  privateDetails: PrivateItemDetails,
  cloudImageUrl?: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return;
  }

  const itemPath = `items/${item.id}`;
  const batch = writeBatch(db);

  const publicDocRef = doc(db, 'items', item.id);
  const contactDocRef = doc(db, 'items', item.id, 'private', 'contact');
  const secretsDocRef = doc(db, 'items', item.id, 'private', 'secrets');

  const publicPayload = {
    id: item.id,
    ownerId: user.uid,
    reportType: item.reportType,
    itemName: item.itemName.slice(0, 120),
    category: item.category,
    description: item.description.slice(0, 1500),
    visibleCharacteristics: (item.visibleCharacteristics || '').slice(0, 800),
    location: item.location.slice(0, 160),
    eventDate: item.eventDate,
    imageUrl: (cloudImageUrl || '').slice(0, 1000),
    aiVisionSummary: (item.aiVisionSummary || '').slice(0, 1000),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const privateBase = {
    ownerId: user.uid,
    reporterName: privateDetails.reporterName.slice(0, 100),
    contactInfo: privateDetails.contactInfo.slice(0, 160),
    hiddenDetails: (privateDetails.hiddenDetails || '').slice(0, 1000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(publicDocRef, publicPayload);
  batch.set(contactDocRef, privateBase);
  batch.set(secretsDocRef, privateBase);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, itemPath);
  }
}

export async function fetchUserCloudItems(uid: string): Promise<PublicItemReport[]> {
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'items'),
      where('ownerId', '==', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAt =
        data.createdAt && typeof data.createdAt.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      const updatedAt =
        data.updatedAt && typeof data.updatedAt.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : createdAt;
      return {
        id: String(data.id || d.id),
        ownerId: String(data.ownerId || uid),
        reportType: data.reportType === 'found' ? 'found' : 'lost',
        itemName: String(data.itemName || 'Item'),
        category: data.category,
        description: String(data.description || ''),
        visibleCharacteristics: String(data.visibleCharacteristics || ''),
        location: String(data.location || ''),
        eventDate: String(data.eventDate || ''),
        imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
        aiVisionSummary: data.aiVisionSummary ? String(data.aiVisionSummary) : undefined,
        status: data.status || 'open',
        isDemo: false,
        contactMasked: 'Verified Cloud Sync',
        createdAt,
        updatedAt,
      } as PublicItemReport;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'items');
  }
}
