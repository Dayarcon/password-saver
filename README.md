# Pass-Save Chrome Extension 🔐

**A fully-featured, encrypted password manager Chrome extension with Google Drive sync, auto-capture, and advanced security.**

## ✨ Features

### Phase 1-5 Complete ✅

#### 🔒 Security & Encryption
- **AES-GCM 256-bit encryption** for all passwords
- **Master password** with PBKDF2 key derivation (100,000 iterations)
- **Master password verification** using SHA-256 hashing
- **Encrypted local storage** - no plaintext passwords ever stored
- **Re-encryption** support when changing master password

#### ☁️ Google Drive Integration
- **OAuth 2.0** authentication with Google
- **Automatic sync** to Google Drive (PassSaveData.csv)
- **CSV format** for easy backup and portability
- **Bi-directional sync** - read/write/delete from Drive
- **Offline mode** - works without Drive connection

#### 🎯 Auto-Capture & Autofill
- **Automatic login detection** on form submissions
- **Smart username/password extraction** from various form types
- **User confirmation** via Chrome notifications
- **SPA support** - detects dynamically added forms
- **Duplicate prevention** - won't save the same credential twice

#### 🎨 User Interface
- **Master password setup** on first launch
- **Unlock screen** to access saved credentials
- **Beautiful gradient theme** (purple/blue)
- **Credential cards** with copy/show/delete actions
- **Settings page** for advanced management
- **Real-time feedback** with success/error messages

#### ⚙️ Settings & Management
- **View all credentials** in table format
- **Change master password** with automatic re-encryption
- **Export to CSV** for backup
- **Import from CSV** for restore
- **Sync from Drive** to restore cloud backup
- **Clear all data** and reset extension options

## 📂 Project Structure

```
pass-saver/
├── manifest.json          # Manifest V3 config with OAuth2
├── popup.html            # Main popup interface
├── popup.js              # Popup logic (ES6 modules)
├── popup.css             # Modern gradient styling
├── background.js         # Service worker for auto-capture
├── content.js            # Login form detection & autofill
├── crypto.js             # AES-GCM encryption (Web Crypto API)
├── drive.js              # Google Drive API integration
├── settings.html         # Full settings page
├── settings.js           # Settings management
├── icons/                # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md            # This file
```

## 🚀 Installation

### Prerequisites
1. **Google OAuth Client ID** (for Drive sync)
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project
   - Enable Google Drive API
   - Create OAuth 2.0 credentials (Chrome App)
   - Copy the Client ID

### Setup
1. Clone or download this repository
2. Open `manifest.json` and replace `YOUR_GOOGLE_OAUTH_CLIENT_ID` with your actual Client ID
3. Open Chrome and navigate to `chrome://extensions/`
4. Enable **Developer mode** (toggle in top right)
5. Click **Load unpacked**
6. Select the `pass-saver` folder
7. The extension is now installed!

## 📖 Usage Guide

### First Time Setup
1. Click the Pass-Save icon in your browser toolbar
2. **Set your master password** (minimum 8 characters)
   - This password encrypts all your credentials
   - **Remember it!** There's no recovery mechanism
3. You'll be taken to the main interface

### Connecting Google Drive (Optional)
1. Click **"Connect Google Drive"** button
2. Sign in with your Google account
3. Grant permissions to access Drive files
4. A `PassSaveData.csv` file will be created in your Drive

### Saving Credentials Manually
1. Navigate to any website
2. Open Pass-Save popup
3. Website URL is auto-filled
4. Enter username and password
5. Click **"Save Credential"**
6. Credential is encrypted and saved locally + synced to Drive (if connected)

### Auto-Capture (Automatic)
1. Visit a login page and enter credentials
2. Submit the form (click login or press Enter)
3. Pass-Save detects the login attempt
4. A Chrome notification appears: **"Save Password?"**
5. Click **"Save"** to store, or **"Ignore"** to skip
6. Credentials are automatically encrypted and saved

### Viewing & Managing Credentials
#### From Popup:
- Scroll down to see all saved credentials
- Click **"Copy Password"** to copy to clipboard
- Click **"Show"** to temporarily reveal password
- Click **🗑️** to delete a credential

#### From Settings:
1. Click the ⚙️ icon in popup
2. Enter master password to unlock settings
3. View all credentials in table format
4. Export, import, or manage credentials
5. Change master password
6. Sync with Drive

### Security Best Practices
- Use a **strong master password** (12+ characters, mixed case, numbers, symbols)
- **Don't share** your master password
- **Export backups** regularly (Settings → Export to CSV)
- **Enable Drive sync** for cloud backup
- **Clear browser cache** if using on shared computer

## 🔧 Technical Details

### Encryption
- **Algorithm**: AES-GCM (256-bit)
- **Key Derivation**: PBKDF2 with SHA-256
- **Iterations**: 100,000
- **IV**: Random 12-byte initialization vector per encryption
- **Master Password**: SHA-256 hashed for verification

### Manifest V3 Compliance
- Service worker instead of background page
- ES6 modules for code organization
- `chrome.identity` for OAuth
- No remote code execution

### Permissions
- `storage` - Store encrypted credentials locally
- `identity` - Google OAuth authentication
- `activeTab` - Get current tab URL
- `scripting` - Inject content scripts
- `notifications` - Show save prompts
- `https://www.googleapis.com/*` - Google Drive API calls

### Storage
- **Local**: `chrome.storage.local` (encrypted credentials, master password hash/salt)
- **Drive**: CSV file with encrypted passwords
- **Session**: Master key kept in memory during use

## 🧪 Testing

### Test Master Password
1. Set master password: `TestPassword123`
2. Close popup and reopen
3. Verify unlock screen appears
4. Enter correct password - should unlock
5. Try wrong password - should show error

### Test Credential Saving
1. Save a test credential:
   - Site: `https://example.com`
   - Username: `testuser@example.com`
   - Password: `SecurePass123!`
2. Verify success message
3. Check credential appears in list
4. Click "Copy Password" - should copy to clipboard
5. Click "Show" - should reveal password for 3 seconds

### Test Drive Sync
1. Connect to Google Drive
2. Save a credential
3. Open [Google Drive](https://drive.google.com)
4. Find `PassSaveData.csv` in "My Drive"
5. Open file - should see encrypted password
6. Delete credential in extension
7. Refresh Drive - credential should be removed from CSV

### Test Auto-Capture
1. Visit any login page (e.g., Twitter, GitHub)
2. Enter credentials and click login
3. Notification should appear: "Save Password?"
4. Click "Save"
5. Open Pass-Save popup - credential should be saved

### Test Settings
1. Open Settings (⚙️ icon)
2. Change master password
3. Verify all credentials still decrypt correctly
4. Export to CSV - download should start
5. Open CSV - verify format
6. Clear all data - confirm deletion

## ⚠️ Known Limitations

1. **Auto-capture encryption**: Auto-captured passwords are temporarily stored unencrypted until manually encrypted in popup (design limitation of service workers)
2. **Master password recovery**: There is no recovery mechanism - if you forget your master password, all data is lost
3. **Autofill**: Currently logs available credentials but doesn't auto-fill (security by design - requires user interaction)
4. **Multiple accounts**: If multiple credentials exist for one site, only first is used

## 🛣️ Future Enhancements

### ✅ **Completed (Quick Wins)**
- [x] **Password strength meter** - Real-time visual feedback with entropy calculation
- [x] **Password generator** - Customizable random passwords & passphrases
- [x] **Search/Filter credentials** - Search by website or username

### 🚧 **Planned**
- [ ] Biometric unlock (fingerprint/face ID)
- [ ] Breach detection (Have I Been Pwned API)
- [ ] Multi-device sync with conflict resolution
- [ ] Browser-native autofill integration
- [ ] Secure notes storage
- [ ] Two-factor authentication code generator (TOTP)
- [ ] Password sharing (encrypted)
- [ ] Browser-specific profiles
- [ ] Password history tracking
- [ ] Duplicate password detection
- [ ] Weak password warnings

## 🐛 Troubleshooting

### "Failed to authenticate with Google Drive"
- Ensure you've added correct OAuth Client ID in `manifest.json`
- Check that Chrome extension origin is added to authorized origins in Google Cloud Console
- Try clearing browser cache and re-authenticating

### "Failed to decrypt password"
- Verify you're using the correct master password
- If you changed master password, ensure all credentials were re-encrypted
- Check browser console for detailed error messages

### "Credentials not auto-captured"
- Some sites use non-standard login forms
- Check browser console for Pass-Save logs
- Try manually saving from popup instead

### "Extension not loading"
- Check `chrome://extensions` for error messages
- Ensure all files are in correct location
- Try removing and re-loading the extension

## 🔐 Security Considerations

✅ **Safe**:
- Passwords encrypted with AES-GCM before storage
- Master password never stored (only hash)
- Drive sync uses encrypted data
- No external servers or tracking

⚠️ **Be Aware**:
- Extension has full access to your passwords when unlocked
- Malicious extensions could potentially access storage
- Always download from trusted sources
- Keep Chrome and extension updated

## 📄 License

Personal use only. Not for commercial distribution.

## 🙏 Acknowledgments

- Web Crypto API for encryption
- Google Drive API for cloud sync
- Chrome Extensions API
- Manifest V3 architecture

---

**Built with ❤️ for secure, private password management**
