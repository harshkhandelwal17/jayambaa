"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppError = void 0;
exports.isMongoDuplicateError = isMongoDuplicateError;
class AppError extends Error {
    statusCode;
    code;
    details;
    constructor(message, statusCode = 400, code = 'BAD_REQUEST', details) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
        Object.setPrototypeOf(this, AppError.prototype);
    }
}
exports.AppError = AppError;
function isMongoDuplicateError(err) {
    return Boolean(err && typeof err === 'object' && 'code' in err && err.code === 11000);
}
//# sourceMappingURL=errors.js.map