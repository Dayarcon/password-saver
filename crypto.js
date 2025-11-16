/**
 * crypto.js - AES-GCM encryption/decryption using Web Crypto API
 * Implements master password derivation via PBKDF2
 */

// Generate a cryptographic key from a passphrase using PBKDF2
export async function deriveKey(passphrase, salt = null) {
  const encoder = new TextEncoder();
  
  // Use provided salt or generate new one
  const keySalt = salt || crypto.getRandomValues(new Uint8Array(16));
  
  // Import passphrase as key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveBits', 'deriveKey']
  );
  
  // Derive AES-GCM key from passphrase
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: keySalt,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  
  return { key, salt: keySalt };
}

// Encrypt text using AES-GCM
export async function encrypt(text, key) {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    
    // Generate random IV (Initialization Vector)
    const iv = crypto.getRandomValues(new Uint8Array(12));
    
    // Encrypt the data
    const encryptedData = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv
      },
      key,
      data
    );
    
    // Combine IV and encrypted data
    const result = new Uint8Array(iv.length + encryptedData.byteLength);
    result.set(iv, 0);
    result.set(new Uint8Array(encryptedData), iv.length);
    
    // Return as base64 string
    return {
      cipherText: arrayBufferToBase64(result),
      iv: arrayBufferToBase64(iv)
    };
  } catch (error) {
    console.error('Encryption error:', error);
    throw new Error('Failed to encrypt data');
  }
}

// Decrypt ciphertext using AES-GCM
export async function decrypt(cipherText, key) {
  try {
    // Convert base64 back to Uint8Array
    const encryptedData = base64ToArrayBuffer(cipherText);
    
    // Extract IV (first 12 bytes)
    const iv = encryptedData.slice(0, 12);
    const data = encryptedData.slice(12);
    
    // Decrypt the data
    const decryptedData = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv
      },
      key,
      data
    );
    
    // Decode and return text
    const decoder = new TextDecoder();
    return decoder.decode(decryptedData);
  } catch (error) {
    console.error('Decryption error:', error);
    throw new Error('Failed to decrypt data - invalid key or corrupted data');
  }
}

// Hash master password for verification (not for encryption)
export async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return arrayBufferToBase64(new Uint8Array(hashBuffer));
}

// Verify master password against stored hash
export async function verifyPassword(password, storedHash) {
  const hash = await hashPassword(password);
  return hash === storedHash;
}

// Helper: Convert ArrayBuffer to Base64
function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Helper: Convert Base64 to ArrayBuffer
function base64ToArrayBuffer(base64) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Store master password salt in chrome storage
export async function storeMasterPasswordSalt(salt) {
  const saltBase64 = arrayBufferToBase64(salt);
  await chrome.storage.local.set({ masterPasswordSalt: saltBase64 });
}

// Retrieve master password salt from chrome storage
export async function getMasterPasswordSalt() {
  const result = await chrome.storage.local.get(['masterPasswordSalt']);
  if (result.masterPasswordSalt) {
    return base64ToArrayBuffer(result.masterPasswordSalt);
  }
  return null;
}

// Store master password hash for verification
export async function storeMasterPasswordHash(hash) {
  await chrome.storage.local.set({ masterPasswordHash: hash });
}

// Get stored master password hash
export async function getMasterPasswordHash() {
  const result = await chrome.storage.local.get(['masterPasswordHash']);
  return result.masterPasswordHash || null;
}
