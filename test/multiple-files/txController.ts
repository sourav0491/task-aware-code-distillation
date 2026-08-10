import { Request, Response } from 'express';
import * as validationService from './validationService';
import * as ledgerRepo from './ledgerRepo';
import { TxPayload } from './validationService';

export interface TxSubmitRequestBody {
    senderId?: string;
    receiverId?: string;
    amount?: number | string;
    assetType?: string;
    signature?: string;
    zkpProof?: any;
}

export async function handleTransactionSubmission(
    req: Request<{}, {}, TxSubmitRequestBody>, 
    res: Response
): Promise<Response> {
    try {
        const { senderId, receiverId, amount, assetType, signature, zkpProof } = req.body;

        if (!senderId || !receiverId || amount === undefined || !signature) {
            return res.status(400).json({ error: "Missing required transaction parameters." });
        }

        const txPayload: TxPayload = {
            txId: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`,
            senderId,
            receiverId,
            amount: typeof amount === 'number' ? amount : parseFloat(amount),
            assetType,
            signature,
            zkpProof,
            timestamp: Date.now()
        };

        const validationResult = await validationService.validateTransaction(txPayload);
        if (!validationResult.isValid) {
            return res.status(422).json({ error: "Validation failed", details: validationResult.reason });
        }

        const commitResult = await ledgerRepo.commitToLedger(txPayload);
        return res.status(200).json({ success: true, txId: txPayload.txId, blockNumber: commitResult.blockNumber });

    } catch (err) {
        return res.status(500).json({ error: "Internal server error during transaction processing." });
    }
}

export async function getTransactionStatus(
    req: Request<{ txId: string }>, 
    res: Response
): Promise<Response> {
    const { txId } = req.params;
    const record = await ledgerRepo.fetchReceiptById(txId);
    if (!record) return res.status(404).json({ error: "Transaction not found." });
    return res.status(200).json({ txId, status: record.status, confirmations: record.confirmations });
}

// --- Irrelevant Functions (Noise) ---

export async function getUserProfile(req: Request, res: Response): Promise<Response> {
    const userId = req.query.userId as string;
    const profile = { userId, name: "Alice", avatarUrl: "https://assets.local/avatars/alice.png", role: "trader" };
    return res.status(200).json(profile);
}

export async function updateUserSettings(req: Request, res: Response): Promise<Response> {
    const { theme, language, timezone } = req.body;
    return res.status(200).json({ updated: true, settings: { theme, language, timezone } });
}

export async function updateNotificationPreferences(req: Request, res: Response): Promise<Response> {
    const { emailAlerts, pushNotifications, smsAlerts } = req.body;
    return res.status(200).json({ emailAlerts, pushNotifications, smsAlerts });
}

export async function generateUsageReport(req: Request, res: Response): Promise<Response> {
    const report = { totalRequests: 1420, activeUsers: 89, peakHourUtc: 14 };
    return res.status(200).json(report);
}

export async function purgeSystemLogs(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ purgedCount: 4500, status: "SUCCESS" });
}