/**
 * breach-checker.js - Password breach detection using Have I Been Pwned API
 * Uses k-anonymity model - only sends first 5 chars of SHA-1 hash
 */

// Cache breach check results (hash prefix -> result)
const breachCache = new Map();
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Check if a password has been exposed in known data breaches
 * @param {string} password - The password to check
 * @returns {Promise<{breached: boolean, count: number, checked: boolean}>}
 */
export async function checkPasswordBreach(password) {
  try {
    // Hash the password using SHA-1
    const hash = await sha1(password);
    const hashUpper = hash.toUpperCase();
    
    // Use k-anonymity: only send first 5 characters
    const prefix = hashUpper.substring(0, 5);
    const suffix = hashUpper.substring(5);
    
    // Check cache first
    const cached = getCachedResult(prefix);
    if (cached) {
      const count = cached.hashes.get(suffix) || 0;
      return {
        breached: count > 0,
        count: count,
        checked: true
      };
    }
    
    // Make API request
    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      method: 'GET',
      headers: {
        'Add-Padding': 'true' // Request padding for extra privacy
      }
    });
    
    if (!response.ok) {
      console.error('Breach check failed:', response.status);
      return {
        breached: false,
        count: 0,
        checked: false
      };
    }
    
    const text = await response.text();
    const hashes = parseBreachResponse(text);
    
    // Cache the result
    cacheResult(prefix, hashes);
    
    // Check if our suffix is in the results
    const count = hashes.get(suffix) || 0;
    
    return {
      breached: count > 0,
      count: count,
      checked: true
    };
  } catch (error) {
    console.error('Error checking breach:', error);
    return {
      breached: false,
      count: 0,
      checked: false
    };
  }
}

/**
 * Check multiple passwords in batch
 * @param {string[]} passwords - Array of passwords to check
 * @returns {Promise<Map<string, {breached: boolean, count: number}>>}
 */
export async function checkPasswordsBatch(passwords) {
  const results = new Map();
  
  // Process in parallel with rate limiting
  const chunks = chunkArray(passwords, 5); // 5 at a time
  
  for (const chunk of chunks) {
    const promises = chunk.map(async (password) => {
      const result = await checkPasswordBreach(password);
      return { password, result };
    });
    
    const chunkResults = await Promise.all(promises);
    chunkResults.forEach(({ password, result }) => {
      results.set(password, result);
    });
    
    // Rate limit: wait 100ms between chunks
    if (chunks.indexOf(chunk) < chunks.length - 1) {
      await sleep(100);
    }
  }
  
  return results;
}

/**
 * Calculate SHA-1 hash of a string
 * @param {string} str - String to hash
 * @returns {Promise<string>} - Hex string of hash
 */
async function sha1(str) {
  const buffer = new TextEncoder().encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-1', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Parse the API response into a map
 * @param {string} text - Response text
 * @returns {Map<string, number>} - Map of hash suffixes to counts
 */
function parseBreachResponse(text) {
  const hashes = new Map();
  const lines = text.trim().split('\n');
  
  for (const line of lines) {
    const [suffix, count] = line.split(':');
    if (suffix && count) {
      hashes.set(suffix.trim(), parseInt(count.trim(), 10));
    }
  }
  
  return hashes;
}

/**
 * Cache breach check results
 */
function cacheResult(prefix, hashes) {
  breachCache.set(prefix, {
    hashes: hashes,
    timestamp: Date.now()
  });
  
  // Clean old cache entries
  cleanCache();
}

/**
 * Get cached result if available and fresh
 */
function getCachedResult(prefix) {
  const cached = breachCache.get(prefix);
  
  if (!cached) {
    return null;
  }
  
  // Check if cache is still fresh
  if (Date.now() - cached.timestamp > CACHE_DURATION) {
    breachCache.delete(prefix);
    return null;
  }
  
  return cached;
}

/**
 * Clean expired cache entries
 */
function cleanCache() {
  const now = Date.now();
  for (const [prefix, data] of breachCache.entries()) {
    if (now - data.timestamp > CACHE_DURATION) {
      breachCache.delete(prefix);
    }
  }
}

/**
 * Get breach statistics for all stored credentials
 * @returns {Promise<{total: number, breached: number, safe: number, unchecked: number}>}
 */
export async function getBreachStatistics() {
  try {
    const { credentials } = await chrome.storage.local.get(['credentials']);
    
    if (!credentials || credentials.length === 0) {
      return { total: 0, breached: 0, safe: 0, unchecked: 0 };
    }
    
    // Get stored breach check results
    const { breachResults } = await chrome.storage.local.get(['breachResults']);
    const results = breachResults || {};
    
    let breached = 0;
    let safe = 0;
    let unchecked = 0;
    
    for (const cred of credentials) {
      const key = `${cred.site}_${cred.username}`;
      const result = results[key];
      
      if (result && result.checked) {
        if (result.breached) {
          breached++;
        } else {
          safe++;
        }
      } else {
        unchecked++;
      }
    }
    
    return {
      total: credentials.length,
      breached,
      safe,
      unchecked
    };
  } catch (error) {
    console.error('Error getting breach statistics:', error);
    return { total: 0, breached: 0, safe: 0, unchecked: 0 };
  }
}

/**
 * Check all stored credentials for breaches
 * @param {CryptoKey} masterKey - Master encryption key to decrypt passwords
 * @param {function} progressCallback - Called with progress updates
 * @returns {Promise<{checked: number, breached: number, errors: number}>}
 */
export async function checkAllCredentials(masterKey, progressCallback = null) {
  try {
    const { credentials } = await chrome.storage.local.get(['credentials']);
    
    if (!credentials || credentials.length === 0) {
      return { checked: 0, breached: 0, errors: 0 };
    }
    
    // Import crypto functions
    const { decrypt } = await import('./crypto.js');
    
    let checked = 0;
    let breached = 0;
    let errors = 0;
    
    const breachResults = {};
    
    // Process credentials one by one
    for (const cred of credentials) {
      try {
        // Decrypt password
        const password = await decrypt(cred.encryptedPassword, masterKey);
        
        // Check breach
        const result = await checkPasswordBreach(password);
        
        // Store result
        const key = `${cred.site}_${cred.username}`;
        breachResults[key] = {
          breached: result.breached,
          count: result.count,
          checked: result.checked,
          checkedAt: new Date().toISOString()
        };
        
        if (result.checked) {
          checked++;
          if (result.breached) {
            breached++;
          }
        }
        
        // Report progress
        if (progressCallback) {
          const progress = ((credentials.indexOf(cred) + 1) / credentials.length) * 100;
          progressCallback(progress, checked, breached);
        }
        
        // Rate limit
        await sleep(150);
      } catch (error) {
        console.error('Error checking credential:', error);
        errors++;
      }
    }
    
    // Save results
    await chrome.storage.local.set({ breachResults });
    
    return { checked, breached, errors };
  } catch (error) {
    console.error('Error checking all credentials:', error);
    return { checked: 0, breached: 0, errors: 1 };
  }
}

/**
 * Get breach status for a specific credential
 * @param {string} site - Website URL
 * @param {string} username - Username
 * @returns {Promise<{breached: boolean, count: number, checked: boolean, checkedAt: string}>}
 */
export async function getBreachStatus(site, username) {
  try {
    const { breachResults } = await chrome.storage.local.get(['breachResults']);
    const results = breachResults || {};
    
    const key = `${site}_${username}`;
    const result = results[key];
    
    if (result) {
      return result;
    }
    
    return {
      breached: false,
      count: 0,
      checked: false,
      checkedAt: null
    };
  } catch (error) {
    console.error('Error getting breach status:', error);
    return {
      breached: false,
      count: 0,
      checked: false,
      checkedAt: null
    };
  }
}

// Helper functions

function chunkArray(array, size) {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Export for testing
export const _test = {
  sha1,
  parseBreachResponse,
  breachCache
};
