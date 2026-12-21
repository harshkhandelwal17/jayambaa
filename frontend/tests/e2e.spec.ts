import { test, expect } from '@playwright/test';

const RESPONSIVE_WIDTHS = [320, 360, 375, 390, 412, 430, 768, 1024, 1280, 1440];

test.describe('Amba Plastolite End-to-End Critical Workflows', () => {
  test('customer login, Hindi/English toggle, configure, place order, repeat order & mobile responsiveness', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page.getByText('Business Partner Login')).toBeVisible();

    // Language toggle EN -> HI -> EN
    await page.getByRole('button', { name: /हिंदी/i }).click();
    await expect(page.getByText('बिज़नेस पार्टनर लॉगिन')).toBeVisible();
    await page.getByRole('button', { name: /EN/i }).click();

    // Login as Customer CUST-0001
    await page.getByLabel(/Mobile Number or Customer ID/i).fill('CUST-0001');
    await page.getByLabel(/Password/i).fill('Customer@123');
    await page.getByRole('button', { name: 'Login' }).click();

    await expect(page).toHaveURL(/\/products/);
    await expect(page.getByText('Flair Regular', { exact: true }).first()).toBeVisible();

    // Persistent session across reload
    await page.reload();
    await expect(page).toHaveURL(/\/products/);

    // Responsive layout check across mobile, tablet, laptop, and desktop widths (320..1440)
    for (const width of RESPONSIVE_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth > window.innerWidth ||
          document.body.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow detected at width ${width}px`).toBe(false);
    }

    // Verify Product Config on Laptop (1280x800) AND Mobile (390x844)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByText('Flair Regular', { exact: true }).first().click();
    await expect(page).toHaveURL(/\/products\/flair-regular/);

    const laptopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(laptopOverflow).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    const configOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(configOverflow).toBe(false);

    // Select 500 ml + tap Dark Blue cap colour and go directly to Order Basket via 1-tap "Add & Order"
    await page.getByRole('button', { name: /500 ml/i }).click();
    await page.getByRole('button', { name: /Dark Blue/i }).first().click();
    await page.getByRole('button', { name: /Add & Order/i }).click();

    await expect(page).toHaveURL(/\/order/);
    await expect(page.getByRole('heading', { name: 'Order Basket' })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await page.getByRole('button', { name: 'Place Order', exact: true }).click();

    await expect(page.getByText('Order Received Successfully')).toBeVisible();

    // Repeat Last Order from Catalogue
    await page.getByRole('link', { name: /Back to Product Catalogue/i }).click();
    await page.getByRole('button', { name: /Repeat last/i }).click();
    await page.getByRole('button', { name: /Replace basket/i }).click();
    await expect(page).toHaveURL(/\/order/);
    await expect(page.getByText('Flair Regular')).toBeVisible();
  });

  test('admin confirm & release to production -> production acknowledge & complete', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/Mobile Number or Customer ID/i).fill('admin');
    await page.getByLabel(/Password/i).fill('AmbaAdmin@2026');
    await page.getByRole('button', { name: 'Login' }).click();

    await expect(page).toHaveURL(/\/admin\/dashboard/);
    await page.getByRole('link', { name: /Orders Queue/i }).click();
    await expect(page).toHaveURL(/\/admin\/orders/);

    // Open first order -> 1-step Confirm & Send to Plant
    await page.getByRole('link', { name: /View \/ Edit/i }).first().click();
    await page.getByRole('button', { name: /Confirm & Send to Plant/i }).click();
    await expect(page.getByText('Released to Production').first()).toBeVisible();

    // Also verify Admin Direct Telephone Order creation -> immediate release
    await page.goto('/admin/orders/new');
    await page.locator('select').first().selectOption({ index: 1 });
    await page.getByRole('button', { name: /Confirm & Release to Production/i }).click();
    await expect(page.getByText('Released to Production').first()).toBeVisible();

    // Logout and login as Production staff
    await page.getByRole('button', { name: /Logout/i }).click();
    await page.getByLabel(/Mobile Number or Customer ID/i).fill('production');
    await page.getByLabel(/Password/i).fill('AmbaProd@2026');
    await page.getByRole('button', { name: 'Login' }).click();

    await expect(page).toHaveURL(/\/production\/orders/);
    await page.getByRole('link', { name: /Open Job/i }).first().click();
    await page.getByRole('button', { name: /Acknowledge Instructions/i }).click();
    await page.getByRole('button', { name: /Mark Production Complete/i }).click();
    await expect(page.getByText('Completed').first()).toBeVisible();
  });
});
