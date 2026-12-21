import { describe, it } from 'node:test';
import assert from 'node:assert';
import { Transform } from 'stream';
import * as openpgp from 'openpgp';
import PGPEncryptor from './openpgpEncrypt';

describe('PGPEncryptor', () => {
  it('encrypts stream content correctly', async () => {
    // Generate a valid OpenPGP key pair for testing
    const { privateKey, publicKey } = await openpgp.generateKey({
      type: 'rsa',
      rsaBits: 2048,
      userIDs: [{ name: 'Test User', email: 'test@example.com' }],
      passphrase: 'test-password',
    });

    const armoredPublicKey = publicKey;
    const armoredPrivateKey = privateKey.toArmor();

    const encryptor = new PGPEncryptor({
      encryptionKeys: [armoredPublicKey],
      signingKey: armoredPrivateKey,
      password: 'test-password',
    });

    const chunks: Buffer[] = [];
    encryptor.on('data', (chunk) => {
      chunks.push(chunk);
    });

    const promise = new Promise<void>((resolve, reject) => {
      encryptor.on('end', () => {
        resolve();
      });
      encryptor.on('error', (err) => {
        reject(err);
      });
    });

    encryptor.write(Buffer.from('Subject: Test Email\r\n\r\nHello World Content'));
    encryptor.end();

    await promise;

    const result = Buffer.concat(chunks).toString();
    assert.ok(result.includes('multipart/encrypted'));
    assert.ok(result.includes('Version: 1'));
  });

  it('handles encryption without signing key', async () => {
    const { publicKey } = await openpgp.generateKey({
      type: 'rsa',
      rsaBits: 2048,
      userIDs: [{ name: 'Test User', email: 'test@example.com' }],
    });

    const encryptor = new PGPEncryptor({
      encryptionKeys: [publicKey],
    });

    const chunks: Buffer[] = [];
    encryptor.on('data', (chunk) => {
      chunks.push(chunk);
    });

    const promise = new Promise<void>((resolve, reject) => {
      encryptor.on('end', () => {
        resolve();
      });
      encryptor.on('error', (err) => {
        reject(err);
      });
    });

    encryptor.write(Buffer.from('Subject: Test Email\r\n\r\nHello World Content'));
    encryptor.end();

    await promise;

    const result = Buffer.concat(chunks).toString();
    assert.ok(result.includes('multipart/encrypted'));
  });

  it('falls back when no encryption keys are provided', async () => {
    const encryptor = new PGPEncryptor({
      encryptionKeys: [],
    });

    const chunks: Buffer[] = [];
    encryptor.on('data', (chunk) => {
      chunks.push(chunk);
    });

    const promise = new Promise<void>((resolve, reject) => {
      encryptor.on('end', () => {
        resolve();
      });
      encryptor.on('error', (err) => {
        reject(err);
      });
    });

    const originalContent = 'Subject: Test Email\r\n\r\nHello World Content';
    encryptor.write(Buffer.from(originalContent));
    encryptor.end();

    await promise;

    const result = Buffer.concat(chunks).toString();
    assert.strictEqual(result, originalContent);
  });
});
