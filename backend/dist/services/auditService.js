"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordAuditLog = recordAuditLog;
const AuditLog_1 = require("../models/AuditLog");
async function recordAuditLog(params) {
    try {
        await AuditLog_1.AuditLog.create({
            actorId: params.actor?._id,
            actorName: params.actor?.name || params.actorName || 'System',
            actorRole: params.actor?.role || params.actorRole || 'SYSTEM',
            action: params.action,
            entityType: params.entityType,
            entityId: params.entityId,
            metadata: params.metadata,
            ipAddress: params.ipAddress,
        });
    }
    catch (err) {
        console.error('[AuditLog Error]', err);
    }
}
//# sourceMappingURL=auditService.js.map