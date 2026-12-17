"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectDB = connectDB;
exports.disconnectDB = disconnectDB;
const mongoose_1 = __importDefault(require("mongoose"));
const env_1 = require("./env");
const globalWithMongo = globalThis;
async function connectDB(uri) {
    mongoose_1.default.set('strictQuery', true);
    if (!uri && mongoose_1.default.connection.readyState === 1) {
        return mongoose_1.default;
    }
    const targetUri = uri || env_1.env.MONGODB_URI;
    if (mongoose_1.default.connection.readyState === 1 && globalWithMongo.__ambaMongoCache?.uri === targetUri) {
        return mongoose_1.default;
    }
    if (!globalWithMongo.__ambaMongoCache || globalWithMongo.__ambaMongoCache.uri !== targetUri) {
        globalWithMongo.__ambaMongoCache = { uri: targetUri, promise: null };
    }
    if (!globalWithMongo.__ambaMongoCache.promise) {
        globalWithMongo.__ambaMongoCache.promise = mongoose_1.default
            .connect(targetUri, {
            bufferCommands: false,
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 10000,
        })
            .catch((err) => {
            if (globalWithMongo.__ambaMongoCache) {
                globalWithMongo.__ambaMongoCache.promise = null;
            }
            throw err;
        });
    }
    return globalWithMongo.__ambaMongoCache.promise;
}
async function disconnectDB() {
    if (globalWithMongo.__ambaMongoCache) {
        globalWithMongo.__ambaMongoCache.promise = null;
    }
    await mongoose_1.default.disconnect();
}
//# sourceMappingURL=db.js.map