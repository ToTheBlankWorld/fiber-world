import { expect, test } from '@playwright/test';

test.describe('Open Fiber Atlas E2E', () => {
  test('desktop load, route picker, inspector, scenarios, isolated state, and keyboard', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // Loading screen finishes and globe canvas appears
    await expect(page.locator('.loading-screen')).toBeHidden({ timeout: 15000 });
    await expect(page.locator('.atlas-canvas-wrap canvas')).toBeVisible();

    // Default LON -> TYO route & telemetry
    await expect(page.getByRole('button', { name: 'Origin: London (LON)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Destination: Tokyo (TYO)' })).toBeVisible();
    await expect(page.locator('.telemetry-hero__meta')).toContainText(/20\d\.\d ms RTT/);
    await expect(page.locator('.telemetry-hero__meta')).toContainText(/19,\d{3} km/);

    // Wait for 2.1s opening animation + comet pulse launch
    await page.waitForTimeout(2300);
    await page.screenshot({ path: 'screenshots/desktop-default.png' });

    // Open origin picker, search "frank", select Frankfurt
    await page.getByRole('button', { name: 'Origin: London (LON)' }).click();
    const searchInput = page.getByRole('combobox');
    await searchInput.fill('frank');
    await page.getByRole('option', { name: /Frankfurt/ }).click();
    await expect(page.getByRole('button', { name: 'Origin: Frankfurt (FRA)' })).toBeVisible();

    // Quick preset NYC -> SIN
    await page.getByRole('button', { name: 'Origin: Frankfurt (FRA)' }).click();
    await page.getByRole('button', { name: 'NYC → SIN' }).click();
    await expect(page.getByRole('button', { name: 'Origin: New York (NYC)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Destination: Singapore (SIN)' })).toBeVisible();

    // Switch back to LON -> TYO via preset
    await page.getByRole('button', { name: 'Origin: New York (NYC)' }).click();
    await page.getByRole('button', { name: 'LON → TYO' }).click();
    await expect(page.locator('.telemetry-hero__meta')).toContainText(/20\d\.\d ms RTT/);

    // Hovering a severable hop row in Traceroute highlights without opening inspector; clicking opens it
    const severableRow = page.locator('.traceroute .tree-row button.tree-row__main:not(:disabled)').first();
    await severableRow.hover();
    await page.waitForTimeout(160);
    await expect(page.locator('.cable-inspector')).toHaveCount(0);

    await severableRow.click();
    const inspector = page.locator('.cable-inspector');
    await expect(inspector).toBeVisible();
    await expect(inspector).toContainText('Length');
    await expect(inspector).toContainText('One-way');
    await expect(inspector).toContainText('Global scale');
    await page.waitForFunction(() => {
      const el = document.querySelector('.cable-inspector__card');
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.opacity === '1' && (cs.filter === 'none' || cs.filter === 'blur(0px)');
    });
    await page.waitForTimeout(750);
    await page.screenshot({ path: 'screenshots/desktop-inspector.png' });

    // Sever cable from inspector -> reroute chip appears -> repair cable -> chip disappears
    await inspector.getByRole('button', { name: 'Sever Cable' }).click();
    await expect(page.locator('.telemetry-chips')).toContainText('Restore all (1)');
    await inspector.getByRole('button', { name: 'Repair Cable' }).click();
    await expect(page.locator('.telemetry-chips')).toHaveCount(0);
    await inspector.getByRole('button', { name: 'Close cable inspector' }).click();

    // Open outage scenarios & apply Red Sea Cut
    await page.getByRole('button', { name: /Outage scenarios/i }).click();
    await page.getByRole('button', { name: /Red Sea Cut/i }).click();
    await expect(page.locator('.telemetry-chips')).toContainText('Rerouted');
    await expect(page.locator('.telemetry-chips')).toContainText(/Restore all \(\d+\)/);
    await expect(page.locator('.stat-cell__delta').first()).toBeVisible();
    await page.waitForTimeout(260);

    await page.screenshot({ path: 'screenshots/desktop-red-sea-active.png' });

    // Apply Transatlantic Blackout too -> isolated "No viable path"
    await page.getByRole('button', { name: /Transatlantic Blackout/i }).click();
    await expect(page.locator('.telemetry-hero')).toContainText('No viable path');

    // Restore all
    await page.getByRole('button', { name: /Restore all/i }).click();
    await expect(page.locator('.telemetry-hero__meta')).toContainText(/20\d\.\d ms RTT/);

    // Keyboard: focus origin, open, ArrowDown, Enter, Esc closes
    const originBtn = page.getByRole('button', { name: 'Origin: London (LON)' });
    await originBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('combobox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('combobox')).toHaveCount(0);
    await expect(originBtn).toBeFocused();

    expect(errors).toEqual([]);
  });

  test('mobile 390x844 layout, bottom sheet, tabs, and no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('.loading-screen')).toBeHidden({ timeout: 15000 });
    await page.waitForTimeout(2300);

    await expect(page.locator('.mobile-sheet')).toBeVisible();
    await expect(page.locator('.wordmark')).toBeHidden();

    // Check no horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await page.screenshot({ path: 'screenshots/mobile-collapsed.png' });

    // Expand bottom sheet and switch tabs
    await page.getByRole('button', { name: 'Expand details' }).click();
    await expect(page.locator('.mobile-sheet')).toHaveClass(/is-expanded/);
    await expect(page.getByRole('tab', { name: 'Route' })).toBeVisible();
    await page.waitForTimeout(420);
    await page.screenshot({ path: 'screenshots/mobile-expanded.png' });

    await page.getByRole('tab', { name: /Network/i }).click();
    await expect(page.getByRole('button', { name: /Red Sea Cut/i })).toBeVisible();
  });

  test('respects prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('.loading-screen')).toBeHidden({ timeout: 15000 });
    await expect(page.locator('.telemetry-hero__meta')).toContainText(/20\d\.\d ms RTT/);
  });
});
