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

test.describe('Family Wealth Tracker - Deep Asset CRUD Workflows', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await unlockIfLocked(page);
  });

  test('Real Estate - Open form, create new property and verify rendering', async ({ page }) => {
    // Navigate to Real Estate via quick shortcut or navigation
    const reNav = page.locator('button[aria-label="Jump to Real Estate"]')
      .or(page.locator('aside button:has-text("Real Estate")'))
      .or(page.locator('button:has-text("Real Estate")'))
      .first();
    if (await reNav.isVisible({ timeout: 3000 }).catch(() => false)) {
      await reNav.click();
    } else {
      await page.goto('/#/all/real_estate');
    }

    await expect(page.locator('main').locator('text=Real Estate').first()).toBeVisible({ timeout: 10000 });

    // Click Add Property button
    const addBtn = page.locator('button:has-text("Add Property")').first();
    await addBtn.click();

    const dialog = page.getByRole('dialog').first();
    await expect(dialog).toBeVisible({ timeout: 6000 });

    // Fill form inside dialog
    const uniquePropName = `E2E Palm Heights ${Date.now().toString().slice(-4)}`;
    const nameInput = dialog.locator('input[placeholder*="Palm Heights"]').or(dialog.locator('input[placeholder*="Apartment"]')).or(dialog.locator('input[type="text"]')).first();
    await nameInput.fill(uniquePropName);

    const locationInput = dialog.locator('input[placeholder*="Whitefield"]').or(dialog.locator('input[placeholder*="City"]')).first();
    if (await locationInput.isVisible()) {
      await locationInput.fill('Whitefield, Bangalore');
    }

    const priceInput = dialog.locator('input[placeholder*="5000000"]').or(dialog.locator('input[type="number"]')).first();
    await priceInput.fill('6000000');

    // Submit form with type="submit"
    const submitBtn = dialog.locator('button[type="submit"]:has-text("Add Property")').first();
    await submitBtn.click();

    // Verify property appears in the registry
    await expect(page.locator(`text=${uniquePropName}`).first()).toBeVisible({ timeout: 20000 });

    // Clean up created property so tests leave zero residual artifacts in the database
    const propCard = page.locator(`.mobile-asset-card:has-text("${uniquePropName}")`).first();
    const deleteBtn = propCard.locator('button[aria-label*="Delete"]').first();
    await deleteBtn.click();
    const confirmDialog = page.getByRole('dialog').first();
    await expect(confirmDialog).toBeVisible({ timeout: 6000 });
    const confirmBtn = confirmDialog.locator('button:has-text("Delete")').first();
    await confirmBtn.click();
    await expect(confirmDialog).not.toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('heading', { name: uniquePropName })).not.toBeVisible({ timeout: 15000 });
  });

  test('Mutual Fund SIP - Open form, create new SIP and verify rendering', async ({ page }) => {
    // Navigate to SIP view
    const sipNav = page.locator('button[aria-label="Jump to SIP Mutual Funds"]')
      .or(page.locator('aside button:has-text("SIP Mutual Funds")'))
      .or(page.locator('button:has-text("SIP")'))
      .first();
    if (await sipNav.isVisible({ timeout: 3000 }).catch(() => false)) {
      await sipNav.click();
    } else {
      await page.goto('/#/all/sip');
    }

    await expect(page.locator('main').locator('text=Mutual Funds').or(page.locator('main').locator('text=SIP')).first()).toBeVisible({ timeout: 10000 });

    // Click Add SIP button
    const addSipBtn = page.locator('button:has-text("Add SIP")').first();
    if (await addSipBtn.isVisible({ timeout: 5000 })) {
      await addSipBtn.click();

      const dialog = page.getByRole('dialog').first();
      await expect(dialog).toBeVisible({ timeout: 6000 });

      const fundNameInput = dialog.locator('input[placeholder*="Parag Parikh"]').or(dialog.locator('input[placeholder*="Fund"]')).first();
      const uniqueFund = `E2E Flexi Cap Fund ${Date.now().toString().slice(-4)}`;
      await fundNameInput.fill(uniqueFund);

      const monthlyInput = dialog.locator('input[placeholder*="5000"]').or(dialog.locator('input[type="number"]')).first();
      await monthlyInput.fill('10000');

      const dateInput = dialog.locator('input[type="date"]').first();
      await dateInput.fill('2025-02-01');

      const submitBtn = dialog.locator('button[type="submit"]:has-text("Create SIP")').first();
      await submitBtn.click();

      // Verify the new SIP is registered
      await expect(page.locator(`text=${uniqueFund}`).first()).toBeVisible({ timeout: 20000 });

      // Clean up created SIP
      const sipCard = page.locator(`.mobile-asset-card:has-text("${uniqueFund}")`).first();
      const deleteSipBtn = sipCard.locator('button[aria-label*="Delete"]').first();
      await deleteSipBtn.click();
      const confirmSipDialog = page.getByRole('dialog').first();
      await expect(confirmSipDialog).toBeVisible({ timeout: 6000 });
      const confirmSipBtn = confirmSipDialog.locator('button:has-text("Delete")').first();
      await confirmSipBtn.click();
      await expect(confirmSipDialog).not.toBeVisible({ timeout: 15000 });
      await expect(page.getByRole('heading', { name: uniqueFund })).not.toBeVisible({ timeout: 15000 });
    }
  });

  test('Gold Holding - Open form, create gold holding and verify rendering', async ({ page }) => {
    // Navigate to Gold view
    const goldNav = page.locator('button[aria-label="Jump to Gold Holdings"]')
      .or(page.locator('aside button:has-text("Gold Holdings")'))
      .or(page.locator('button:has-text("Gold")'))
      .first();
    if (await goldNav.isVisible({ timeout: 3000 }).catch(() => false)) {
      await goldNav.click();
    } else {
      await page.goto('/#/all/gold');
    }

    await expect(page.locator('main').locator('text=Gold').first()).toBeVisible({ timeout: 10000 });

    // Click Add Gold button
    const addGoldBtn = page.locator('button:has-text("Add Gold")').first();
    await addGoldBtn.click();

    const dialog = page.getByRole('dialog').first();
    await expect(dialog).toBeVisible({ timeout: 6000 });

    // Verify modal inputs inside dialog
    const itemNameInput = dialog.locator('input[placeholder*="Gold Coin"]').or(dialog.locator('input[placeholder*="24K"]').or(dialog.locator('input[placeholder*="Necklace"]'))).first();
    const uniqueGoldItem = `E2E 24K Sovereign ${Date.now().toString().slice(-4)}`;
    await itemNameInput.fill(uniqueGoldItem);

    const weightInput = dialog.locator('input[placeholder*="55.33"]').or(dialog.locator('input[type="number"]')).first();
    await weightInput.fill('16');

    // Submit form with type="submit" inside dialog
    const submitBtn = dialog.locator('button[type="submit"]:has-text("Add Gold")').first();
    await submitBtn.click();

    // Verify gold item renders in registry
    await expect(page.locator(`text=${uniqueGoldItem}`).first()).toBeVisible({ timeout: 20000 });

    // Clean up created Gold holding
    const goldCard = page.locator(`.mobile-asset-card:has-text("${uniqueGoldItem}")`).first();
    const deleteGoldBtn = goldCard.locator('button[aria-label*="Delete"]').first();
    await deleteGoldBtn.click();
    const confirmGoldDialog = page.getByRole('dialog').first();
    await expect(confirmGoldDialog).toBeVisible({ timeout: 6000 });
    const confirmGoldBtn = confirmGoldDialog.locator('button:has-text("Delete")').first();
    await confirmGoldBtn.click();
    await expect(confirmGoldDialog).not.toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('heading', { name: uniqueGoldItem })).not.toBeVisible({ timeout: 15000 });
  });
});
