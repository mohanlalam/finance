import { test, expect, Page } from '@playwright/test';

async function unlockIfLocked(page: Page) {
  const pinHeading = page.getByRole('heading', { name: 'Enter Passcode' });
  if (await pinHeading.isVisible({ timeout: 4000 }).catch(() => false)) {
    const pin = process.env.E2E_APP_PIN || process.env.VITE_APP_PIN || '3463';
    await page.keyboard.type(pin);
    await expect(pinHeading).not.toBeVisible({ timeout: 15000 });
  }
  await expect(
    page.getByRole('button', { name: /Import\/Export/i }).or(page.getByText('Family Net Worth')).first()
  ).toBeVisible({ timeout: 25000 });
}

test.describe('Family Wealth Tracker - Smoke & E2E Workflows', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await unlockIfLocked(page);
  });

  test('Security Gate - PIN unlock with configured PIN', async ({ page }) => {
    await expect(page.locator('header')).toBeVisible();
  });

  test('Navigation - Switch family member tabs and asset classes', async ({ page }) => {
    // Switch between family member buttons (DesktopSidebar) or tabs (mobile FamilyTabBar)
    const rammohanTab = page
      .getByRole('tab', { name: /Rammohan/i })
      .or(page.locator('nav[aria-label="Sidebar navigation"] button:has-text("Rammohan")'))
      .first();
    await expect(rammohanTab).toBeVisible();
    await rammohanTab.click();
    await expect(rammohanTab).toHaveAttribute('aria-current', 'page');
    const rammohanUrl = page.url();
    expect(rammohanUrl).not.toContain('/all/');

    const padmavathiTab = page
      .getByRole('tab', { name: /Padmavathi/i })
      .or(page.locator('nav[aria-label="Sidebar navigation"] button:has-text("Padmavathi")'))
      .first();
    await expect(padmavathiTab).toBeVisible();
    await padmavathiTab.click();
    await expect(padmavathiTab).toHaveAttribute('aria-current', 'page');
    const padmavathiUrl = page.url();
    expect(padmavathiUrl).not.toBe(rammohanUrl);

    const saiLaxmiTab = page
      .getByRole('tab', { name: /Sai Laxmi/i })
      .or(page.locator('nav[aria-label="Sidebar navigation"] button:has-text("Sai Laxmi")'))
      .first();
    await expect(saiLaxmiTab).toBeVisible();
    await saiLaxmiTab.click();
    await expect(saiLaxmiTab).toHaveAttribute('aria-current', 'page');
    expect(page.url()).not.toBe(padmavathiUrl);
  });

  test('Asset Registries - Quick Access Shortcuts navigation', async ({ page }) => {
    // Click Fixed Deposits sidebar / nav shortcut
    const fdNav = page.locator('aside, nav').locator('button:has-text("Fixed Deposits")').first();
    await expect(fdNav).toBeVisible();
    await fdNav.click();
    await expect(page.locator('main').locator('text=Fixed Deposits').first()).toBeVisible();

    // Click Gold sidebar / nav shortcut
    const goldNav = page.locator('aside, nav').locator('button:has-text("Gold Holdings")').first();
    await expect(goldNav).toBeVisible();
    await goldNav.click();
    await expect(page.locator('main').locator('text=Gold Holdings').or(page.locator('main').locator('text=Gold')).first()).toBeVisible();
  });

  test('Export & Backup Modal - Open and verify controls', async ({ page }) => {
    const exportBtn = page.locator('button:has-text("Import/Export"), button[title*="Import/Export"]').first();
    await expect(exportBtn).toBeVisible();
    await exportBtn.click();
    await expect(page.locator('text=Full Backup (JSON)').or(page.locator('text=Full Export (CSV)')).first()).toBeVisible();
  });

  test('Smart Import - Open modal and verify dropzone', async ({ page }) => {
    const importBtn = page.locator('button:has-text("Smart AI Import"), button[aria-label*="Smart"]').first();
    await expect(importBtn).toBeVisible();
    await importBtn.click();
    await expect(
      page.getByRole('dialog').locator('text=Smart AI Document Import').or(page.getByRole('dialog').locator('text=Drop')).first()
    ).toBeVisible({ timeout: 10000 });
  });

  test('Offline Resilience - Remains functional when offline', async ({ page, context }) => {
    // Simulate network disconnection
    await context.setOffline(true);

    // Verify UI does not crash and continues rendering
    await expect(page.locator('body')).not.toBeEmpty();
    const familyHeader = page.locator('text=Family Overview').or(page.locator('text=Portfolio Tracker')).first();
    await expect(familyHeader).toBeVisible();

    // Re-enable network
    await context.setOffline(false);
  });
});
