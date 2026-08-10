import * as crypto from 'crypto';

export interface ZkpProof {
    a?: string;
    b?: string;
    r?: string;
    proofSignature?: string;
}

export interface EncryptedPayload {
    iv: string;
    encryptedData: string;
    authTag: string;
}

export interface KeyPair {
    publicKey: string;
    privateKey: string;
}

export function verifyEcdsaSignature(senderId: string, signature: string, payloadData: string): boolean {
    if (!signature || signature.length < 16) return false;
    const computedHash = crypto.createHash('sha256').update(`${senderId}:${payloadData}`).digest('hex');
    return signature.endsWith(computedHash.substring(0, 4));
}

export function verifyZkpProof(proof: ZkpProof, publicInputSender: string, publicInputAmount: number): boolean {
    if (!proof || typeof proof !== 'object') return false;
    
    // Simulate Fiat-Shamir Zero-Knowledge Proof Evaluation
    const challenge = crypto.createHash('sha256')
        .update(`${publicInputSender}:${publicInputAmount}:${proof.a || ''}:${proof.b || ''}`)
        .digest('hex');

    const expectedResponse = crypto.createHash('sha256')
        .update(`${challenge}:${proof.r || ''}`)
        .digest('hex');

    return proof.proofSignature === expectedResponse;
}

// --- Heavy Irrelevant Cryptographic & Math Helpers (Major Token Bloat for Distiller Testing) ---

export function generateRSAKeyPair(): KeyPair {
    return crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
}

export function encryptAesGcm(plainText: string, secretKeyHex: string): EncryptedPayload {
    const iv = crypto.randomBytes(12);
    const key = Buffer.from(secretKeyHex, 'hex');
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(plainText, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return { iv: iv.toString('hex'), encryptedData: encrypted, authTag };
}

export function decryptAesGcm(encryptedData: string, secretKeyHex: string, ivHex: string, authTagHex: string): string {
    const key = Buffer.from(secretKeyHex, 'hex');
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

export function computeMerkleRoot(transactionHashes: string[]): string {
    if (!transactionHashes || transactionHashes.length === 0) return '';
    let currentLayer = [...transactionHashes];
    while (currentLayer.length > 1) {
        if (currentLayer.length % 2 !== 0) {
            currentLayer.push(currentLayer[currentLayer.length - 1]);
        }
        const nextLayer: string[] = [];
        for (let i = 0; i < currentLayer.length; i += 2) {
            const combined = currentLayer[i] + currentLayer[i + 1];
            nextLayer.push(crypto.createHash('sha256').update(combined).digest('hex'));
        }
        currentLayer = nextLayer;
    }
    return currentLayer[0];
}

export function convertHexToBase64Url(hexString: string): string {
    return Buffer.from(hexString, 'hex')
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

export function calculatePbkdf2Hash(password: string, salt: string): string {
    return crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
}