import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import dashboardAndOrders from './admin/dashboardAndOrders';
import customersAndPricing from './admin/customersAndPricing';
import catalogueAdmin from './admin/catalogueAdmin';
import reportsStaffSettings from './admin/reportsStaffSettings';

const router = Router();
router.use(authenticate, authorize('ADMIN'));

router.use(dashboardAndOrders);
router.use(customersAndPricing);
router.use(catalogueAdmin);
router.use(reportsStaffSettings);

export default router;
