import { TxPayload } from './validationService';

export interface AccountState {
    liquidBalance: number;
    reservedBalance: number;
    status: 'ACTIVE' | 'ARCHIVED';
}

export interface Receipt {
    txId: string;
    senderId?: string;
    receiverId?: string;
    status: string;
    blockNumber: number;
    confirmations: number;
    committedAt: string;
}

export interface AuditLogEntry {
    timestamp: string;
    action: string;
}

// Mock Database / Blockchain Storage Engine

const mockStateDatabase = new Map<string, AccountState>([
    ['user_001', { liquidBalance: 150000.00, reservedBalance: 2000.00, status: 'ACTIVE' }],
    ['user_002', { liquidBalance: 4500.50, reservedBalance: 0.00, status: 'ACTIVE' }]
]);

const mockReceiptDatabase = new Map<string, Receipt>();

export async function getAccountState(accountId: string): Promise<AccountState | null> {
    await simulateNetworkLatency(15);
    return mockStateDatabase.get(accountId) || null;
}

export async function commitToLedger(txPayload: TxPayload): Promise<Receipt> {
    await simulateNetworkLatency(40);

    const sender = mockStateDatabase.get(txPayload.senderId);
    if (!sender) {
        throw new Error(`Sender account ${txPayload.senderId} not found`);
    }

    const receiver = mockStateDatabase.get(txPayload.receiverId) || { liquidBalance: 0.00, reservedBalance: 0.00, status: 'ACTIVE' as const };

    sender.liquidBalance -= txPayload.amount;
    receiver.liquidBalance += txPayload.amount;

    mockStateDatabase.set(txPayload.senderId, sender);
    mockStateDatabase.set(txPayload.receiverId, receiver);

    const receipt: Receipt = {
        txId: txPayload.txId,
        senderId: txPayload.senderId,
        receiverId: txPayload.receiverId,
        status: 'CONFIRMED',
        blockNumber: Math.floor(Math.random() * 1000000) + 5000000,
        confirmations: 12,
        committedAt: new Date().toISOString()
    };

    mockReceiptDatabase.set(txPayload.txId, receipt);
    return receipt;
}

export async function fetchReceiptById(txId: string): Promise<Receipt | null> {
    await simulateNetworkLatency(10);
    return mockReceiptDatabase.get(txId) || null;
}

function simulateNetworkLatency(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// --- Irrelevant Functions (Noise) ---

export async function exportLedgerSnapshotToCsv(startDate?: string, endDate?: string): Promise<string> {
    let csvContent = "txId,senderId,receiverId,amount,timestamp\n";
    for (const [id, receipt] of mockReceiptDatabase.entries()) {
        csvContent += `${id},${receipt.senderId || 'N/A'},${receipt.receiverId || 'N/A'},0,${receipt.committedAt}\n`;
    }
    return csvContent;
}

export async function archiveInactiveAccounts(thresholdDays?: number): Promise<number> {
    let archivedCount = 0;
    for (const [_, state] of mockStateDatabase.entries()) {
        if (state.liquidBalance === 0 && state.reservedBalance === 0) {
            state.status = 'ARCHIVED';
            archivedCount++;
        }
    }
    return archivedCount;
}

export async function computeTotalLiquidityPool(): Promise<number> {
    let total = 0;
    for (const state of mockStateDatabase.values()) {
        total += state.liquidBalance;
    }
    return total;
}

export async function generateAuditTrailLog(accId: string): Promise<AuditLogEntry[]> {
    return [
        { timestamp: '2026-01-01T00:00:00Z', action: 'ACCOUNT_CREATED' },
        { timestamp: '2026-02-15T10:30:00Z', action: 'KYC_VERIFIED' }
    ];
}