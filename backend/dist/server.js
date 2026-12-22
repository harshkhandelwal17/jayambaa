"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = void 0;
const db_1 = require("./config/db");
const env_1 = require("./config/env");
const app_1 = require("./app");
var index_1 = require("./index");
Object.defineProperty(exports, "default", { enumerable: true, get: function () { return __importDefault(index_1).default; } });
async function bootstrap() {
    await (0, db_1.connectDB)();
    const app = (0, app_1.createApp)();
    app.listen(env_1.env.PORT, () => {
        console.log(`[Amba Plastolite API] Running on port ${env_1.env.PORT} (${env_1.env.NODE_ENV})`);
    });
}
if (!process.env.VERCEL) {
    bootstrap().catch((err) => {
        console.error('Failed to start server:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=server.js.map