"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertValidOrderTransition = assertValidOrderTransition;
exports.isReleasedOrInProduction = isReleasedOrInProduction;
const errors_1 = require("../utils/errors");
const ALLOWED_TRANSITIONS = {
    RECEIVED: ['UNDER_REVIEW', 'CONFIRMED', 'CANCELLED'],
    UNDER_REVIEW: ['CONFIRMED', 'CANCELLED'],
    CONFIRMED: ['RELEASED_TO_PRODUCTION', 'UNDER_REVIEW', 'CANCELLED'],
    RELEASED_TO_PRODUCTION: ['IN_PRODUCTION', 'CONFIRMED', 'CANCELLED'],
    IN_PRODUCTION: ['READY', 'RELEASED_TO_PRODUCTION', 'CANCELLED'],
    READY: ['COMPLETED', 'IN_PRODUCTION'],
    COMPLETED: [],
    CANCELLED: [],
};
function assertValidOrderTransition(from, to) {
    if (from === to)
        return;
    const allowed = ALLOWED_TRANSITIONS[from] || [];
    if (!allowed.includes(to)) {
        throw new errors_1.AppError(`Invalid order status transition from ${from} to ${to}`, 400, 'INVALID_STATUS_TRANSITION', { from, to, allowed });
    }
}
function isReleasedOrInProduction(status) {
    return status === 'RELEASED_TO_PRODUCTION' || status === 'IN_PRODUCTION' || status === 'READY';
}
//# sourceMappingURL=orderStateMachine.js.map