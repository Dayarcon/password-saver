# Pass-Save Setup Guide 🚀

Complete step-by-step instructions to get Pass-Save running with Google Drive sync.

## Table of Contents
1. [Google Cloud Setup](#google-cloud-setup)
2. [Extension Installation](#extension-installation)
3. [First-Time Configuration](#first-time-configuration)
4. [Verification](#verification)
5. [Common Issues](#common-issues)

---

## Google Cloud Setup

### Step 1: Create Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Click **"Select a project"** dropdown at the top
3. Click **"NEW PROJECT"**
4. Enter project name: `Pass-Save Extension`
5. Click **"CREATE"**

### Step 2: Enable Google Drive API

1. In your new project, go to **"APIs & Services"** → **"Library"**
2. Search for `Google Drive API`
3. Click on **"Google Drive API"**
4. Click **"ENABLE"**
5. Wait for activation (usually instant)

### Step 3: Configure OAuth Consent Screen

1. Go to **"APIs & Services"** → **"OAuth consent screen"**
2. Select **"External"** user type
3. Click **"CREATE"**
4. Fill in required fields:
   - **App name**: `Pass-Save`
   - **User support email**: Your email
   - **Developer contact**: Your email
5. Click **"SAVE AND CONTINUE"**
6. On **"Scopes"** page:
   - Click **"ADD OR REMOVE SCOPES"**
   - Search for: `https://www.googleapis.com/auth/drive.file`
   - Select the checkbox
   - Click **"UPDATE"**
   - Click **"SAVE AND CONTINUE"**
7. On **"Test users"** page:
   - Click **"ADD USERS"**
   - Add your Google email
   - Click **"SAVE AND CONTINUE"**
8. Review and click **"BACK TO DASHBOARD"**

### Step 4: Create OAuth Client ID

1. Go to **"APIs & Services"** → **"Credentials"**
2. Click **"+ CREATE CREDENTIALS"** → **"OAuth client ID"**
3. Application type: **"Chrome app"**
4. Name: `Pass-Save Chrome Extension`
5. Application ID:
   - **For development**: Enter a temporary ID like `chrome-extension://abcdefghijklmnopqrstuvwxyz123456`
   - **Note**: We'll update this with the real extension ID later
6. Click **"CREATE"**
7. **Copy the Client ID** - you'll need this!

### Step 5: Update Extension ID

After loading the extension in Chrome:

1. Go to `chrome://extensions/`
2. Find **Pass-Save** extension
3. Copy the **Extension ID** (long alphanumeric string)
4. Go back to Google Cloud Console → **Credentials**
5. Click on your OAuth client name
6. Update Application ID with: `chrome-extension://YOUR_ACTUAL_EXTENSION_ID`
7. Click **"SAVE"**

---

## Extension Installation

### Step 1: Download/Clone Repository

```bash
# Option 1: Clone with git
git clone <repository-url>
cd pass-saver

# Option 2: Download ZIP and extract
```

### Step 2: Configure OAuth Client ID

1. Open `manifest.json` in a text editor
2. Find the line:
   ```json
   "client_id": "YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com"
   ```
3. Replace `YOUR_GOOGLE_OAUTH_CLIENT_ID` with your actual Client ID from Step 4 above
4. Save the file

Example:
```json
"oauth2": {
  "client_id": "123456789-abc123.apps.googleusercontent.com",
  "scopes": [
    "https://www.googleapis.com/auth/drive.file"
  ]
}
```

### Step 3: Load Extension in Chrome

1. Open Chrome browser
2. Navigate to `chrome://extensions/`
3. Enable **"Developer mode"** (toggle in top-right corner)
4. Click **"Load unpacked"**
5. Navigate to and select the `pass-saver` folder
6. Extension should now appear in the list

### Step 4: Update OAuth with Extension ID

1. Copy the Extension ID from the extension card
2. Go back to Google Cloud Console → **Credentials**
3. Click on your OAuth client
4. Update the **Application ID** field:
   ```
   chrome-extension://YOUR_COPIED_EXTENSION_ID
   ```
5. Click **"SAVE"**

---

## First-Time Configuration

### Step 1: Set Master Password

1. Click the **Pass-Save** icon in Chrome toolbar
2. You'll see "Set Master Password" screen
3. Enter a strong password (minimum 8 characters)
4. Confirm password
5. Click **"Set Master Password"**

**Important**: Remember this password! There is no recovery option.

### Step 2: Connect Google Drive (Optional)

1. Click **"🔗 Connect Google Drive"** button
2. Sign in with your Google account
3. Review permissions request
4. Click **"Allow"**
5. Wait for connection confirmation
6. Button should change to **"✓ Drive Connected"**

### Step 3: Save Your First Credential

1. Navigate to any website (e.g., `https://example.com`)
2. Open Pass-Save popup (URL auto-fills)
3. Enter test credentials:
   - Username: `test@example.com`
   - Password: `TestPassword123`
4. Click **"💾 Save Credential"**
5. Success message should appear
6. Credential appears in the list below

---

## Verification

### Check Local Storage

1. Open Chrome DevTools (F12)
2. Go to **Application** tab
3. Navigate to **Storage** → **Extension** → **Local Storage**
4. Select `chrome-extension://YOUR_EXTENSION_ID`
5. Look for keys:
   - `credentials` - Array of encrypted credentials
   - `masterPasswordHash` - SHA-256 hash
   - `masterPasswordSalt` - Base64 salt
   - `driveToken` - OAuth token (if Drive connected)

### Check Google Drive

1. Go to [Google Drive](https://drive.google.com/)
2. Look for file: **PassSaveData.csv**
3. Open the file
4. Should see:
   ```csv
   site,username,encryptedPassword,timestamp
   "https://example.com","test@example.com","[encrypted data]","2025-..."
   ```

### Test Decryption

1. Open Pass-Save popup
2. Find your saved credential
3. Click **"📋 Copy Password"**
4. Paste somewhere - should show original password
5. Click **"👁️ Show"** - password appears for 3 seconds

### Test Auto-Capture

1. Visit any login page (GitHub, Twitter, etc.)
2. Enter credentials
3. Click login or press Enter
4. Chrome notification should appear: **"Save Password?"**
5. Click **"Save"**
6. Open Pass-Save - credential should be saved

---

## Common Issues

### Issue: "Failed to authenticate with Google Drive"

**Cause**: OAuth not configured correctly

**Solution**:
1. Verify Client ID in `manifest.json` matches Google Cloud Console
2. Check Extension ID in Google Cloud Console matches actual extension ID
3. Ensure Drive API is enabled
4. Try removing and re-adding the extension
5. Clear browser cache: `chrome://settings/clearBrowserData`

### Issue: "Failed to decrypt password"

**Cause**: Wrong master password or corrupted encryption

**Solution**:
1. Verify you're using the correct master password
2. If you recently changed master password, ensure all credentials were re-encrypted
3. Check browser console (F12) for specific error messages
4. As last resort: Settings → Reset Extension (⚠️ loses all data)

### Issue: "Auto-capture not working"

**Cause**: Site uses non-standard login form

**Solution**:
1. Check browser console for Pass-Save logs
2. Verify notifications permission is granted
3. Try manually saving from popup instead
4. Some sites block content scripts - use manual save

### Issue: "Extension ID mismatch"

**Cause**: Extension ID changed after OAuth setup

**Solution**:
1. Go to `chrome://extensions/`
2. Copy current Extension ID
3. Update in Google Cloud Console → Credentials
4. Reload extension
5. Reconnect to Google Drive

### Issue: "Sync not working"

**Cause**: Drive token expired or revoked

**Solution**:
1. Go to Settings (⚙️)
2. Click **"Disconnect Drive"**
3. Click **"Reconnect Drive"**
4. Re-authenticate
5. Try syncing again

---

## Advanced Configuration

### Disable Auto-Capture

Auto-capture is enabled by default. To disable:

1. Open browser console (F12)
2. Run:
   ```javascript
   chrome.storage.local.set({ autoSave: false })
   ```
3. Reload extension

### Export All Data

1. Open Settings (⚙️ icon in popup)
2. Enter master password
3. Click **"Export to CSV"**
4. File downloads: `pass-save-backup-YYYY-MM-DD.csv`
5. Store securely!

### Import from Backup

1. Open Settings
2. Click **"Import from CSV"**
3. Select your backup CSV file
4. Confirm import
5. Credentials are merged with existing data

### Change Master Password

1. Open Settings
2. Go to **"🔑 Change Master Password"** section
3. Enter current password
4. Enter new password (min 8 chars)
5. Confirm new password
6. Click **"Change Password"**
7. Wait for re-encryption (may take time for many credentials)

---

## Security Tips

### Best Practices

✅ **DO**:
- Use a unique, strong master password (12+ characters)
- Enable Google Drive sync for backup
- Export backups monthly
- Keep Chrome updated
- Use 2FA on your Google account
- Lock your computer when away

❌ **DON'T**:
- Share your master password
- Use the same master password as other services
- Store master password in plain text
- Install extensions from unknown sources
- Use on public/shared computers
- Save sensitive credentials without Drive backup

### Password Guidelines

**Strong Master Password Example**:
```
Correct-Horse-Battery-Staple-2025!
```

**Weak Master Password** (avoid):
```
password123
```

### Emergency Recovery Plan

If you forget your master password:

1. **There is no recovery** - all data is permanently lost
2. You must reset the extension (loses all credentials)
3. This is by design for security

**Prevention**:
- Write master password in a physical notebook (stored securely)
- Use a password manager for the master password (ironic but safe)
- Enable Drive sync so data persists across devices
- Export backups regularly

---

## Getting Help

### Resources

- **GitHub Issues**: [Report bugs]
- **Documentation**: [README.md](README.md)
- **Browser Console**: Press F12 → Console tab for logs

### Debug Mode

Enable verbose logging:

1. Open background.js
2. Uncomment debug statements
3. Reload extension
4. Check console: `chrome://extensions/` → Inspect service worker

### Contact

For security issues, please report privately to: [your-email]

---

## Next Steps

After setup, explore these features:

1. **Settings Page** - Click ⚙️ in popup
2. **Export Backup** - Download encrypted credentials
3. **Auto-Capture** - Test on login pages
4. **Master Password Change** - Practice the workflow
5. **Drive Sync** - Verify file in Drive

---

**Setup Complete! 🎉**

Your Pass-Save extension is now fully configured and ready to securely manage your passwords.
