// Log when extension is installed or updated
chrome.runtime.onInstalled.addListener((details) => {
  console.log('Pass-Save extension installed/updated:', details.reason);
  
  // Initialize storage if needed
  chrome.storage.local.get(['credentials'], (result) => {
    if (!result.credentials) {
      chrome.storage.local.set({ credentials: [] }, () => {
        console.log('Initialized credentials storage');
      });
    }
  });
});

// Log when service worker starts
console.log('Pass-Save background service worker started');

// Store pending credential captures for user confirmation
const pendingCaptures = new Map();

// Listen for messages from popup or content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);
  
  // === EXISTING HANDLERS ===
  if (request.action === 'getCredentials') {
    chrome.storage.local.get(['credentials'], (result) => {
      sendResponse({ credentials: result.credentials || [] });
    });
    return true;
  }
  
  if (request.action === 'ping') {
    sendResponse({ status: 'alive' });
    return true;
  }
  
  // === AUTO-CAPTURE HANDLERS ===
  if (request.action === 'credentialsDetected') {
    handleCredentialsDetected(request.credentials, sender.tab);
    sendResponse({ received: true });
    return true;
  }
  
  if (request.action === 'requestAutofill') {
    handleAutofillRequest(request.site, sender.tab.id);
    sendResponse({ received: true });
    return true;
  }
  
  if (request.action === 'saveDetectedCredentials') {
    saveDetectedCredentials(request.notificationId);
    sendResponse({ success: true });
    return true;
  }
  
  return true;
});

// === AUTO-CAPTURE: Credentials Detected ===
async function handleCredentialsDetected(credentials, tab) {
  console.log('Pass-Save: Credentials detected on', credentials.site);
  
  // Check if credentials already exist for this site/username
  const { credentials: existing } = await chrome.storage.local.get(['credentials']);
  const alreadyExists = existing?.some(
    c => c.site === credentials.site && c.username === credentials.username
  );
  
  if (alreadyExists) {
    console.log('Pass-Save: Credentials already saved for', credentials.username);
    return;
  }
  
  // Check if auto-save is enabled (default: prompt user)
  const { autoSave } = await chrome.storage.local.get(['autoSave']);
  
  if (autoSave) {
    // Auto-save without prompting
    await saveCredentialsDirectly(credentials);
    showNotification(
      'Credential Saved',
      `Saved login for ${credentials.username}`,
      'success'
    );
  } else {
    // Show notification asking user to save
    const notificationId = `save-${Date.now()}`;
    pendingCaptures.set(notificationId, credentials);
    
    chrome.notifications.create(notificationId, {
      type: 'basic',
      iconUrl: 'icons/icon48.png',
      title: 'Save Password?',
      message: `Save login for ${credentials.username} at ${new URL(credentials.site).hostname}?`,
      buttons: [
        { title: 'Save' },
        { title: 'Ignore' }
      ],
      requireInteraction: true
    });
  }
}

// Handle notification button clicks
chrome.notifications.onButtonClicked.addListener(async (notificationId, buttonIndex) => {
  if (pendingCaptures.has(notificationId)) {
    const credentials = pendingCaptures.get(notificationId);
    
    if (buttonIndex === 0) {
      // User clicked "Save"
      await saveCredentialsDirectly(credentials);
      showNotification(
        'Credential Saved',
        `Saved login for ${credentials.username}`,
        'success'
      );
    }
    
    // Clear pending capture
    pendingCaptures.delete(notificationId);
    chrome.notifications.clear(notificationId);
  }
});

// Clean up notifications when closed
chrome.notifications.onClosed.addListener((notificationId) => {
  if (pendingCaptures.has(notificationId)) {
    pendingCaptures.delete(notificationId);
  }
});

// === SAVE CREDENTIALS ===
async function saveCredentialsDirectly(credentials) {
  try {
    // Get master password and key (if set)
    const { masterPasswordHash, masterPasswordSalt } = await chrome.storage.local.get([
      'masterPasswordHash',
      'masterPasswordSalt'
    ]);
    
    if (!masterPasswordHash) {
      console.log('Pass-Save: Master password not set, cannot encrypt credentials');
      return;
    }
    
    // Import crypto functions
    const { deriveKey, encrypt } = await import('./crypto.js');
    const { uploadCredential, isConnected } = await import('./drive.js');
    
    // For now, we need the master password to encrypt
    // This is a limitation - auto-save only works if the extension is unlocked
    // In a production app, you might keep the key in memory during the session
    console.log('Pass-Save: Note - Auto-save requires manual encryption setup');
    
    // For auto-capture to work fully, we'd need to store the key in session
    // For now, just save plaintext locally and let user manually save from popup
    const credential = {
      site: credentials.site,
      username: credentials.username,
      password: credentials.password, // Temporarily plaintext
      timestamp: new Date().toISOString(),
      needsEncryption: true // Flag for later encryption
    };
    
    const { credentials: existing } = await chrome.storage.local.get(['credentials']);
    const updated = [...(existing || []), credential];
    await chrome.storage.local.set({ credentials: updated });
    
    console.log('Pass-Save: Credential saved (pending encryption)');
  } catch (error) {
    console.error('Pass-Save: Error saving credentials:', error);
  }
}

// === AUTOFILL REQUEST ===
async function handleAutofillRequest(site, tabId) {
  try {
    const { credentials } = await chrome.storage.local.get(['credentials']);
    
    if (!credentials || credentials.length === 0) {
      return;
    }
    
    // Find matching credentials for this site
    const matches = credentials.filter(c => {
      try {
        const credUrl = new URL(c.site);
        const requestUrl = new URL(site);
        return credUrl.hostname === requestUrl.hostname;
      } catch (e) {
        return c.site === site;
      }
    });
    
    if (matches.length === 0) {
      console.log('Pass-Save: No credentials found for', site);
      return;
    }
    
    // If multiple matches, use the first one (in production, show selection)
    const credential = matches[0];
    
    console.log('Pass-Save: Found credential for autofill:', credential.username);
    
    // Note: For security, autofill should require user interaction
    // For now, we just log that credentials are available
    // In production, show a badge or icon that user can click
  } catch (error) {
    console.error('Pass-Save: Error handling autofill request:', error);
  }
}

// === UTILITY FUNCTIONS ===
function showNotification(title, message, type = 'basic') {
  const iconUrl = type === 'success' ? 'icons/icon48.png' : 'icons/icon48.png';
  
  chrome.notifications.create({
    type: 'basic',
    iconUrl: iconUrl,
    title: title,
    message: message,
    priority: 1
  });
}
