import { Router } from 'express';
import * as txController from './txController';

const router = Router();

// Active Transaction Pipeline Routes
router.post('/api/v1/transaction/submit', txController.handleTransactionSubmission);
router.get('/api/v1/transaction/status/:txId', txController.getTransactionStatus);

// Unrelated Auxiliary & Legacy Routes (Noise for BM25)
router.get('/api/v1/user/profile', txController.getUserProfile);
router.put('/api/v1/user/settings', txController.updateUserSettings);
router.post('/api/v1/user/notifications/preferences', txController.updateNotificationPreferences);
router.get('/api/v1/analytics/usage-report', txController.generateUsageReport);
router.post('/api/v1/system/maintenance/purgelogs', txController.purgeSystemLogs);

export default router;