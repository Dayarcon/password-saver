# Pass-Save Quick Start ⚡

**Get up and running in 5 minutes!**

## Minimum Setup (No Google Drive)

### 1. Load Extension
```bash
# Navigate to pass-saver folder
cd /path/to/pass-saver

# Open Chrome extensions page
# chrome://extensions/
```

1. Enable **Developer mode**
2. Click **Load unpacked**
3. Select `pass-saver` folder

### 2. Set Master Password
1. Click Pass-Save icon
2. Enter master password (min 8 chars)
3. Confirm password
4. Click "Set Master Password"

### 3. Save First Credential
1. Visit any website
2. Enter username and password in popup
3. Click "Save Credential"
4. ✅ Done!

---

## Full Setup (With Google Drive Sync)

### Prerequisites
- Google Account
- 15 minutes

### 1. Get OAuth Client ID

**Quick Steps:**
```
1. https://console.cloud.google.com/
2. Create project: "Pass-Save"
3. Enable "Google Drive API"
4. Create OAuth credentials (Chrome App)
5. Copy Client ID
```

### 2. Configure Extension

Edit `manifest.json`:
```json
"client_id": "YOUR_CLIENT_ID_HERE.apps.googleusercontent.com"
```

### 3. Load & Configure

1. Load extension in Chrome
2. Copy Extension ID from `chrome://extensions/`
3. Add Extension ID to Google Cloud OAuth settings
4. Reload extension

### 4. Connect Drive

1. Open Pass-Save
2. Set master password
3. Click "Connect Google Drive"
4. Authorize with Google
5. ✅ Synced!

---

## Features Quick Reference

### Save Passwords
- **Manual**: Popup → Enter credentials → Save
- **Auto**: Login anywhere → Notification → Click "Save"

### View Passwords
- **Popup**: Scroll to see list
- **Settings**: ⚙️ icon → Table view

### Copy/Show Password
- **Copy**: Click 📋 button
- **Show**: Click 👁️ button (3 sec)

### Export Backup
Settings → Export to CSV → Download

### Change Master Password
Settings → Change Master Password → Re-encrypts all

---

## Keyboard Shortcuts

| Action | Shortcut |
|--------|----------|
| Open popup | Click extension icon |
| Unlock | Enter + password |
| Save credential | Ctrl/Cmd + Enter in form |

---

## Common Commands

### View Storage
```javascript
// Open console (F12)
chrome.storage.local.get(null, console.log)
```

### Clear All Data
```javascript
chrome.storage.local.clear()
```

### Check Drive Connection
```javascript
chrome.storage.local.get(['driveConnected'], console.log)
```

---

## File Structure

```
pass-saver/
├── manifest.json     # Config (edit OAuth here)
├── popup.html/js     # Main interface
├── settings.html/js  # Management page
├── crypto.js         # Encryption
├── drive.js          # Google Drive sync
├── content.js        # Auto-capture
├── background.js     # Service worker
└── icons/            # Extension icons
```

---

## Testing Checklist

- [ ] Extension loads without errors
- [ ] Master password setup works
- [ ] Can save credential manually
- [ ] Can view saved credentials
- [ ] Copy password works
- [ ] Show password works
- [ ] Delete credential works
- [ ] Drive connection works (if configured)
- [ ] Auto-capture shows notification
- [ ] Settings page opens
- [ ] Export CSV works

---

## Troubleshooting One-Liners

### "Extension won't load"
→ Check `chrome://extensions/` for errors

### "Drive won't connect"
→ Verify Client ID in manifest.json

### "Can't decrypt passwords"
→ Using correct master password?

### "Auto-capture not working"
→ Check if notifications are enabled

### "Lost master password"
→ No recovery - must reset extension

---

## Security Reminders

⚠️ **Critical:**
- Master password is NOT recoverable
- Write it down securely
- Export backups regularly

✅ **Best Practices:**
- Use strong master password (12+ chars)
- Enable Drive sync
- Export monthly backups
- Keep Chrome updated

---

## Next Steps

After basic setup:

1. ✅ Test save/retrieve
2. ✅ Connect Google Drive
3. ✅ Export first backup
4. ✅ Test auto-capture
5. ✅ Explore settings page

---

## Quick Links

- Full docs: [README.md](README.md)
- Detailed setup: [SETUP_GUIDE.md](SETUP_GUIDE.md)
- Google Cloud Console: https://console.cloud.google.com/
- Chrome Extensions: chrome://extensions/

---

**Ready to go! 🚀**

Start saving passwords securely with Pass-Save.
