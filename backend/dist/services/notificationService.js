"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createNotification = createNotification;
exports.buildManualWhatsAppLink = buildManualWhatsAppLink;
const Notification_1 = require("../models/Notification");
const Settings_1 = require("../models/Settings");
const env_1 = require("../config/env");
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