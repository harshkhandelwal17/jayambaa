import mongoose from 'mongoose';
import { Notification } from '../models/Notification';
import { Settings } from '../models/Settings';
import { env } from '../config/env';

export async function createNotification(params: {
  targetRole: 'ADMIN' | 'PRODUCTION' | 'CUSTOMER';
  customerId?: mongoose.Types.ObjectId;
  type: 'ORDER_RECEIVED' | 'ORDER_CONFIRMED' | 'ORDER_REVISED' | 'RELEASED_TO_PRODUCTION' | 'PRODUCTION_COMPLETED';
  title: string;
  message: string;
  orderId?: mongoose.Types.ObjectId;
  orderNumber?: string;
  whatsappTargetPhone?: string;
}): Promise<void> {
  await Notification.create({
    targetRole: params.targetRole,
    customerId: params.customerId,
    type: params.type,
    title: params.title,
    message: params.message,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
  });

  // Non-blocking optional WhatsApp dispatch
  if (env.WHATSAPP_ENABLED && env.WHATSAPP_API_URL && env.WHATSAPP_ACCESS_TOKEN && params.whatsappTargetPhone) {
    try {
      const settings = await Settings.findOne({ key: 'GLOBAL' }).lean();
      if (settings?.whatsappNotificationsEnabled) {
        await fetch(env.WHATSAPP_API_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: params.whatsappTargetPhone.replace(/[^0-9]/g, ''),
            type: 'text',
            text: { body: `${params.title}\n${params.message}` },
          }),
        });
      }
    } catch (err) {
      console.warn('[WhatsApp Notification Skipped]', (err as Error).message);
    }
  }
}

export function buildManualWhatsAppLink(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
