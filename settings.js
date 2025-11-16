import * as crypto from './crypto.js';
import * as drive from './drive.js';
import * as utils from './utils.js';

let masterKey = null;
let currentMasterPassword = null;
let allCredentials = [];

// Initialize settings page
document.addEventListener('DOMContentLoaded', () => {
  setupUnlockScreen();
});

function setupUnlockScreen() {
  const unlockBtn = document.getElementById('unlock-btn');
  const unlockPassword = document.getElementById('unlock-password');
  
  unlockPassword.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      unlockBtn.click();
    }
  });
  
  unlockBtn.addEventListener('click', async () => {
    const password = unlockPassword.value;
    
    if (!password) {
      showMessage('Please enter your master password', 'error');
      return;
    }
    
    try {
      const storedHash = await crypto.getMasterPasswordHash();
      const isValid = await crypto.verifyPassword(password, storedHash);
      
      if (!isValid) {
        showMessage('Incorrect master password', 'error');
        unlockPassword.value = '';
        return;
      }
      
      const salt = await crypto.getMasterPasswordSalt();
      const { key } = await crypto.deriveKey(password, salt);
      
      masterKey = key;
      currentMasterPassword = password;
      
      document.getElementById('unlock-screen').style.display = 'none';
      document.getElementById('main-content').style.display = 'block';
      
      await initializeSettings();
    } catch (error) {
      console.error('Unlock error:', error);
      showMessage('Failed to unlock settings', 'error');
    }
  });
}

async function initializeSettings() {
  setupEventListeners();
  await loadCredentials();
  setupSearch();
  await updateDriveStatus();
}

function setupEventListeners() {
  // Master password change
  document.getElementById('change-master-btn').addEventListener('click', changeMasterPassword);
  
  // Drive sync
  document.getElementById('connect-drive-btn').addEventListener('click', connectDrive);
  document.getElementById('reconnect-drive-btn').addEventListener('click', reconnectDrive);
  document.getElementById('sync-from-drive-btn').addEventListener('click', syncFromDrive);
  document.getElementById('disconnect-drive-btn').addEventListener('click', disconnectDrive);
  
  // Export/Import
  document.getElementById('export-btn').addEventListener('click', exportCredentials);
  document.getElementById('import-btn').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', importCredentials);
  
  // Danger zone
  document.getElementById('clear-all-btn').addEventListener('click', clearAllData);
  document.getElementById('reset-extension-btn').addEventListener('click', resetExtension);
}

// === CHANGE MASTER PASSWORD ===
async function changeMasterPassword() {
  const currentPassword = document.getElementById('current-master').value;
  const newPassword = document.getElementById('new-master').value;
  const confirmPassword = document.getElementById('confirm-master').value;
  
  if (!currentPassword || !newPassword || !confirmPassword) {
    showMessage('Please fill in all fields', 'error');
    return;
  }
  
  if (newPassword.length < 8) {
    showMessage('New password must be at least 8 characters', 'error');
    return;
  }
  
  if (newPassword !== confirmPassword) {
    showMessage('New passwords do not match', 'error');
    return;
  }
  
  try {
    // Verify current password
    const storedHash = await crypto.getMasterPasswordHash();
    const isValid = await crypto.verifyPassword(currentPassword, storedHash);
    
    if (!isValid) {
      showMessage('Current password is incorrect', 'error');
      return;
    }
    
    // Re-encrypt all credentials with new password
    const { credentials } = await chrome.storage.local.get(['credentials']);
    
    if (credentials && credentials.length > 0) {
      showMessage('Re-encrypting credentials...', 'info');
      
      // Derive old and new keys
      const oldSalt = await crypto.getMasterPasswordSalt();
      const { key: oldKey } = await crypto.deriveKey(currentPassword, oldSalt);
      const { key: newKey, salt: newSalt } = await crypto.deriveKey(newPassword);
      
      // Re-encrypt each credential
      const reencryptedCredentials = [];
      for (const cred of credentials) {
        try {
          const decrypted = await crypto.decrypt(cred.encryptedPassword, oldKey);
          const encrypted = await crypto.encrypt(decrypted, newKey);
          reencryptedCredentials.push({
            ...cred,
            encryptedPassword: encrypted.cipherText
          });
        } catch (error) {
          console.error('Error re-encrypting credential:', error);
          throw new Error('Failed to re-encrypt credentials');
        }
      }
      
      // Store new salt and hash
      await crypto.storeMasterPasswordSalt(newSalt);
      const newHash = await crypto.hashPassword(newPassword);
      await crypto.storeMasterPasswordHash(newHash);
      
      // Update credentials
      await chrome.storage.local.set({ credentials: reencryptedCredentials });
      
      // Update global state
      masterKey = newKey;
      currentMasterPassword = newPassword;
      
      // Clear form
      document.getElementById('current-master').value = '';
      document.getElementById('new-master').value = '';
      document.getElementById('confirm-master').value = '';
      
      showMessage('Master password changed successfully!', 'success');
    } else {
      // No credentials to re-encrypt
      const { key: newKey, salt: newSalt } = await crypto.deriveKey(newPassword);
      await crypto.storeMasterPasswordSalt(newSalt);
      const newHash = await crypto.hashPassword(newPassword);
      await crypto.storeMasterPasswordHash(newHash);
      
      masterKey = newKey;
      currentMasterPassword = newPassword;
      
      showMessage('Master password changed successfully!', 'success');
    }
  } catch (error) {
    console.error('Error changing master password:', error);
    showMessage('Failed to change master password: ' + error.message, 'error');
  }
}

// === DRIVE SYNC ===
// Update Drive button visibility based on connection status
async function updateDriveStatus() {
  const connected = await drive.isConnected();
  
  const connectBtn = document.getElementById('connect-drive-btn');
  const reconnectBtn = document.getElementById('reconnect-drive-btn');
  const syncBtn = document.getElementById('sync-from-drive-btn');
  const disconnectBtn = document.getElementById('disconnect-drive-btn');
  
  if (connected) {
    // Already connected - show reconnect, sync, and disconnect
    connectBtn.style.display = 'none';
    reconnectBtn.style.display = 'inline-block';
    syncBtn.style.display = 'inline-block';
    disconnectBtn.style.display = 'inline-block';
  } else {
    // Not connected - show only connect button
    connectBtn.style.display = 'inline-block';
    reconnectBtn.style.display = 'none';
    syncBtn.style.display = 'none';
    disconnectBtn.style.display = 'none';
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

async function reconnectDrive() {
  try {
    showMessage('Reconnecting to Google Drive...', 'info');
    await drive.authenticate();
    await drive.ensureFileExists();
    await updateDriveStatus();
    showMessage('Reconnected to Google Drive!', 'success');
  } catch (error) {
    console.error('Drive connection error:', error);
    showMessage('Failed to reconnect to Drive: ' + error.message, 'error');
  }
}

async function syncFromDrive() {
  if (!confirm('This will replace local credentials with Drive data. Continue?')) {
    return;
  }
  
  try {
    showMessage('Syncing from Drive...', 'info');
    const driveCredentials = await drive.readCredentials();
    await chrome.storage.local.set({ credentials: driveCredentials });
    showMessage(`Synced ${driveCredentials.length} credentials from Drive!`, 'success');
    await loadCredentials();
  } catch (error) {
    console.error('Sync error:', error);
    showMessage('Failed to sync from Drive', 'error');
  }
}

async function disconnectDrive() {
  if (!confirm('Disconnect from Google Drive?')) {
    return;
  }
  
  try {
    await drive.revokeAuth();
    await updateDriveStatus();
    showMessage('Disconnected from Google Drive', 'success');
  } catch (error) {
    console.error('Disconnect error:', error);
    showMessage('Failed to disconnect: ' + error.message, 'error');
  }
}

// === EXPORT/IMPORT ===
async function exportCredentials() {
  try {
    const { credentials } = await chrome.storage.local.get(['credentials']);
    
    if (!credentials || credentials.length === 0) {
      showMessage('No credentials to export', 'error');
      return;
    }
    
    const csv = await drive.exportToCSV(credentials);
    
    // Download CSV
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pass-save-backup-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showMessage('Credentials exported successfully!', 'success');
  } catch (error) {
    console.error('Export error:', error);
    showMessage('Failed to export credentials', 'error');
  }
}

async function importCredentials(event) {
  const file = event.target.files[0];
  if (!file) return;
  
  // Validate file type
  if (!file.name.endsWith('.csv')) {
    showMessage('Please select a CSV file', 'error');
    event.target.value = '';
    return;
  }
  
  // Validate file size (max 10MB)
  const maxSize = 10 * 1024 * 1024; // 10MB
  if (file.size > maxSize) {
    showMessage('File too large (max 10MB)', 'error');
    event.target.value = '';
    return;
  }
  
  try {
    const text = await file.text();
    const lines = text.trim().split('\n');
    
    if (lines.length < 2) {
      showMessage('Invalid CSV file: No data rows found', 'error');
      event.target.value = '';
      return;
    }
    
    // Validate header
    const header = lines[0].toLowerCase();
    const requiredColumns = ['site', 'username', 'encryptedpassword', 'timestamp'];
    const hasValidHeader = requiredColumns.every(col => header.includes(col));
    
    if (!hasValidHeader) {
      showMessage('Invalid CSV format: Missing required columns (site, username, encryptedPassword, timestamp)', 'error');
      event.target.value = '';
      return;
    }
    
    const credentials = [];
    const errors = [];
    
    // Parse credentials with validation
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      try {
        // Parse CSV line properly (handle quoted values)
        const values = parseCSVLine(line);
        
        if (values.length < 4) {
          errors.push(`Line ${i + 1}: Insufficient columns`);
          continue;
        }
        
        const [site, username, encryptedPassword, timestamp] = values;
        
        // Validate fields
        if (!site || !username || !encryptedPassword) {
          errors.push(`Line ${i + 1}: Missing required fields`);
          continue;
        }
        
        // Validate URL
        try {
          new URL(site);
        } catch (e) {
          errors.push(`Line ${i + 1}: Invalid URL format`);
          continue;
        }
        
        // Validate timestamp
        if (timestamp && isNaN(Date.parse(timestamp))) {
          errors.push(`Line ${i + 1}: Invalid timestamp format`);
          continue;
        }
        
        credentials.push({
          site: site,
          username: username,
          encryptedPassword: encryptedPassword,
          timestamp: timestamp || new Date().toISOString()
        });
      } catch (error) {
        errors.push(`Line ${i + 1}: ${error.message}`);
      }
    }
    
    // Show validation results
    if (errors.length > 0) {
      const maxErrorsToShow = 5;
      const errorMsg = errors.slice(0, maxErrorsToShow).join('\n');
      const moreErrors = errors.length > maxErrorsToShow ? `\n...and ${errors.length - maxErrorsToShow} more errors` : '';
      console.warn('CSV import errors:', errors);
      showMessage(`Import completed with ${errors.length} errors. Check console for details.`, 'warning');
    }
    
    if (credentials.length === 0) {
      showMessage('No valid credentials found in file', 'error');
      event.target.value = '';
      return;
    }
    
    // Check for duplicates
    const { credentials: existing } = await chrome.storage.local.get(['credentials']);
    const existingKeys = new Set((existing || []).map(c => `${c.site}_${c.username}`));
    const duplicates = credentials.filter(c => existingKeys.has(`${c.site}_${c.username}`));
    
    let confirmMsg = `Import ${credentials.length} credentials?`;
    if (duplicates.length > 0) {
      confirmMsg += `\n\nWarning: ${duplicates.length} credential(s) already exist and will be duplicated.`;
    }
    if (errors.length > 0) {
      confirmMsg += `\n\n${errors.length} row(s) had errors and were skipped.`;
    }
    
    if (!confirm(confirmMsg)) {
      event.target.value = '';
      return;
    }
    
    const merged = [...(existing || []), ...credentials];
    await chrome.storage.local.set({ credentials: merged });
    
    showMessage(`Successfully imported ${credentials.length} credentials!`, 'success');
    await loadCredentials();
    
    // Reset file input
    event.target.value = '';
  } catch (error) {
    console.error('Import error:', error);
    showMessage('Failed to import credentials: ' + error.message, 'error');
    event.target.value = '';
  }
}

// Helper: Parse CSV line with proper quote handling
function parseCSVLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];
    
    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++; // Skip next quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  values.push(current.trim());
  return values;
}

// === LOAD AND DISPLAY CREDENTIALS ===
async function loadCredentials() {
  try {
    const { credentials } = await chrome.storage.local.get(['credentials']);
    allCredentials = credentials || [];
    displayFilteredCredentials('');
  } catch (error) {
    console.error('Error loading credentials:', error);
    showMessage('Failed to load credentials', 'error');
  }
}

function displayFilteredCredentials(searchQuery) {
  const filtered = utils.filterCredentials(allCredentials, searchQuery);
  const tbody = document.getElementById('credentials-tbody');
  
  if (filtered.length === 0) {
    if (searchQuery) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 30px;">No credentials match your search</td></tr>';
    } else {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 30px;">No credentials saved</td></tr>';
    }
    return;
  }
  
  tbody.innerHTML = '';
  
  for (const cred of filtered) {
      const row = document.createElement('tr');
      
      // Extract domain
      let displaySite = cred.site;
      try {
        const url = new URL(cred.site);
        displaySite = url.hostname;
      } catch (e) {}
      
      // Format date
      const date = new Date(cred.timestamp);
      const dateStr = date.toLocaleDateString();
      
      row.innerHTML = `
        <td>${displaySite}</td>
        <td>${cred.username}</td>
        <td class="password-cell">••••••••</td>
        <td>${dateStr}</td>
        <td class="action-cell">
          <button class="secondary-btn show-password-btn" data-password="${cred.encryptedPassword}">Show</button>
          <button class="primary-btn copy-password-btn" data-password="${cred.encryptedPassword}">Copy</button>
          <button class="danger-btn delete-btn" data-site="${cred.site}" data-username="${cred.username}">Delete</button>
        </td>
      `;
      
      tbody.appendChild(row);
    }
    
    // Setup event listeners
    document.querySelectorAll('.show-password-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const encryptedPassword = e.target.getAttribute('data-password');
        await showPassword(e.target, encryptedPassword);
      });
    });
    
    document.querySelectorAll('.copy-password-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const encryptedPassword = e.target.getAttribute('data-password');
        await copyPassword(encryptedPassword);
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

async function showPassword(button, encryptedPassword) {
  try {
    const password = await crypto.decrypt(encryptedPassword, masterKey);
    const cell = button.closest('tr').querySelector('.password-cell');
    const originalText = cell.textContent;
    cell.textContent = password;
    button.textContent = 'Hide';
    
    setTimeout(() => {
      cell.textContent = originalText;
      button.textContent = 'Show';
    }, 5000);
  } catch (error) {
    console.error('Error showing password:', error);
    showMessage('Failed to decrypt password', 'error');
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

async function deleteCredential(site, username) {
  if (!confirm(`Delete credential for ${username} at ${site}?`)) {
    return;
  }
  
  try {
    const { credentials } = await chrome.storage.local.get(['credentials']);
    const filtered = credentials.filter(c => !(c.site === site && c.username === username));
    await chrome.storage.local.set({ credentials: filtered });
    
    // Delete from Drive if connected
    const driveConnected = await drive.isConnected();
    if (driveConnected) {
      try {
        await drive.deleteCredential(site, username);
      } catch (error) {
        console.error('Drive delete error:', error);
      }
    }
    
    showMessage('Credential deleted', 'success');
    await loadCredentials();
  } catch (error) {
    console.error('Error deleting credential:', error);
    showMessage('Failed to delete credential', 'error');
  }
}

// === DANGER ZONE ===
async function clearAllData() {
  if (!confirm('Clear ALL credentials? This cannot be undone!')) {
    return;
  }
  
  if (!confirm('Are you ABSOLUTELY sure? Type YES to confirm')) {
    return;
  }
  
  try {
    await chrome.storage.local.set({ credentials: [] });
    showMessage('All credentials cleared', 'success');
    await loadCredentials();
  } catch (error) {
    console.error('Error clearing data:', error);
    showMessage('Failed to clear data', 'error');
  }
}

async function resetExtension() {
  if (!confirm('Reset extension to factory settings? This will delete EVERYTHING!')) {
    return;
  }
  
  if (!confirm('Last chance - type YES to completely reset')) {
    return;
  }
  
  try {
    await chrome.storage.local.clear();
    showMessage('Extension reset complete. Please reload the extension.', 'info');
    
    setTimeout(() => {
      window.close();
    }, 3000);
  } catch (error) {
    console.error('Error resetting extension:', error);
    showMessage('Failed to reset extension', 'error');
  }
}

// Display message
function showMessage(text, type) {
  const messageDiv = document.getElementById('message');
  messageDiv.textContent = text;
  messageDiv.className = 'message ' + type;
  messageDiv.style.display = 'block';
  
  setTimeout(() => {
    messageDiv.style.display = 'none';
  }, 4000);
}

// === SEARCH FUNCTIONALITY ===
function setupSearch() {
  const searchInput = document.getElementById('settings-search');
  
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      const query = searchInput.value;
      displayFilteredCredentials(query);
    });
  }
}
