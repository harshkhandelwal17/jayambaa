"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openApiDocument = void 0;
const express_1 = require("express");
const router = (0, express_1.Router)();
exports.openApiDocument = {
    openapi: '3.0.3',
    info: {
        title: 'Amba Plastolite B2B Ordering & Production API',
        version: '1.0.0',
        description: 'Versioned REST API for Customer Ordering, Admin Order/Catalogue Management, and Production Job Control.',
    },
    servers: [{ url: '/api/v1' }],
    paths: {
        '/auth/login': { post: { summary: 'Authenticate user via mobile, customer ID, or email + password' } },
        '/auth/refresh': { post: { summary: 'Rotate refresh token and renew HTTP-only access cookie' } },
        '/auth/logout': { post: { summary: 'Revoke current refresh session and clear cookies' } },
        '/auth/me': { get: { summary: 'Get active authenticated user & customer profile' } },
        '/catalogue/public-config': { get: { summary: 'Get branding colours and company metadata' } },
        '/catalogue/categories': { get: { summary: 'List active dynamic product categories' } },
        '/catalogue/products': { get: { summary: 'List accessible products with search, category filter & sort' } },
        '/catalogue/products/{slug}': { get: { summary: 'Get product configuration specification and compatibility' } },
        '/catalogue/validate-config': { post: { summary: 'Authoritative backend validation of variant, cap, accessories & packing' } },
        '/draft': { get: { summary: 'Get persistent server-backed basket draft' }, delete: { summary: 'Clear draft basket' } },
        '/draft/items': { post: { summary: 'Validate & upsert a line item in server draft' } },
        '/orders': { get: { summary: 'List customer order history' }, post: { summary: 'Submit order with Idempotency-Key' } },
        '/orders/{id}/repeat': { post: { summary: 'Revalidate and load previous order into draft basket' } },
        '/orders/{id}/pdf': { get: { summary: 'Download A4 Customer Receipt or Confirmed Order PDF' } },
        '/templates': { get: { summary: 'List saved order templates and favorites' }, post: { summary: 'Save template/favorite' } },
        '/admin/dashboard': { get: { summary: 'Admin live KPI metrics and recent activity' } },
        '/admin/orders': { get: { summary: 'Admin order queue with search/filter' }, post: { summary: 'Create telephone order for customer' } },
        '/admin/orders/{id}': { get: { summary: 'Get order + revision history + WhatsApp link' }, put: { summary: 'Edit order with optimistic concurrency & revision snapshot' } },
        '/admin/orders/{id}/status': { post: { summary: 'Advance order state machine & release to production' } },
        '/admin/orders/{id}/pdf': { get: { summary: 'Generate Receipt, Confirmed Order, or Production Job Sheet PDF' } },
        '/admin/customers': { get: { summary: 'Search/list customer master' }, post: { summary: 'Create customer account' } },
        '/admin/products': { get: { summary: 'Admin product master' }, post: { summary: 'Create dynamic product' } },
        '/admin/media/upload': { post: { summary: 'Upload optimized WebP image to Cloudinary or local store' } },
        '/admin/reports': { get: { summary: 'Operational demand, customer, cap, accessory & production reports' } },
        '/production/jobs': { get: { summary: 'List released production jobs' } },
        '/production/jobs/consolidated': { get: { summary: 'Consolidated manufacturing quantities by model/capacity/colour/cap' } },
        '/production/jobs/{id}/acknowledge': { post: { summary: 'Acknowledge initial or revised production job sheet' } },
        '/production/jobs/{id}/progress': { patch: { summary: 'Update completed quantities and job status' } },
    },
};
router.get('/openapi.json', (_req, res) => {
    res.json(exports.openApiDocument);
});
router.get('/docs', (_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.send(`<!doctype html>
<html>
<head>
  <title>Amba Plastolite API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>SwaggerUIBundle({ url: '/api/v1/openapi.json', dom_id: '#swagger-ui' });</script>
</body>
</html>`);
});
exports.default = router;
//# sourceMappingURL=openApiSpec.js.map