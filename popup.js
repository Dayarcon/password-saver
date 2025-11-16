import * as crypto from './crypto.js';
import * as drive from './drive.js';
import * as utils from './utils.js';
import * as session from './session-manager.js';
import { checkPasswordBreach } from './breach-checker.js';

// Global state
let masterKey = null;
let currentMasterPassword = null;
let allCredentials = []; // Store all credentials for filtering
let activityResetInterval = null;

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  await initializeApp();
});

async function initializeApp() {
  // Check if master password is set
  const masterPasswordHash = await crypto.getMasterPasswordHash();
  
  if (!masterPasswordHash) {
    // Show master password setup
    showSection('master-password-setup');
    setupMasterPasswordHandlers();
  } else {
    // Show unlock screen
    showSection('master-password-unlock');
    setupUnlockHandlers();
  }
  
  // Check Drive connection status
  await updateDriveStatus();
}

function showSection(sectionId) {
  document.getElementById('master-password-setup').style.display = 'none';
  document.getElementById('master-password-unlock').style.display = 'none';
  document.getElementById('main-interface').style.display = 'none';
  document.getElementById(sectionId).style.display = 'block';
}

// === MASTER PASSWORD SETUP ===
function setupMasterPasswordHandlers() {
  document.getElementById('setup-master-btn').addEventListener('click', async () => {
    const password = document.getElementById('new-master-password').value;
    const confirm = document.getElementById('confirm-master-password').value;
    
    if (!password || password.length < 8) {
      showMessage('Master password must be at least 8 characters', 'error');
      return;
    }
    
    if (password !== confirm) {
      showMessage('Passwords do not match', 'error');
      return;
    }
    
    try {
      // Derive key and store salt
      const { key, salt } = await crypto.deriveKey(password);
      await crypto.storeMasterPasswordSalt(salt);
      
      // Hash and store password for verification
      const hash = await crypto.hashPassword(password);
      await crypto.storeMasterPasswordHash(hash);
      
      masterKey = key;
      currentMasterPassword = password;
      
      // Initialize session
      session.initSession();
      
      showMessage('Master password set successfully!', 'success');
      setTimeout(() => {
        showSection('main-interface');
        setupMainInterface();
      }, 1000);
    } catch (error) {
      console.error('Error setting master password:', error);
      showMessage('Failed to set master password', 'error');
    }
  });
}

// === UNLOCK HANDLERS ===
function setupUnlockHandlers() {
  const unlockInput = document.getElementById('unlock-master-password');
  
  // Allow Enter key to unlock
  unlockInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('unlock-btn').click();
    }
  });
  
  document.getElementById('unlock-btn').addEventListener('click', async () => {
    const password = unlockInput.value;
    
    if (!password) {
      showMessage('Please enter your master password', 'error');
      return;
    }
    
    try {
      // Verify password
      const storedHash = await crypto.getMasterPasswordHash();
      const isValid = await crypto.verifyPassword(password, storedHash);
      
      if (!isValid) {
        showMessage('Incorrect master password', 'error');
        unlockInput.value = '';
        return;
      }
      
      // Derive key from password
      const salt = await crypto.getMasterPasswordSalt();
      const { key } = await crypto.deriveKey(password, salt);
      
      masterKey = key;
      currentMasterPassword = password;
      
      // Initialize session
      session.initSession();
      
      showSection('main-interface');
      await setupMainInterface();
    } catch (error) {
      console.error('Error unlocking:', error);
      showMessage('Failed to unlock', 'error');
    }
  });
}

// === MAIN INTERFACE ===
async function setupMainInterface() {
  // Setup activity tracking for session timeout
  setupActivityTracking();
  
  // Auto-fill current tab URL
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.url && !tabs[0].url.startsWith('chrome://')) {
      document.getElementById('site').value = tabs[0].url;
    }
  });
  
  // Setup Drive buttons
  document.getElementById('drive-connect-btn').addEventListener('click', connectDrive);
  document.getElementById('drive-disconnect-btn').addEventListener('click', disconnectDrive);
  
  // Setup settings button
  document.getElementById('settings-btn').addEventListener('click', () => {
    chrome.tabs.create({ url: 'settings.html' });
  });
  
  // Setup credential form
  document.getElementById('credential-form').addEventListener('submit', handleSaveCredential);
  
  // Setup password strength meter
  setupPasswordStrengthMeter();
  
  // Setup password generator
  setupPasswordGenerator();
  
  // Setup search functionality
  setupSearch();
  
  // Load and display credentials
  await loadCredentials();
  
  // Setup lock button
  setupLockButton();
}

// === SESSION MANAGEMENT ===
function setupActivityTracking() {
  // Reset activity timer on user interactions
  const events = ['click', 'keypress', 'mousemove', 'scroll'];
  
  events.forEach(eventType => {
    document.addEventListener(eventType, () => {
      session.resetActivityTimer();
    });
  });
  
  // Periodically check for session expiration
  if (activityResetInterval) {
    clearInterval(activityResetInterval);
  }
  
  activityResetInterval = setInterval(async () => {
    if (!session.isSessionActive()) {
      await handleSessionLock();
    }
  }, 1000); // Check every second
}

function setupLockButton() {
  const lockBtn = document.createElement('button');
  lockBtn.id = 'lock-btn';
  lockBtn.className = 'icon-btn';
  lockBtn.innerHTML = '🔒 Lock';
  lockBtn.title = 'Lock extension';
  lockBtn.addEventListener('click', async () => {
    await session.endSession();
    await handleSessionLock();
  });
  
  const settingsBtn = document.getElementById('settings-btn');
  settingsBtn.parentElement.insertBefore(lockBtn, settingsBtn);
}

async function handleSessionLock() {
  // Clear sensitive data
  masterKey = null;
  currentMasterPassword = null;
  allCredentials = [];
  
  if (activityResetInterval) {
    clearInterval(activityResetInterval);
    activityResetInterval = null;
  }
  
  // Return to unlock screen
  showSection('master-password-unlock');
  showMessage('Session locked due to inactivity', 'info');
  setupUnlockHandlers();
}

// Listen for session lock from background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'sessionLocked') {
    handleSessionLock();
  }
});

// === DRIVE INTEGRATION ===
async function updateDriveStatus() {
  const connected = await drive.isConnected();
  
  if (connected) {
    document.getElementById('drive-connect-btn').style.display = 'none';
    document.getElementById('drive-disconnect-btn').style.display = 'inline-block';
  } else {
    document.getElementById('drive-connect-btn').style.display = 'inline-block';
    document.getElementById('drive-disconnect-btn').style.display = 'none';
  }
}

async function connectDrive() {
  try {
    showMessage('Connecting to Google Drive...', 'info');
    await drive.authenticate();
    await drive.ensureFileExists();
    await updateDriveStatus();
    showMessage('Connected to Google Drive!', 'success');
  } catch (error) {
    console.error('Drive connection error:', error);
    showMessage('Failed to connect to Drive: ' + error.message, 'error');
  }
}

async function disconnectDrive() {
  try {
    await drive.revokeAuth();
    await updateDriveStatus();
    showMessage('Disconnected from Google Drive', 'success');
  } catch (error) {
    console.error('Drive disconnect error:', error);
    showMessage('Failed to disconnect', 'error');
  }
}

// === SAVE CREDENTIAL ===
async function handleSaveCredential(e) {
  e.preventDefault();
  
  const site = document.getElementById('site').value;
  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;
  
  if (!masterKey) {
    showMessage('Master key not available', 'error');
    return;
  }
  
  try {
    // Check for duplicate passwords
    const duplicateWarning = await checkDuplicatePassword(password, site);
    if (duplicateWarning) {
      const confirmSave = confirm(duplicateWarning + '\n\nDo you still want to save this password?');
      if (!confirmSave) {
        return;
      }
    }
    
    // Check for password breaches
    showMessage('Checking password security...', 'info');
    const breachResult = await checkPasswordBreach(password);
    
    if (breachResult.breached) {
      const breachMsg = `⚠️ WARNING: This password has been found in ${breachResult.count.toLocaleString()} data breaches!\n\nWe strongly recommend using a different password.`;
      const confirmBreach = confirm(breachMsg + '\n\nDo you still want to save this password?');
      if (!confirmBreach) {
        return;
      }
    }
    
    // Encrypt password
    const encrypted = await crypto.encrypt(password, masterKey);
    
    const credential = {
      site: site,
      username: username,
      encryptedPassword: encrypted.cipherText,
      timestamp: new Date().toISOString(),
      breachChecked: breachResult.checked,
      breachCount: breachResult.breached ? breachResult.count : 0
    };
    
    // Save to local storage
    const result = await chrome.storage.local.get(['credentials']);
    const credentials = result.credentials || [];
    credentials.push(credential);
    await chrome.storage.local.set({ credentials: credentials });
    
    // Upload to Drive if connected
    const driveConnected = await drive.isConnected();
    if (driveConnected) {
      try {
        await drive.uploadCredential(credential);
        showMessage('Credential saved and synced to Drive!', 'success');
      } catch (driveError) {
        console.error('Drive upload error:', driveError);
        showMessage('Saved locally, but Drive sync failed', 'error');
      }
    } else {
      showMessage('Credential saved locally!', 'success');
    }
    
    // Clear form
    document.getElementById('password').value = '';
    document.getElementById('username').value = '';
    
    // Reload credentials list
    await loadCredentials();
  } catch (error) {
    console.error('Error saving credential:', error);
    showMessage('Failed to save credential: ' + error.message, 'error');
  }
}

// === DUPLICATE PASSWORD DETECTION ===
async function checkDuplicatePassword(password, currentSite) {
  try {
    const result = await chrome.storage.local.get(['credentials']);
    const credentials = result.credentials || [];
    
    const duplicateSites = [];
    
    for (const cred of credentials) {
      // Skip the current site
      if (cred.site === currentSite) {
        continue;
      }
      
      try {
        const decryptedPassword = await crypto.decrypt(cred.encryptedPassword, masterKey);
        if (decryptedPassword === password) {
          duplicateSites.push(new URL(cred.site).hostname);
        }
      } catch (error) {
        // Skip credentials that can't be decrypted
        console.error('Error checking duplicate:', error);
      }
    }
    
    if (duplicateSites.length > 0) {
      const sites = duplicateSites.slice(0, 3).join(', ');
      const more = duplicateSites.length > 3 ? ` and ${duplicateSites.length - 3} more` : '';
      return `⚠️ Password reuse detected!\n\nThis password is already used on: ${sites}${more}.\n\nReusing passwords across sites is a security risk.`;
    }
    
    return null;
  } catch (error) {
    console.error('Error checking for duplicate passwords:', error);
    return null;
  }
}

// === LOAD AND DISPLAY CREDENTIALS ===
async function loadCredentials() {
  try {
    const result = await chrome.storage.local.get(['credentials']);
    allCredentials = result.credentials || [];
    
    // Display all credentials (no filter)
    displayFilteredCredentials('');
  } catch (error) {
    console.error('Error loading credentials:', error);
    showMessage('Failed to load credentials', 'error');
  }
}


async function copyPassword(encryptedPassword) {
  try {
    const password = await crypto.decrypt(encryptedPassword, masterKey);
    await navigator.clipboard.writeText(password);
    showMessage('Password copied to clipboard!', 'success');
  } catch (error) {
    console.error('Error copying password:', error);
    showMessage('Failed to decrypt password', 'error');
  }
}

async function showPassword(button, encryptedPassword) {
  try {
    const password = await crypto.decrypt(encryptedPassword, masterKey);
    
    // Create temporary tooltip
    const tooltip = document.createElement('div');
    tooltip.className = 'password-tooltip';
    tooltip.textContent = password;
    button.parentElement.appendChild(tooltip);
    
    // Remove after 3 seconds
    setTimeout(() => {
      tooltip.remove();
    }, 3000);
  } catch (error) {
    console.error('Error showing password:', error);
    showMessage('Failed to decrypt password', 'error');
  }
}

async function deleteCredential(site, username) {
  if (!confirm(`Delete credential for ${username} at ${site}?`)) {
    return;
  }
  
  try {
    // Delete from local storage
    const result = await chrome.storage.local.get(['credentials']);
    const credentials = result.credentials || [];
    const filtered = credentials.filter(c => !(c.site === site && c.username === username));
    await chrome.storage.local.set({ credentials: filtered });
    
    // Delete from Drive if connected
    const driveConnected = await drive.isConnected();
    if (driveConnected) {
      try {
        await drive.deleteCredential(site, username);
      } catch (driveError) {
        console.error('Drive delete error:', driveError);
      }
    }
    
    showMessage('Credential deleted', 'success');
    await loadCredentials();
  } catch (error) {
    console.error('Error deleting credential:', error);
    showMessage('Failed to delete credential', 'error');
  }
}

// Display message to user
function showMessage(text, type) {
  const messageDiv = document.getElementById('message');
  messageDiv.textContent = text;
  messageDiv.className = 'message ' + type;
  messageDiv.style.display = 'block';
  
  setTimeout(() => {
    messageDiv.style.display = 'none';
  }, 3000);
}

// === PASSWORD STRENGTH METER ===
function setupPasswordStrengthMeter() {
  const passwordInput = document.getElementById('password');
  const strengthDiv = document.getElementById('password-strength');
  const strengthBarFill = document.getElementById('strength-bar-fill');
  const strengthLabel = document.getElementById('strength-label');
  const strengthEntropy = document.getElementById('strength-entropy');
  const strengthFeedback = document.getElementById('strength-feedback');
  
  passwordInput.addEventListener('input', () => {
    const password = passwordInput.value;
    
    if (!password) {
      strengthDiv.style.display = 'none';
      return;
    }
    
    strengthDiv.style.display = 'block';
    
    const strength = utils.checkPasswordStrength(password);
    const entropy = utils.calculateEntropy(password);
    
    // Update bar
    strengthBarFill.style.width = strength.percentage + '%';
    strengthBarFill.style.backgroundColor = strength.color;
    
    // Update label
    strengthLabel.textContent = strength.label;
    strengthLabel.style.color = strength.color;
    
    // Update entropy
    strengthEntropy.textContent = `${entropy} bits`;
    
    // Update feedback
    strengthFeedback.innerHTML = '';
    strength.feedback.forEach(item => {
      const li = document.createElement('li');
      li.textContent = item;
      strengthFeedback.appendChild(li);
    });
  });
}

// === PASSWORD GENERATOR ===
function setupPasswordGenerator() {
  const generateBtn = document.getElementById('generate-password-btn');
  const modal = document.getElementById('password-generator-modal');
  const closeBtn = document.getElementById('close-generator-modal');
  const usePasswordBtn = document.getElementById('use-password-btn');
  const regenerateBtn = document.getElementById('regenerate-btn');
  const copyGeneratedBtn = document.getElementById('copy-generated-btn');
  const generatedDisplay = document.getElementById('generated-password-display');
  
  // Tab switching
  const tabs = document.querySelectorAll('.tab-btn');
  const passwordOptions = document.querySelector('.generator-options');
  const passphraseOptions = document.getElementById('passphrase-options');
  
  let currentMode = 'password';
  
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentMode = tab.getAttribute('data-tab');
      
      if (currentMode === 'password') {
        passwordOptions.style.display = 'block';
        passphraseOptions.style.display = 'none';
      } else {
        passwordOptions.style.display = 'none';
        passphraseOptions.style.display = 'block';
      }
      
      generateNewPassword();
    });
  });
  
  // Length slider
  const lengthSlider = document.getElementById('gen-length');
  const lengthValue = document.getElementById('gen-length-value');
  
  lengthSlider.addEventListener('input', () => {
    lengthValue.textContent = lengthSlider.value;
  });
  
  // Word count slider
  const wordCountSlider = document.getElementById('gen-word-count');
  const wordCountValue = document.getElementById('gen-word-count-value');
  
  wordCountSlider.addEventListener('input', () => {
    wordCountValue.textContent = wordCountSlider.value;
  });
  
  // Open modal
  generateBtn.addEventListener('click', () => {
    modal.style.display = 'flex';
    generateNewPassword();
  });
  
  // Close modal
  closeBtn.addEventListener('click', () => {
    modal.style.display = 'none';
  });
  
  // Close on outside click
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.style.display = 'none';
    }
  });
  
  // Generate new password
  function generateNewPassword() {
    try {
      let generated;
      
      if (currentMode === 'password') {
        const options = {
          length: parseInt(lengthSlider.value),
          uppercase: document.getElementById('gen-uppercase').checked,
          lowercase: document.getElementById('gen-lowercase').checked,
          numbers: document.getElementById('gen-numbers').checked,
          symbols: document.getElementById('gen-symbols').checked,
          excludeSimilar: document.getElementById('gen-exclude-similar').checked
        };
        generated = utils.generatePassword(options);
      } else {
        const options = {
          wordCount: parseInt(wordCountSlider.value),
          capitalize: document.getElementById('gen-capitalize').checked,
          includeNumber: document.getElementById('gen-include-number').checked,
          separator: '-'
        };
        generated = utils.generatePassphrase(options);
      }
      
      generatedDisplay.value = generated;
    } catch (error) {
      console.error('Error generating password:', error);
      generatedDisplay.value = 'Error: ' + error.message;
    }
  }
  
  // Regenerate button
  regenerateBtn.addEventListener('click', generateNewPassword);
  
  // Auto-regenerate on option change
  document.querySelectorAll('#password-generator-modal input[type="checkbox"]').forEach(checkbox => {
    checkbox.addEventListener('change', generateNewPassword);
  });
  
  lengthSlider.addEventListener('change', generateNewPassword);
  wordCountSlider.addEventListener('change', generateNewPassword);
  
  // Copy generated password
  copyGeneratedBtn.addEventListener('click', async () => {
    const password = generatedDisplay.value;
    await navigator.clipboard.writeText(password);
    copyGeneratedBtn.textContent = '✓ Copied!';
    setTimeout(() => {
      copyGeneratedBtn.textContent = '📋 Copy';
    }, 2000);
  });
  
  // Use password button
  usePasswordBtn.addEventListener('click', () => {
    const password = generatedDisplay.value;
    document.getElementById('password').value = password;
    
    // Trigger strength meter update
    const event = new Event('input', { bubbles: true });
    document.getElementById('password').dispatchEvent(event);
    
    modal.style.display = 'none';
    showMessage('Password inserted!', 'success');
  });
}

// === SEARCH/FILTER CREDENTIALS ===
function setupSearch() {
  const searchInput = document.getElementById('credentials-search');
  
  searchInput.addEventListener('input', () => {
    const query = searchInput.value;
    displayFilteredCredentials(query);
  });
}

async function displayFilteredCredentials(searchQuery) {
  const filtered = utils.filterCredentials(allCredentials, searchQuery);
  
  const listDiv = document.getElementById('credentials-list');
  const countSpan = document.getElementById('credential-count');
  
  countSpan.textContent = `(${filtered.length})`;
  
  if (filtered.length === 0) {
    if (searchQuery) {
      listDiv.innerHTML = '<p class="empty-message">No credentials match your search</p>';
    } else {
      listDiv.innerHTML = '<p class="empty-message">No saved credentials yet</p>';
    }
    return;
  }
  
  listDiv.innerHTML = '';
  
  for (const cred of filtered) {
    const credCard = document.createElement('div');
    credCard.className = 'credential-card';
    
    // Extract domain from URL
    let displaySite = cred.site;
    try {
      const url = new URL(cred.site);
      displaySite = url.hostname;
    } catch (e) {
      // Keep original if not valid URL
    }
    
    credCard.innerHTML = `
      <div class="credential-header">
        <div class="credential-site">${displaySite}</div>
        <button class="delete-btn" data-site="${cred.site}" data-username="${cred.username}">🗑️</button>
      </div>
      <div class="credential-username">${cred.username}</div>
      <div class="credential-actions">
        <button class="action-btn copy-btn" data-password="${cred.encryptedPassword}">📋 Copy Password</button>
        <button class="action-btn show-btn" data-password="${cred.encryptedPassword}">👁️ Show</button>
      </div>
    `;
    
    listDiv.appendChild(credCard);
  }
  
  // Re-attach event listeners
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const encryptedPassword = e.target.getAttribute('data-password');
      await copyPassword(encryptedPassword);
    });
  });
  
  document.querySelectorAll('.show-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const encryptedPassword = e.target.getAttribute('data-password');
      await showPassword(e.target, encryptedPassword);
    });
  });
  
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const site = e.target.getAttribute('data-site');
      const username = e.target.getAttribute('data-username');
      await deleteCredential(site, username);
    });
  });
}
