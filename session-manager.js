/**
 * session-manager.js - Session timeout and auto-lock functionality
 * Automatically locks the extension after period of inactivity for security
 */

const DEFAULT_TIMEOUT = 15 * 60 * 1000; // 15 minutes
const MIN_TIMEOUT = 5 * 60 * 1000; // 5 minutes
const MAX_TIMEOUT = 60 * 60 * 1000; // 1 hour

let sessionTimeout = null;
let sessionActive = false;
let lastActivity = Date.now();

/**
 * Initialize session with timeout setting
 * @param {number} timeoutMs - Timeout in milliseconds
 */
export function initSession(timeoutMs = DEFAULT_TIMEOUT) {
  const timeout = Math.max(MIN_TIMEOUT, Math.min(MAX_TIMEOUT, timeoutMs));
  
  sessionActive = true;
  lastActivity = Date.now();
  
  // Clear existing timeout
  if (sessionTimeout) {
    clearTimeout(sessionTimeout);
  }
  
  // Set new timeout
  sessionTimeout = setTimeout(() => {
    lockSession();
  }, timeout);
  
  console.log(`Session initialized with ${timeout / 1000}s timeout`);
}

/**
 * Reset the inactivity timer
 */
export function resetActivityTimer() {
  if (!sessionActive) {
    return;
  }
  
  lastActivity = Date.now();
  
  // Get timeout setting
  chrome.storage.local.get(['sessionTimeout'], (result) => {
    const timeout = result.sessionTimeout || DEFAULT_TIMEOUT;
    initSession(timeout);
  });
}

/**
 * Lock the session and clear sensitive data
 */
export async function lockSession() {
  if (!sessionActive) {
    return;
  }
  
  console.log('Locking session due to inactivity');
  
  sessionActive = false;
  
  if (sessionTimeout) {
    clearTimeout(sessionTimeout);
    sessionTimeout = null;
  }
  
  // Clear sensitive data from session storage
  try {
    await chrome.storage.session.clear();
    console.log('Session storage cleared');
  } catch (error) {
    console.error('Error clearing session storage:', error);
  }
  
  // Notify all tabs to lock
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, { action: 'sessionLocked' }).catch(() => {
        // Ignore errors for tabs that don't have content script
      });
    }
  } catch (error) {
    console.error('Error notifying tabs:', error);
  }
  
  // Close any open extension pages (popup will auto-reload)
  chrome.runtime.sendMessage({ action: 'sessionLocked' }).catch(() => {
    // Ignore if no listeners
  });
}

/**
 * Check if session is active
 * @returns {boolean}
 */
export function isSessionActive() {
  return sessionActive;
}

/**
 * Get time until session expires
 * @returns {number} Milliseconds until expiration
 */
export function getTimeUntilExpiration() {
  if (!sessionActive) {
    return 0;
  }
  
  return new Promise((resolve) => {
    chrome.storage.local.get(['sessionTimeout'], (result) => {
      const timeout = result.sessionTimeout || DEFAULT_TIMEOUT;
      const elapsed = Date.now() - lastActivity;
      resolve(Math.max(0, timeout - elapsed));
    });
  });
}

/**
 * End session manually
 */
export async function endSession() {
  await lockSession();
}

/**
 * Set session timeout duration
 * @param {number} timeoutMs - Timeout in milliseconds
 */
export async function setSessionTimeout(timeoutMs) {
  const timeout = Math.max(MIN_TIMEOUT, Math.min(MAX_TIMEOUT, timeoutMs));
  await chrome.storage.local.set({ sessionTimeout: timeout });
  
  // Restart session with new timeout
  if (sessionActive) {
    initSession(timeout);
  }
}

/**
 * Get configured session timeout
 * @returns {Promise<number>} Timeout in milliseconds
 */
export async function getSessionTimeout() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['sessionTimeout'], (result) => {
      resolve(result.sessionTimeout || DEFAULT_TIMEOUT);
    });
  });
}

// Export constants for use in UI
export const SESSION_TIMEOUTS = {
  MIN: MIN_TIMEOUT,
  MAX: MAX_TIMEOUT,
  DEFAULT: DEFAULT_TIMEOUT
};
