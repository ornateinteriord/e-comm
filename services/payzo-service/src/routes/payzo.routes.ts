import { Router } from 'express';
import {
  addSavedBillerController,
  getMeController,
  loginController,
  loginWithEshopyController,
  refreshController,
  registerController,
  removeSavedBillerController,
  updateMeController,
} from '../controllers/auth.controller.js';
import {
  getCirclesController,
  getMerchantWalletBalanceController,
  getOperatorsController,
  getProviderStatusController,
} from '../controllers/catalog.controller.js';
import {
  getDisputeController,
  listDisputesController,
  raiseDisputeController,
} from '../controllers/dispute.controller.js';
import {
  detectDthOperatorController,
  detectMobileOperatorController,
  fetchBillController,
  getDthInfoController,
  getDthPlansController,
  getMobilePlansController,
  getMobileROffersController,
} from '../controllers/lookup.controller.js';
import {
  checkRazorpayStatusController,
  createRechargeRazorpayOrderController,
  createWalletTopupRazorpayOrderController,
  listPaymentTransactionsController,
  razorpayWebhookController,
  verifyRazorpayPaymentController,
} from '../controllers/payment.controller.js';
import {
  executeWalletOrderController,
  getOrderDetailController,
  listOrdersController,
  reconcilePendingJobController,
  syncOrderStatusController,
} from '../controllers/recharge.controller.js';
import {
  createSupportTicketController,
  listSupportTicketsController,
} from '../controllers/support.controller.js';
import { getWalletController } from '../controllers/wallet.controller.js';
import { a1TopupWebhookController } from '../controllers/webhook.controller.js';
import { attachPayzoUser, requirePayzoAuth } from '../middleware/auth.middleware.js';

const router: Router = Router();

// Webhooks (registered before attachPayzoUser)
router.get('/webhooks/a1topup', a1TopupWebhookController);
router.post('/webhooks/a1topup', a1TopupWebhookController);
router.post('/webhooks/razorpay', razorpayWebhookController);

// Public Auth Routes
router.post('/auth/register', registerController);
router.post('/auth/login', loginController);
router.post('/auth/login-eshopy', loginWithEshopyController);
router.post('/auth/refresh', refreshController);

// Public Catalog & Lookup Routes
router.get('/provider/status', getProviderStatusController);
router.get('/provider/balance', getMerchantWalletBalanceController);
router.get('/catalog/operators', getOperatorsController);
router.get('/catalog/circles', getCirclesController);

router.get('/lookup/mobile-operator', detectMobileOperatorController);
router.get('/lookup/mobile-plans', getMobilePlansController);
router.get('/lookup/roffer', getMobileROffersController);
router.get('/lookup/dth-operator', detectDthOperatorController);
router.get('/lookup/dth-info', getDthInfoController);
router.get('/lookup/dth-plans', getDthPlansController);
router.post('/bills/fetch', fetchBillController);

// Cron / Reconciliation endpoint
router.get('/jobs/reconcile', reconcilePendingJobController);

// Authenticated Routes
router.use(attachPayzoUser);

router.get('/auth/me', requirePayzoAuth, getMeController);
router.patch('/auth/me', requirePayzoAuth, updateMeController);
router.post('/saved-billers', requirePayzoAuth, addSavedBillerController);
router.delete('/saved-billers/:id', requirePayzoAuth, removeSavedBillerController);

// Wallet
router.get('/wallet', requirePayzoAuth, getWalletController);

// Razorpay Gateway Routes (Payzo's separate payzo_payment_transactions table)
router.post('/payments/create-order', requirePayzoAuth, createRechargeRazorpayOrderController);
router.post('/payments/wallet-topup', requirePayzoAuth, createWalletTopupRazorpayOrderController);
router.post('/payments/verify', requirePayzoAuth, verifyRazorpayPaymentController);
router.post('/payments/check-razorpay-status', requirePayzoAuth, checkRazorpayStatusController);
router.get('/payments/transactions', requirePayzoAuth, listPaymentTransactionsController);

// Recharge & Bill Execution + Orders
router.post('/orders/execute-wallet', requirePayzoAuth, executeWalletOrderController);
router.get('/orders', requirePayzoAuth, listOrdersController);
router.get('/orders/:orderId', requirePayzoAuth, getOrderDetailController);
router.post('/orders/:orderId/sync-status', requirePayzoAuth, syncOrderStatusController);

// Disputes (A1Topup Dispute API v2)
router.get('/disputes', requirePayzoAuth, listDisputesController);
router.post('/disputes', requirePayzoAuth, raiseDisputeController);
router.get('/disputes/:orderId', requirePayzoAuth, getDisputeController);

// Support (authenticated or public ticket submission)
router.post('/support', createSupportTicketController);
router.get('/support', requirePayzoAuth, listSupportTicketsController);

export default router;
