"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitizeBodyMiddleware = sanitizeBodyMiddleware;
exports.validateBody = validateBody;
exports.errorHandler = errorHandler;
const zod_1 = require("zod");
const errors_1 = require("../utils/errors");
const sanitize_1 = require("../utils/sanitize");
function sanitizeBodyMiddleware(req, _res, next) {
    if (req.body && typeof req.body === 'object') {
        req.body = (0, sanitize_1.sanitizeObject)(req.body);
    }
    next();
}
function validateBody(schema) {
    return (req, _res, next) => {
        try {
            req.body = schema.parse(req.body);
            next();
        }
        catch (err) {
            if (err instanceof zod_1.ZodError) {
                return next(new errors_1.AppError('Validation failed', 400, 'VALIDATION_ERROR', err.flatten()));
            }
            next(err);
        }
    };
}
function errorHandler(err, _req, res, _next) {
    if (err instanceof errors_1.AppError) {
        res.status(err.statusCode).json({
            success: false,
            code: err.code,
            message: err.message,
            ...(err.details ? { details: err.details } : {}),
        });
        return;
    }
    if (err instanceof zod_1.ZodError) {
        res.status(400).json({
            success: false,
            code: 'VALIDATION_ERROR',
            message: 'Validation failed',
            details: err.flatten(),
        });
        return;
    }
    if ((0, errors_1.isMongoDuplicateError)(err)) {
        res.status(409).json({
            success: false,
            code: 'DUPLICATE_KEY',
            message: 'A record with this unique identifier already exists',
        });
        return;
    }
    console.error('[API Error]', err);
    res.status(500).json({
        success: false,
        code: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred',
    });
}
//# sourceMappingURL=errorAndValidation.js.map