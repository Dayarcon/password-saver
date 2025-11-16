/**
 * utils.js - Utility functions for password management
 * Password strength checking and generation
 */

// === PASSWORD STRENGTH CHECKER ===

export function checkPasswordStrength(password) {
  if (!password) {
    return { score: 0, label: 'None', color: '#cbd5e1', feedback: [] };
  }
  
  let score = 0;
  const feedback = [];
  
  // Length check
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  
  // Character variety checks
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  
  if (hasLower) score += 1;
  if (hasUpper) score += 1;
  if (hasNumber) score += 1;
  if (hasSpecial) score += 1;
  
  // Bonus for good variety
  const varietyCount = [hasLower, hasUpper, hasNumber, hasSpecial].filter(Boolean).length;
  if (varietyCount >= 3) score += 1;
  
  // Penalties
  // Check for common patterns
  if (/^[0-9]+$/.test(password)) {
    score -= 2;
    feedback.push('Avoid using only numbers');
  }
  
  if (/^[a-zA-Z]+$/.test(password)) {
    score -= 1;
    feedback.push('Add numbers or symbols');
  }
  
  // Check for sequential characters
  if (/123|234|345|456|567|678|789|abc|bcd|cde|def/i.test(password)) {
    score -= 1;
    feedback.push('Avoid sequential characters');
  }
  
  // Check for repeated characters
  if (/(.)\1{2,}/.test(password)) {
    score -= 1;
    feedback.push('Avoid repeated characters');
  }
  
  // Common weak passwords
  const weakPasswords = ['password', 'pass', '1234', 'qwerty', 'admin', 'letmein'];
  if (weakPasswords.some(weak => password.toLowerCase().includes(weak))) {
    score -= 3;
    feedback.push('Avoid common words');
  }
  
  // Ensure score is within bounds
  score = Math.max(0, Math.min(8, score));
  
  // Generate suggestions
  if (password.length < 12) feedback.push('Use at least 12 characters');
  if (!hasUpper) feedback.push('Add uppercase letters');
  if (!hasLower) feedback.push('Add lowercase letters');
  if (!hasNumber) feedback.push('Add numbers');
  if (!hasSpecial) feedback.push('Add special characters (!@#$%^&*)');
  
  // Determine label and color based on score
  let label, color, percentage;
  
  if (score <= 2) {
    label = 'Weak';
    color = '#ef4444';
    percentage = 25;
  } else if (score <= 4) {
    label = 'Fair';
    color = '#f59e0b';
    percentage = 50;
  } else if (score <= 6) {
    label = 'Good';
    color = '#3b82f6';
    percentage = 75;
  } else {
    label = 'Strong';
    color = '#10b981';
    percentage = 100;
  }
  
  return {
    score,
    label,
    color,
    percentage,
    feedback: feedback.slice(0, 3) // Limit to 3 suggestions
  };
}

// === PASSWORD GENERATOR ===

export function generatePassword(options = {}) {
  const defaults = {
    length: 16,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
    excludeSimilar: true, // Exclude similar characters like O, 0, l, 1, I
    excludeAmbiguous: true // Exclude ambiguous characters like { } [ ] ( ) / \ ' " ` ~ , ; : . < >
  };
  
  const settings = { ...defaults, ...options };
  
  // Character sets
  let chars = '';
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const numbers = '0123456789';
  const symbols = '!@#$%^&*-_=+';
  
  // Characters to exclude
  const similar = 'O0l1I';
  const ambiguous = '{}[]()/\\\'"`~,;:.<>';
  
  // Build character set
  if (settings.lowercase) {
    chars += settings.excludeSimilar ? lowercase.replace(/[l]/g, '') : lowercase;
  }
  if (settings.uppercase) {
    chars += settings.excludeSimilar ? uppercase.replace(/[OI]/g, '') : uppercase;
  }
  if (settings.numbers) {
    chars += settings.excludeSimilar ? numbers.replace(/[01]/g, '') : numbers;
  }
  if (settings.symbols) {
    let symbolSet = symbols;
    if (settings.excludeAmbiguous) {
      symbolSet = symbolSet.split('').filter(c => !ambiguous.includes(c)).join('');
    }
    chars += symbolSet;
  }
  
  if (!chars) {
    throw new Error('At least one character type must be selected');
  }
  
  // Ensure we have at least one of each selected type
  let password = '';
  const requiredChars = [];
  
  if (settings.lowercase) {
    const lowerSet = settings.excludeSimilar ? lowercase.replace(/[l]/g, '') : lowercase;
    requiredChars.push(lowerSet[Math.floor(Math.random() * lowerSet.length)]);
  }
  if (settings.uppercase) {
    const upperSet = settings.excludeSimilar ? uppercase.replace(/[OI]/g, '') : uppercase;
    requiredChars.push(upperSet[Math.floor(Math.random() * upperSet.length)]);
  }
  if (settings.numbers) {
    const numSet = settings.excludeSimilar ? numbers.replace(/[01]/g, '') : numbers;
    requiredChars.push(numSet[Math.floor(Math.random() * numSet.length)]);
  }
  if (settings.symbols) {
    let symbolSet = symbols;
    if (settings.excludeAmbiguous) {
      symbolSet = symbolSet.split('').filter(c => !ambiguous.includes(c)).join('');
    }
    requiredChars.push(symbolSet[Math.floor(Math.random() * symbolSet.length)]);
  }
  
  // Fill the rest with random characters
  const remainingLength = settings.length - requiredChars.length;
  for (let i = 0; i < remainingLength; i++) {
    password += chars[Math.floor(Math.random() * chars.length)];
  }
  
  // Combine and shuffle
  password = (password + requiredChars.join('')).split('');
  
  // Fisher-Yates shuffle
  for (let i = password.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [password[i], password[j]] = [password[j], password[i]];
  }
  
  return password.join('');
}

// === PASSPHRASE GENERATOR ===

export function generatePassphrase(options = {}) {
  const defaults = {
    wordCount: 4,
    separator: '-',
    capitalize: true,
    includeNumber: true
  };
  
  const settings = { ...defaults, ...options };
  
  // Common word list (subset for demo - in production use a larger list)
  const words = [
    'apple', 'ocean', 'mountain', 'river', 'forest', 'desert', 'cloud', 'thunder',
    'lightning', 'rainbow', 'sunset', 'sunrise', 'storm', 'breeze', 'winter', 'summer',
    'spring', 'autumn', 'crystal', 'diamond', 'golden', 'silver', 'bronze', 'tiger',
    'eagle', 'falcon', 'wolf', 'bear', 'lion', 'dragon', 'phoenix', 'wizard',
    'knight', 'castle', 'kingdom', 'empire', 'galaxy', 'planet', 'comet', 'nebula',
    'cosmic', 'stellar', 'lunar', 'solar', 'asteroid', 'meteor', 'harmony', 'melody',
    'rhythm', 'symphony', 'sonata', 'ballad', 'anthem', 'chorus', 'verse', 'cipher',
    'enigma', 'puzzle', 'mystery', 'secret', 'treasure', 'ancient', 'mystic', 'legend'
  ];
  
  // Select random words
  const selectedWords = [];
  for (let i = 0; i < settings.wordCount; i++) {
    let word = words[Math.floor(Math.random() * words.length)];
    if (settings.capitalize) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    }
    selectedWords.push(word);
  }
  
  // Add a number if requested
  if (settings.includeNumber) {
    const number = Math.floor(Math.random() * 999) + 1;
    selectedWords.push(number.toString());
  }
  
  return selectedWords.join(settings.separator);
}

// === PASSWORD ENTROPY CALCULATOR ===

export function calculateEntropy(password) {
  if (!password) return 0;
  
  let poolSize = 0;
  
  if (/[a-z]/.test(password)) poolSize += 26;
  if (/[A-Z]/.test(password)) poolSize += 26;
  if (/[0-9]/.test(password)) poolSize += 10;
  if (/[^A-Za-z0-9]/.test(password)) poolSize += 32;
  
  // Entropy = log2(poolSize^length)
  const entropy = Math.log2(Math.pow(poolSize, password.length));
  
  return Math.round(entropy);
}

// === SEARCH/FILTER UTILITIES ===

export function filterCredentials(credentials, searchQuery) {
  if (!searchQuery || !searchQuery.trim()) {
    return credentials;
  }
  
  const query = searchQuery.toLowerCase().trim();
  
  return credentials.filter(cred => {
    // Extract domain from URL
    let siteName = cred.site;
    try {
      const url = new URL(cred.site);
      siteName = url.hostname;
    } catch (e) {
      // Keep original if not valid URL
    }
    
    // Search in site and username
    return siteName.toLowerCase().includes(query) ||
           cred.username.toLowerCase().includes(query);
  });
}

// === TIME-BASED ONE-TIME PASSWORD (TOTP) - For future 2FA feature ===

export function generateTOTP(secret, timeStep = 30) {
  // Placeholder for future TOTP implementation
  // Would use HMAC-SHA1 with current time
  return '123456'; // Demo only
}
