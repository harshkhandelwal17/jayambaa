# Deployment, Environment & Backup Guide

## 1. Environments
Maintain separate `.env` configurations for **development**, **staging**, and **production**. Never commit `.env` files, database dumps, or API secrets.

### Required Backend Environment Variables (`backend/.env`)
- `NODE_ENV`: `development` | `staging` | `production`
- `PORT`: `5000`
- `APP_ORIGIN`: Frontend origin (e.g., `https://orders.ambaplastolite.com`)
- `MONGODB_URI`: MongoDB connection URI
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`: Minimum 32-character random secrets
- `COOKIE_SECURE`: `true` in staging/production over HTTPS
- `MEDIA_PROVIDER`: `cloudinary` (recommended) or `local`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`

## 2. Local Development Run
1. Start MongoDB (`mongod --dbpath <path>`).
2. Copy `backend/.env.example` to `backend/.env`.
3. Import catalogue & seed initial accounts:
   ```bash
   npm --prefix backend run seed
   ```
4. Start backend & frontend:
   ```bash
   npm --prefix backend run dev
   npm --prefix frontend run dev
   ```

## 3. Docker Production Deployment
```bash
cp backend/.env.example backend/.env
# Fill production secrets and Cloudinary credentials in backend/.env
docker compose up -d --build
docker compose exec backend node dist/scripts/seed.js
```

## 4. MongoDB Backup & Recovery Procedures
### Automated Daily Backup
Run daily via cron at 02:00 AM:
```bash
mongodump --uri="$MONGODB_URI" --archive=/backups/amba_$(date +%F).gz --gzip
```
Retain 30 days of encrypted archives in off-site S3/cloud storage.

### Recovery / Restore
```bash
mongorestore --uri="$MONGODB_URI" --archive=/backups/amba_YYYY-MM-DD.gz --gzip --drop
```
Verify collections (`orders`, `orderrevisions`, `customers`, `products`, `counters`) and run smoke health check `GET /api/v1/health`.
