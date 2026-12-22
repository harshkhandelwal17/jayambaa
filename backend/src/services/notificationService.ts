import mongoose from 'mongoose';
import type webpushTypes from 'web-push';
import { Notification } from '../models/Notification';
import { PushSubscription } from '../models/PushSubscription';
import { Settings } from '../models/Settings';
import { env } from '../config/env';

let cachedWebPush: typeof webpushTypes | null = null;
async function getWebPush(): Promise<typeof webpushTypes> {
  if (cachedWebPush) return cachedWebPush;
  // Preserve native ESM dynamic import() even when TypeScript compiles to CommonJS
  const dynamicImport = new Function('specifier', 'return import(specifier)') as (
    specifier: string
  ) => Promise<{ default?: typeof webpushTypes } & typeof webpushTypes>;
  const mod = await dynamicImport('web-push');
  cachedWebPush = (mod.default || mod) as typeof webpushTypes;
  return cachedWebPush;
}

let cachedVapid: { publicKey: string; privateKey: string } | null = null;

export async function getOrCreateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  if (cachedVapid) return cachedVapid;

  let settings = await Settings.findOne({ key: 'GLOBAL' });
  if (!settings) {
    settings = await Settings.create({ key: 'GLOBAL' });
  }

  if (settings.vapidPublicKey && settings.vapidPrivateKey) {
    cachedVapid = { publicKey: settings.vapidPublicKey, privateKey: settings.vapidPrivateKey };
    return cachedVapid;
  }

  const webpush = await getWebPush();
  const keys = webpush.generateVAPIDKeys();
  settings.vapidPublicKey = keys.publicKey;
  settings.vapidPrivateKey = keys.privateKey;
  await settings.save();
  cachedVapid = keys;
  return keys;
}

async function dispatchWebPush(params: {
  targetRole: 'ADMIN' | 'PRODUCTION' | 'CUSTOMER';
  customerId?: mongoose.Types.ObjectId;
  type: string;
  title: string;
  message: string;
  orderId?: mongoose.Types.ObjectId;
  orderNumber?: string;
}): Promise<void> {
  if (env.NODE_ENV === 'test') return;
  try {
    const filter: Record<string, unknown> = { role: params.targetRole };
    if (params.targetRole === 'CUSTOMER' && params.customerId) {
      filter.customerId = params.customerId;
    }
    const subs = await PushSubscription.find(filter).lean();
    if (!subs.length) return;

    const webpush = await getWebPush();
    const vapid = await getOrCreateVapidKeys();
    webpush.setVapidDetails('mailto:ambaplasto@gmail.com', vapid.publicKey, vapid.privateKey);

    const targetUrl =
      params.targetRole === 'ADMIN'
        ? params.orderId
          ? `/admin/orders/${params.orderId.toString()}`
          : '/admin/orders'
        : params.targetRole === 'PRODUCTION'
        ? '/production/orders'
        : params.orderId
        ? `/orders/${params.orderId.toString()}`
        : '/orders';

    const payload = JSON.stringify({
      title: params.title,
      body: params.message,
      url: targetUrl,
      orderNumber: params.orderNumber,
      type: params.type,
    });

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
            },
            payload
          );
        } catch (err: unknown) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            await PushSubscription.deleteOne({ _id: sub._id }).catch(() => undefined);
          }
        }
      })
    );
  } catch (err) {
    console.warn('[WebPush Skipped]', (err as Error).message);
  }
}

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

  // Non-blocking background OS Web Push
  void dispatchWebPush(params);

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
