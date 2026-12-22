"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOrCreateVapidKeys = getOrCreateVapidKeys;
exports.createNotification = createNotification;
exports.buildManualWhatsAppLink = buildManualWhatsAppLink;
const Notification_1 = require("../models/Notification");
const PushSubscription_1 = require("../models/PushSubscription");
const Settings_1 = require("../models/Settings");
const env_1 = require("../config/env");
let cachedWebPush = null;
async function getWebPush() {
    if (cachedWebPush)
        return cachedWebPush;
    // Preserve native ESM dynamic import() even when TypeScript compiles to CommonJS
    const dynamicImport = new Function('specifier', 'return import(specifier)');
    const mod = await dynamicImport('web-push');
    cachedWebPush = (mod.default || mod);
    return cachedWebPush;
}
let cachedVapid = null;
async function getOrCreateVapidKeys() {
    if (cachedVapid)
        return cachedVapid;
    let settings = await Settings_1.Settings.findOne({ key: 'GLOBAL' });
    if (!settings) {
        settings = await Settings_1.Settings.create({ key: 'GLOBAL' });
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
async function dispatchWebPush(params) {
    if (env_1.env.NODE_ENV === 'test')
        return;
    try {
        const filter = { role: params.targetRole };
        if (params.targetRole === 'CUSTOMER' && params.customerId) {
            filter.customerId = params.customerId;
        }
        const subs = await PushSubscription_1.PushSubscription.find(filter).lean();
        if (!subs.length)
            return;
        const webpush = await getWebPush();
        const vapid = await getOrCreateVapidKeys();
        webpush.setVapidDetails('mailto:ambaplasto@gmail.com', vapid.publicKey, vapid.privateKey);
        const targetUrl = params.targetRole === 'ADMIN'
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
        await Promise.all(subs.map(async (sub) => {
            try {
                await webpush.sendNotification({
                    endpoint: sub.endpoint,
                    keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
                }, payload);
            }
            catch (err) {
                const status = err?.statusCode;
                if (status === 404 || status === 410) {
                    await PushSubscription_1.PushSubscription.deleteOne({ _id: sub._id }).catch(() => undefined);
                }
            }
        }));
    }
    catch (err) {
        console.warn('[WebPush Skipped]', err.message);
    }
}
async function createNotification(params) {
    await Notification_1.Notification.create({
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
    if (env_1.env.WHATSAPP_ENABLED && env_1.env.WHATSAPP_API_URL && env_1.env.WHATSAPP_ACCESS_TOKEN && params.whatsappTargetPhone) {
        try {
            const settings = await Settings_1.Settings.findOne({ key: 'GLOBAL' }).lean();
            if (settings?.whatsappNotificationsEnabled) {
                await fetch(env_1.env.WHATSAPP_API_URL, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${env_1.env.WHATSAPP_ACCESS_TOKEN}`,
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
        }
        catch (err) {
            console.warn('[WhatsApp Notification Skipped]', err.message);
        }
    }
}
function buildManualWhatsAppLink(phone, text) {
    const digits = phone.replace(/[^0-9]/g, '');
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
//# sourceMappingURL=notificationService.js.map