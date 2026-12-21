const ENCRYPTED_STORAGE_KEY = "pagewise_gemini_api_key_enc";
const LEGACY_PLAINTEXT_STORAGE_KEY = "pagewise_gemini_api_key";

const KEYSTORE_DB_NAME = "pagewise_keystore";
const KEYSTORE_DB_VERSION = 1;
const KEYSTORE_STORE_NAME = "keys";
const GEMINI_CRYPTO_KEY_ID = "gemini_aes_gcm_v1";

interface EncryptedPayload {
  v: 1;
  alg: "AES-GCM";
  iv: string;
  ct: string;
}

export interface LoadApiKeyResult {
  key: string;
  decryptionFailed?: boolean;
}

function isWebCryptoAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined" &&
    typeof window.indexedDB !== "undefined" &&
    typeof window.crypto !== "undefined" &&
    typeof window.crypto.subtle !== "undefined"
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openKeystoreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(KEYSTORE_DB_NAME, KEYSTORE_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(KEYSTORE_STORE_NAME)) {
        db.createObjectStore(KEYSTORE_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open keystore DB."));
  });
}

async function readStoredCryptoKey(): Promise<CryptoKey | null> {
  const db = await openKeystoreDb();
  try {
    return await new Promise<CryptoKey | null>((resolve, reject) => {
      const tx = db.transaction(KEYSTORE_STORE_NAME, "readonly");
      const store = tx.objectStore(KEYSTORE_STORE_NAME);
      const req = store.get(GEMINI_CRYPTO_KEY_ID);
      req.onsuccess = () => resolve((req.result as CryptoKey | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Failed to read CryptoKey."));
    });
  } finally {
    db.close();
  }
}

async function writeStoredCryptoKey(key: CryptoKey): Promise<void> {
  const db = await openKeystoreDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KEYSTORE_STORE_NAME, "readwrite");
      const store = tx.objectStore(KEYSTORE_STORE_NAME);
      const req = store.put(key, GEMINI_CRYPTO_KEY_ID);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("Failed to store CryptoKey."));
    });
  } finally {
    db.close();
  }
}

async function deleteStoredCryptoKey(): Promise<void> {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    return;
  }
  const db = await openKeystoreDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(KEYSTORE_STORE_NAME, "readwrite");
      const store = tx.objectStore(KEYSTORE_STORE_NAME);
      const req = store.delete(GEMINI_CRYPTO_KEY_ID);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("Failed to delete CryptoKey."));
    });
  } finally {
    db.close();
  }
}

async function getOrCreateCryptoKey(): Promise<CryptoKey> {
  const existing = await readStoredCryptoKey();
  if (existing) return existing;

  // Non-extractable 256-bit AES-GCM key: raw key material can never be exported
  const generated = await window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  await writeStoredCryptoKey(generated);
  return generated;
}

/**
 * Encrypts the Gemini API key with a non-extractable AES-256-GCM CryptoKey
 * stored in IndexedDB and writes only the random 12-byte IV + ciphertext
 * to localStorage. Never leaves plaintext in localStorage.
 */
export async function saveEncryptedApiKey(plainKey: string): Promise<void> {
  if (typeof window === "undefined") return;

  // Always purge any legacy plaintext entry
  try {
    window.localStorage.removeItem(LEGACY_PLAINTEXT_STORAGE_KEY);
  } catch {
    // ignore
  }

  const trimmed = plainKey.trim();
  if (!trimmed) {
    await clearEncryptedApiKey();
    return;
  }

  if (!isWebCryptoAvailable()) {
    return;
  }

  const cryptoKey = await getOrCreateCryptoKey();
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(trimmed);

  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    encoded
  );

  const payload: EncryptedPayload = {
    v: 1,
    alg: "AES-GCM",
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuffer)),
  };

  window.localStorage.setItem(ENCRYPTED_STORAGE_KEY, JSON.stringify(payload));
}

/**
 * Loads and decrypts the saved Gemini API key into memory.
 * - Seamlessly migrates any legacy plaintext entry into AES-GCM encrypted storage.
 * - If decryption fails or the IndexedDB CryptoKey is missing, clears stale data
 *   and signals decryptionFailed so the UI can prompt the user to re-enter.
 */
export async function loadEncryptedApiKey(): Promise<LoadApiKeyResult> {
  if (!isWebCryptoAvailable()) {
    return { key: "" };
  }

  try {
    // One-time silent upgrade if an older plaintext key was present in this browser
    const legacyPlain = window.localStorage.getItem(LEGACY_PLAINTEXT_STORAGE_KEY);
    if (legacyPlain && legacyPlain.trim()) {
      const cleaned = legacyPlain.trim();
      await saveEncryptedApiKey(cleaned);
      return { key: cleaned };
    }

    const raw = window.localStorage.getItem(ENCRYPTED_STORAGE_KEY);
    if (!raw) {
      return { key: "" };
    }

    const parsed = JSON.parse(raw) as Partial<EncryptedPayload>;
    if (
      parsed.v !== 1 ||
      parsed.alg !== "AES-GCM" ||
      typeof parsed.iv !== "string" ||
      typeof parsed.ct !== "string"
    ) {
      await clearEncryptedApiKey();
      return { key: "", decryptionFailed: true };
    }

    const cryptoKey = await readStoredCryptoKey();
    if (!cryptoKey) {
      await clearEncryptedApiKey();
      return { key: "", decryptionFailed: true };
    }

    const iv = base64ToBytes(parsed.iv);
    const ciphertext = base64ToBytes(parsed.ct);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      cryptoKey,
      ciphertext
    );

    const plainKey = new TextDecoder().decode(decryptedBuffer).trim();
    if (!plainKey) {
      await clearEncryptedApiKey();
      return { key: "", decryptionFailed: true };
    }

    return { key: plainKey };
  } catch {
    await clearEncryptedApiKey();
    return { key: "", decryptionFailed: true };
  }
}

/**
 * Deletes both the encrypted ciphertext in localStorage (and any legacy plaintext)
 * and the non-extractable CryptoKey stored in IndexedDB.
 */
export async function clearEncryptedApiKey(): Promise<void> {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(ENCRYPTED_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_PLAINTEXT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }

  try {
    await deleteStoredCryptoKey();
  } catch {
    // ignore IndexedDB errors
  }
}
