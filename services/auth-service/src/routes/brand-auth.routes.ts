import { Router } from 'express';
import { attachUser, requireAuth } from '../middleware/auth.middleware.js';
import {
  getBrandMe,
  loginBrandCustomer,
  loginBrandWithEshopy,
  refreshBrandCustomer,
  registerBrandCustomer,
  verifyBrandReferral,
} from '../controllers/brand-auth.controller.js';

const router: Router = Router();

router.get('/:brand(vaygo|odotaxi)/auth/verify-referral', verifyBrandReferral);
router.post('/:brand(vaygo|odotaxi)/auth/verify-referral', verifyBrandReferral);
router.post('/:brand(vaygo|odotaxi)/auth/register', registerBrandCustomer);
router.post('/:brand(vaygo|odotaxi)/auth/login', loginBrandCustomer);
router.post('/:brand(vaygo|odotaxi)/auth/refresh', refreshBrandCustomer);
router.post('/:brand(vaygo|odotaxi)/auth/login-eshopy', loginBrandWithEshopy);
router.get('/:brand(vaygo|odotaxi)/auth/me', attachUser, requireAuth, getBrandMe);

export default router;
