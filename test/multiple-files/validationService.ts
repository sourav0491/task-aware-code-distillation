import * as cryptoUtils from './cryptoUtils';
import * as ledgerRepo from './ledgerRepo';

export interface TxPayload {
    txId: string;
    senderId: string;
    receiverId: string;
    amount: number;
    assetType?: string;
    signature: string;
    zkpProof?: cryptoUtils.ZkpProof;
    timestamp: number;
}

export interface ValidationResult {
    isValid: boolean;
    reason: string | null;
}

export interface BalanceCheckResult {
    sufficient: boolean;
    currentBalance: number;
}

export interface RiskScoreResult {
    score: number;
    flagHighRisk: boolean;
}

export interface ValidationErrorItem {
    field: string;
    message: string;
} 

export async function validateTransaction(txPayload: TxPayload): Promise<ValidationResult> {
    const balanceCheck = await checkAccountBalance(txPayload.senderId, txPayload.amount);
    if (!balanceCheck.sufficient) {
        return { isValid: false, reason: "Insufficient funds in sender account." };
    }

    const sigValid = cryptoUtils.verifyEcdsaSignature(
        txPayload.senderId,
        txPayload.,
        txPayload.txId
    );   
    if (!sigValid) {
        return { isValid: false, reason: "Invalid cryptographic signature." };
    }

    if (txPayload.zkpProof) {
        const proofValid = cryptoUtils.verifyZkpProof(txPayload.zkpProof, txPayload.senderId, txPayload.amount);
        if (!proofValid) {
            return { isValid: false, reason: "Zero-knowledge proof verification failed." };
        }
    }

    return { isValid: true, reason: null };
}

export async function checkAccountBalance(senderId: string, requiredAmount: number): Promise<BalanceCheckResult> {
    const account = await ledgerRepo.getAccountState(senderId);
    if (!account) return { sufficient: false, currentBalance: 0 };
    return {
        sufficient: account.liquidBalance >= requiredAmount,
        currentBalance: account.liquidBalance
    };
}

// --- Irrelevant Functions (Noise) ---

export function validateEmailFormat(email: string): boolean {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(String(email).toLowerCase());
}

export function sanitizeInputString(inputStr: unknown): string {
    if (typeof inputStr !== 'string') return '';
    return inputStr.replace(/<[^>]*>?/gm, '').trim();
}

export function checkRateLimit(ipAddress: string): boolean {
    const requestsInWindow = Math.floor(Math.random() * 50);
    return requestsInWindow < 100;
}

export function calculateRiskScore(senderId: string, amount: number): RiskScoreResult {
    let score = 0;
    if (amount > 50000) score += 30;
    if (senderId.startsWith("new_")) score += 40;
    return { score, flagHighRisk: score >= 50 };
}

export function formatValidationErrors(errorList: ValidationErrorItem[]): string {
    return errorList.map(err => `[ERROR]: ${err.field} - ${err.message}`).join('; ');
}