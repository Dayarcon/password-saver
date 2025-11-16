/**
 * drive.js - Google Drive API integration
 * Handles OAuth authentication and credential storage in Drive
 */

const DRIVE_FILE_NAME = 'PassSaveData.csv';
const DRIVE_MIME_TYPE = 'text/csv';
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // 1 second

// Drive error types
class DriveError extends Error {
  constructor(message, type, statusCode = null) {
    super(message);
    this.name = 'DriveError';
    this.type = type; // 'auth', 'network', 'quota', 'conflict', 'permission'
    this.statusCode = statusCode;
  }
}

// Authenticate with Google Drive using OAuth 2.0
export async function authenticate() {
  try {
    console.log('Authenticating with Google Drive...');
    
    const token = await chrome.identity.getAuthToken({ interactive: true });
    console.log('Authentication successful');
    
    // Store token for later use
    await chrome.storage.local.set({ driveToken: token, driveConnected: true });
    
    return token;
  } catch (error) {
    console.error('Authentication failed:', error);
    throw new Error('Failed to authenticate with Google Drive');
  }
}

// Get stored auth token
export async function getAuthToken() {
  const result = await chrome.storage.local.get(['driveToken']);
  
  if (!result.driveToken) {
    return await authenticate();
  }
  
  return result.driveToken;
}

// Helper: Retry function with exponential backoff
async function retryWithBackoff(fn, retries = MAX_RETRIES) {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === retries - 1) throw error;
      
      // Don't retry auth errors or quota errors
      if (error.type === 'auth' || error.type === 'quota' || error.type === 'permission') {
        throw error;
      }
      
      const delay = RETRY_DELAY * Math.pow(2, i);
      console.log(`Retry attempt ${i + 1} after ${delay}ms`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

// Helper: Handle API response errors
async function handleAPIError(response, operation) {
  const statusCode = response.status;
  
  if (statusCode === 401) {
    // Auth token expired, try to refresh
    await chrome.storage.local.remove(['driveToken']);
    throw new DriveError('Authentication expired. Please reconnect.', 'auth', statusCode);
  }
  
  if (statusCode === 403) {
    const error = await response.json().catch(() => ({}));
    if (error.error?.message?.includes('quota')) {
      throw new DriveError('Google Drive storage quota exceeded', 'quota', statusCode);
    }
    throw new DriveError('Permission denied to access Drive', 'permission', statusCode);
  }
  
  if (statusCode === 404) {
    throw new DriveError('Drive file not found', 'notfound', statusCode);
  }
  
  if (statusCode === 409) {
    throw new DriveError('Sync conflict detected', 'conflict', statusCode);
  }
  
  if (statusCode >= 500) {
    throw new DriveError('Google Drive server error. Retrying...', 'network', statusCode);
  }
  
  throw new DriveError(`Drive operation failed: ${operation}`, 'unknown', statusCode);
}

// Revoke authentication token
export async function revokeAuth() {
  try {
    const token = await getAuthToken();
    await chrome.identity.removeCachedAuthToken({ token });
    await chrome.storage.local.set({ driveConnected: false, driveFileId: null });
    console.log('Drive authentication revoked');
  } catch (error) {
    console.error('Failed to revoke auth:', error);
  }
}

// Check if Drive is connected
export async function isConnected() {
  const result = await chrome.storage.local.get(['driveConnected']);
  return result.driveConnected || false;
}

// Find or create PassSaveData.csv file in Drive
export async function ensureFileExists() {
  return retryWithBackoff(async () => {
    try {
      const token = await getAuthToken();
      
      // Search for existing file
      const searchResponse = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=name='${DRIVE_FILE_NAME}' and trashed=false`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
      
      if (!searchResponse.ok) {
        await handleAPIError(searchResponse, 'search files');
      }
    
    const searchData = await searchResponse.json();
    console.log('Drive search result:', searchData);
    
    if (searchData.files && searchData.files.length > 0) {
      const fileId = searchData.files[0].id;
      console.log('Found existing file:', fileId);
      await chrome.storage.local.set({ driveFileId: fileId });
      return fileId;
    }
    
    // Create new file with CSV headers
    const fileMetadata = {
      name: DRIVE_FILE_NAME,
      mimeType: DRIVE_MIME_TYPE
    };
    
    const csvHeaders = 'site,username,encryptedPassword,timestamp\n';
    
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(fileMetadata)], { type: 'application/json' }));
    form.append('file', new Blob([csvHeaders], { type: DRIVE_MIME_TYPE }));
    
    const createResponse = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: form
      }
    );
    
    if (!createResponse.ok) {
      await handleAPIError(createResponse, 'create file');
    }
    
    const createData = await createResponse.json();
    console.log('Created new file:', createData.id);
    
      await chrome.storage.local.set({ driveFileId: createData.id });
      return createData.id;
    } catch (error) {
      console.error('Error ensuring file exists:', error);
      
      if (error instanceof DriveError) {
        throw error;
      }
      
      // Network error
      if (!navigator.onLine) {
        throw new DriveError('No internet connection', 'network');
      }
      
      throw new DriveError('Failed to ensure Drive file exists', 'unknown');
    }
  });
}

// Upload (append) a credential to Drive
export async function uploadCredential(credential) {
  return retryWithBackoff(async () => {
    try {
      const token = await getAuthToken();
      const fileId = await ensureFileExists();
    
    // Get current file content
      const getResponse = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
      
      if (!getResponse.ok) {
        await handleAPIError(getResponse, 'read file');
      }
    
    const currentContent = await getResponse.text();
    console.log('Current file content length:', currentContent.length);
    
    // Append new credential as CSV row
    const newRow = `"${escapeCSV(credential.site)}","${escapeCSV(credential.username)}","${escapeCSV(credential.encryptedPassword)}","${credential.timestamp}"\n`;
    const updatedContent = currentContent + newRow;
    
    // Update file
      const updateResponse = await fetch(
        `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': DRIVE_MIME_TYPE
          },
          body: updatedContent
        }
      );
      
      if (!updateResponse.ok) {
        await handleAPIError(updateResponse, 'update file');
      }
      
      console.log('Credential uploaded to Drive successfully');
      return true;
    } catch (error) {
      console.error('Error uploading credential:', error);
      
      if (error instanceof DriveError) {
        throw error;
      }
      
      if (!navigator.onLine) {
        throw new DriveError('No internet connection', 'network');
      }
      
      throw new DriveError('Failed to upload credential', 'unknown');
    }
  });
}

// Read all credentials from Drive
export async function readCredentials() {
  return retryWithBackoff(async () => {
    try {
      const token = await getAuthToken();
      const fileId = await ensureFileExists();
      
      const response = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );
      
      if (!response.ok) {
        await handleAPIError(response, 'read file');
      }
    
    const content = await response.text();
    console.log('Read credentials from Drive, length:', content.length);
    
    // Parse CSV (simple parser, assumes no commas in values due to encryption)
    const lines = content.trim().split('\n');
    const credentials = [];
    
    // Skip header row
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      // Parse CSV line (handle quoted values)
      const values = parseCSVLine(line);
      
      if (values.length >= 4) {
        credentials.push({
          site: values[0],
          username: values[1],
          encryptedPassword: values[2],
          timestamp: values[3]
        });
      }
    }
    
      console.log('Parsed credentials:', credentials.length);
      return credentials;
    } catch (error) {
      console.error('Error reading credentials:', error);
      
      if (error instanceof DriveError) {
        throw error;
      }
      
      if (!navigator.onLine) {
        throw new DriveError('No internet connection', 'network');
      }
      
      throw new DriveError('Failed to read credentials', 'unknown');
    }
  });
}

// Delete a credential from Drive
export async function deleteCredential(site, username) {
  return retryWithBackoff(async () => {
    try {
      const token = await getAuthToken();
      const fileId = await ensureFileExists();
    
    // Read all credentials
    const credentials = await readCredentials();
    
    // Filter out the credential to delete
    const filtered = credentials.filter(c => !(c.site === site && c.username === username));
    
    // Rebuild CSV
    let csvContent = 'site,username,encryptedPassword,timestamp\n';
    for (const cred of filtered) {
      csvContent += `"${escapeCSV(cred.site)}","${escapeCSV(cred.username)}","${escapeCSV(cred.encryptedPassword)}","${cred.timestamp}"\n`;
    }
    
    // Update file
      const updateResponse = await fetch(
        `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': DRIVE_MIME_TYPE
          },
          body: csvContent
        }
      );
      
      if (!updateResponse.ok) {
        await handleAPIError(updateResponse, 'delete credential');
      }
      
      console.log('Credential deleted from Drive');
      return true;
    } catch (error) {
      console.error('Error deleting credential:', error);
      
      if (error instanceof DriveError) {
        throw error;
      }
      
      if (!navigator.onLine) {
        throw new DriveError('No internet connection', 'network');
      }
      
      throw new DriveError('Failed to delete credential', 'unknown');
    }
  });
}

// Helper: Escape CSV values
function escapeCSV(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/"/g, '""');
}

// Helper: Parse CSV line with quoted values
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
      values.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  
  values.push(current);
  return values;
}

// Export all credentials as CSV for backup
export async function exportToCSV(credentials) {
  let csv = 'site,username,encryptedPassword,timestamp\n';
  
  for (const cred of credentials) {
    csv += `"${escapeCSV(cred.site)}","${escapeCSV(cred.username)}","${escapeCSV(cred.encryptedPassword)}","${cred.timestamp}"\n`;
  }
  
  return csv;
}
