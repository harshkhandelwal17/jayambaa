import { AuditLog } from '../models/AuditLog';
import { IUser } from '../models/User';

export async function recordAuditLog(params: {
  actor?: IUser | null;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await AuditLog.create({
      actorId: params.actor?._id,
      actorName: params.actor?.name || params.actorName || 'System',
      actorRole: params.actor?.role || params.actorRole || 'SYSTEM',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata,
      ipAddress: params.ipAddress,
    });
  } catch (err) {
    console.error('[AuditLog Error]', err);
  }
}
