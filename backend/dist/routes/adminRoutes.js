"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const dashboardAndOrders_1 = __importDefault(require("./admin/dashboardAndOrders"));
const customersAndPricing_1 = __importDefault(require("./admin/customersAndPricing"));
const catalogueAdmin_1 = __importDefault(require("./admin/catalogueAdmin"));
const reportsStaffSettings_1 = __importDefault(require("./admin/reportsStaffSettings"));
const router = (0, express_1.Router)();
router.use(auth_1.authenticate, (0, auth_1.authorize)('ADMIN'));
router.use(dashboardAndOrders_1.default);
router.use(customersAndPricing_1.default);
router.use(catalogueAdmin_1.default);
router.use(reportsStaffSettings_1.default);
exports.default = router;
//# sourceMappingURL=adminRoutes.js.map