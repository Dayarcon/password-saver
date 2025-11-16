// Content script runs on all pages
console.log('Pass-Save content script loaded on:', window.location.href);

let detectedCredentials = null;

// Listen for messages from popup or background
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getCurrentUrl') {
    sendResponse({ url: window.location.href });
  }
  
  if (request.action === 'autofill') {
    autofillCredentials(request.credentials);
    sendResponse({ success: true });
  }
  
  return true;
});

// === AUTO-CAPTURE LOGIN CREDENTIALS ===

// Detect password fields on the page
function detectPasswordFields() {
  const passwordInputs = document.querySelectorAll('input[type="password"]');
  return passwordInputs.length > 0;
}

// Find the form containing the password field
function findLoginForm(passwordInput) {
  let form = passwordInput.closest('form');
  
  // If no form found, look for common login container
  if (!form) {
    form = passwordInput.closest('div[class*="login"], div[id*="login"], div[class*="signin"], div[id*="signin"]');
  }
  
  return form || document.body;
}

// Extract username from the form
function extractUsername(form, passwordInput) {
  // Try common username field selectors
  const usernameSelectors = [
    'input[type="email"]',
    'input[type="text"][name*="user"]',
    'input[type="text"][name*="email"]',
    'input[type="text"][id*="user"]',
    'input[type="text"][id*="email"]',
    'input[autocomplete="username"]',
    'input[autocomplete="email"]'
  ];
  
  for (const selector of usernameSelectors) {
    const input = form.querySelector(selector);
    if (input && input.value) {
      return input.value;
    }
  }
  
  // Fallback: find any text input before the password field
  const textInputs = form.querySelectorAll('input[type="text"], input[type="email"]');
  for (const input of textInputs) {
    if (input.value && input.compareDocumentPosition(passwordInput) & Node.DOCUMENT_POSITION_FOLLOWING) {
      return input.value;
    }
  }
  
  return null;
}

// Capture credentials on form submission
function setupFormCapture() {
  const passwordInputs = document.querySelectorAll('input[type="password"]');
  
  passwordInputs.forEach(passwordInput => {
    const form = findLoginForm(passwordInput);
    
    if (form) {
      // Listen for form submit
      form.addEventListener('submit', (e) => {
        captureCredentials(passwordInput);
      });
      
      // Also listen for Enter key on password field
      passwordInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
          setTimeout(() => {
            captureCredentials(passwordInput);
          }, 100);
        }
      });
    }
  });
}

function captureCredentials(passwordInput) {
  const form = findLoginForm(passwordInput);
  const username = extractUsername(form, passwordInput);
  const password = passwordInput.value;
  
  if (!username || !password) {
    console.log('Pass-Save: Could not capture complete credentials');
    return;
  }
  
  detectedCredentials = {
    site: window.location.origin,
    url: window.location.href,
    username: username,
    password: password
  };
  
  console.log('Pass-Save: Credentials detected for', username);
  
  // Send to background for user confirmation
  chrome.runtime.sendMessage({
    action: 'credentialsDetected',
    credentials: detectedCredentials
  }).catch(error => {
    console.error('Pass-Save: Failed to send credentials to background', error);
  });
}

// === AUTOFILL FUNCTIONALITY ===

function autofillCredentials(credentials) {
  console.log('Pass-Save: Attempting autofill for', credentials.username);
  
  // Find username field
  const usernameSelectors = [
    'input[type="email"]',
    'input[type="text"][name*="user"]',
    'input[type="text"][name*="email"]',
    'input[autocomplete="username"]',
    'input[autocomplete="email"]'
  ];
  
  let usernameField = null;
  for (const selector of usernameSelectors) {
    usernameField = document.querySelector(selector);
    if (usernameField) break;
  }
  
  // Find password field
  const passwordField = document.querySelector('input[type="password"]');
  
  if (usernameField && passwordField) {
    usernameField.value = credentials.username;
    passwordField.value = credentials.password;
    
    // Trigger input events for React/Vue/Angular forms
    usernameField.dispatchEvent(new Event('input', { bubbles: true }));
    passwordField.dispatchEvent(new Event('input', { bubbles: true }));
    
    console.log('Pass-Save: Autofill successful');
  } else {
    console.log('Pass-Save: Could not find login fields for autofill');
  }
}

// === INITIALIZATION ===

// Setup capture when page loads
if (detectPasswordFields()) {
  console.log('Pass-Save: Login form detected on page');
  setupFormCapture();
  
  // Request autofill from background if available
  chrome.runtime.sendMessage({
    action: 'requestAutofill',
    site: window.location.origin
  }).catch(() => {
    // Silently catch if background is not ready
  });
}

// Also watch for dynamically added password fields (SPAs)
const observer = new MutationObserver((mutations) => {
  if (detectPasswordFields()) {
    console.log('Pass-Save: New login form detected');
    setupFormCapture();
  }
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});
