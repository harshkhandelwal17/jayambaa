"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeObject = sanitizeObject;
exports.normalizeIndianState = normalizeIndianState;
exports.isMadhyaPradeshState = isMadhyaPradeshState;
exports.formatPaiseToINR = formatPaiseToINR;
/**
 * Recursively strips MongoDB operator keys ($-prefixed or dotted) from plain objects
 * to protect against NoSQL injection while preserving normal payloads.
 */
function sanitizeObject(input) {
    if (Array.isArray(input)) {
        return input.map((item) => sanitizeObject(item));
    }
    if (input && typeof input === 'object' && !(input instanceof Date)) {
        const clean = {};
        for (const [key, value] of Object.entries(input)) {
            if (key.startsWith('$') || key.includes('.')) {
                continue;
            }
            clean[key] = sanitizeObject(value);
        }
        return clean;
    }
    return input;
}
function normalizeIndianState(state) {
    if (!state)
        return '';
    return state.trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');
}
function isMadhyaPradeshState(state) {
    const norm = normalizeIndianState(state);
    return norm === 'madhya pradesh' || norm === 'mp' || norm === 'm p';
}
function formatPaiseToINR(paise) {
    return `₹${(paise / 100).toFixed(2)}`;
}
//# sourceMappingURL=sanitize.js.map