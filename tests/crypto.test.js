/**
 * crypto.test.js - Test suite for encryption/decryption functions
 * Run these tests to verify cryptographic operations work correctly
 */

// Note: This is a basic test suite. For production, use a proper testing framework like Jest or Mocha

import * as crypto from '../crypto.js';

// Test results tracker
const results = {
  passed: 0,
  failed: 0,
  tests: []
};

// Helper function to run a test
async function test(name, fn) {
  try {
    await fn();
    results.passed++;
    results.tests.push({ name, status: 'PASS' });
    console.log(`✓ ${name}`);
  } catch (error) {
    results.failed++;
    results.tests.push({ name, status: 'FAIL', error: error.message });
    console.error(`✗ ${name}: ${error.message}`);
  }
}

// Helper function for assertions
function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

function assertNotEqual(actual, expected, message) {
  if (actual === expected) {
    throw new Error(message || `Expected ${actual} to not equal ${expected}`);
  }
}

// === TESTS ===

async function runTests() {
  console.log('Running crypto tests...\n');

  // Test 1: Key derivation
  await test('deriveKey: should generate key and salt', async () => {
    const password = 'TestPassword123!';
    const result = await crypto.deriveKey(password);
    
    assert(result.key, 'Key should exist');
    assert(result.salt, 'Salt should exist');
    assert(result.salt.length > 0, 'Salt should not be empty');
  });

  // Test 2: Key derivation with existing salt
  await test('deriveKey: should produce same key with same password and salt', async () => {
    const password = 'TestPassword123!';
    const first = await crypto.deriveKey(password);
    const second = await crypto.deriveKey(password, first.salt);
    
    // Keys should be the same when using same salt
    const firstExported = await crypto.exportKey(first.key);
    const secondExported = await crypto.exportKey(second.key);
    
    assert(firstExported === secondExported, 'Keys should be identical with same salt');
  });

  // Test 3: Key derivation with different salts
  await test('deriveKey: should produce different keys with different salts', async () => {
    const password = 'TestPassword123!';
    const first = await crypto.deriveKey(password);
    const second = await crypto.deriveKey(password);
    
    const firstExported = await crypto.exportKey(first.key);
    const secondExported = await crypto.exportKey(second.key);
    
    assertNotEqual(firstExported, secondExported, 'Keys should differ with different salts');
  });

  // Test 4: Encryption
  await test('encrypt: should encrypt plaintext', async () => {
    const password = 'MasterPassword123!';
    const { key } = await crypto.deriveKey(password);
    const plaintext = 'MySecretPassword123!';
    
    const encrypted = await crypto.encrypt(plaintext, key);
    
    assert(encrypted.cipherText, 'Ciphertext should exist');
    assert(encrypted.cipherText !== plaintext, 'Ciphertext should differ from plaintext');
  });

  // Test 5: Encryption produces different ciphertexts
  await test('encrypt: should produce different ciphertexts for same plaintext', async () => {
    const password = 'MasterPassword123!';
    const { key } = await crypto.deriveKey(password);
    const plaintext = 'MySecretPassword123!';
    
    const encrypted1 = await crypto.encrypt(plaintext, key);
    const encrypted2 = await crypto.encrypt(plaintext, key);
    
    assertNotEqual(encrypted1.cipherText, encrypted2.cipherText, 
      'Same plaintext should produce different ciphertexts (different IVs)');
  });

  // Test 6: Decryption
  await test('decrypt: should decrypt ciphertext to original plaintext', async () => {
    const password = 'MasterPassword123!';
    const { key } = await crypto.deriveKey(password);
    const plaintext = 'MySecretPassword123!';
    
    const encrypted = await crypto.encrypt(plaintext, key);
    const decrypted = await crypto.decrypt(encrypted.cipherText, key);
    
    assert(decrypted === plaintext, 'Decrypted text should match original plaintext');
  });

  // Test 7: Decryption with wrong key fails
  await test('decrypt: should fail with wrong key', async () => {
    const password1 = 'MasterPassword123!';
    const password2 = 'WrongPassword456!';
    
    const { key: key1 } = await crypto.deriveKey(password1);
    const { key: key2 } = await crypto.deriveKey(password2);
    
    const plaintext = 'MySecretPassword123!';
    const encrypted = await crypto.encrypt(plaintext, key1);
    
    try {
      await crypto.decrypt(encrypted.cipherText, key2);
      throw new Error('Decryption should have failed with wrong key');
    } catch (error) {
      // Expected to fail
      assert(error.message.includes('decrypt') || error.name === 'OperationError', 
        'Should throw decryption error');
    }
  });

  // Test 8: Password hashing
  await test('hashPassword: should hash password', async () => {
    const password = 'TestPassword123!';
    const hash = await crypto.hashPassword(password);
    
    assert(hash, 'Hash should exist');
    assert(hash.length > 0, 'Hash should not be empty');
    assert(hash !== password, 'Hash should differ from password');
  });

  // Test 9: Password hashing is deterministic
  await test('hashPassword: should produce same hash for same password', async () => {
    const password = 'TestPassword123!';
    const hash1 = await crypto.hashPassword(password);
    const hash2 = await crypto.hashPassword(password);
    
    assert(hash1 === hash2, 'Same password should produce same hash');
  });

  // Test 10: Password verification
  await test('verifyPassword: should verify correct password', async () => {
    const password = 'TestPassword123!';
    const hash = await crypto.hashPassword(password);
    const isValid = await crypto.verifyPassword(password, hash);
    
    assert(isValid === true, 'Correct password should verify');
  });

  // Test 11: Password verification rejects wrong password
  await test('verifyPassword: should reject wrong password', async () => {
    const password = 'TestPassword123!';
    const wrongPassword = 'WrongPassword456!';
    const hash = await crypto.hashPassword(password);
    const isValid = await crypto.verifyPassword(wrongPassword, hash);
    
    assert(isValid === false, 'Wrong password should not verify');
  });

  // Test 12: Encryption/decryption with special characters
  await test('encrypt/decrypt: should handle special characters', async () => {
    const password = 'MasterPassword123!';
    const { key } = await crypto.deriveKey(password);
    const plaintext = '!@#$%^&*()_+{}[]|\\:";\'<>?,./`~';
    
    const encrypted = await crypto.encrypt(plaintext, key);
    const decrypted = await crypto.decrypt(encrypted.cipherText, key);
    
    assert(decrypted === plaintext, 'Should handle special characters');
  });

  // Test 13: Encryption/decryption with Unicode
  await test('encrypt/decrypt: should handle Unicode characters', async () => {
    const password = 'MasterPassword123!';
    const { key } = await crypto.deriveKey(password);
    const plaintext = '你好世界 🔐 مرحبا العالم';
    
    const encrypted = await crypto.encrypt(plaintext, key);
    const decrypted = await crypto.decrypt(encrypted.cipherText, key);
    
    assert(decrypted === plaintext, 'Should handle Unicode characters');
  });

  // Test 14: Encryption/decryption with long text
  await test('encrypt/decrypt: should handle long text', async () => {
    const password = 'MasterPassword123!';
    const { key } = await crypto.deriveKey(password);
    const plaintext = 'A'.repeat(10000); // 10KB of text
    
    const encrypted = await crypto.encrypt(plaintext, key);
    const decrypted = await crypto.decrypt(encrypted.cipherText, key);
    
    assert(decrypted === plaintext, 'Should handle long text');
    assert(decrypted.length === 10000, 'Length should be preserved');
  });

  // Test 15: Empty string handling
  await test('encrypt/decrypt: should handle empty string', async () => {
    const password = 'MasterPassword123!';
    const { key } = await crypto.deriveKey(password);
    const plaintext = '';
    
    const encrypted = await crypto.encrypt(plaintext, key);
    const decrypted = await crypto.decrypt(encrypted.cipherText, key);
    
    assert(decrypted === plaintext, 'Should handle empty string');
  });

  // Print summary
  console.log('\\n' + '='.repeat(50));
  console.log(`Tests completed: ${results.passed + results.failed}`);
  console.log(`Passed: ${results.passed}`);
  console.log(`Failed: ${results.failed}`);
  console.log('='.repeat(50));

  if (results.failed > 0) {
    console.log('\\nFailed tests:');
    results.tests.filter(t => t.status === 'FAIL').forEach(t => {
      console.log(`  - ${t.name}: ${t.error}`);
    });
  }

  return results;
}

// Run tests if loaded directly
if (typeof window !== 'undefined') {
  window.runCryptoTests = runTests;
  console.log('Crypto tests loaded. Run window.runCryptoTests() to execute.');
}

export { runTests };
