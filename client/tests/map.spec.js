import { test, expect } from '@playwright/test';

test.describe('Nearest Boarding Finder Map', () => {
  const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5173';

  test('should render the Leaflet map container on load', async ({ page }) => {
    await page.goto(baseURL);
    
    // Check if the Live Map panel title is present
    await expect(page.locator('text=Algorithm Spatial View')).toBeVisible();

    // Check if Leaflet map container renders properly
    const mapContainer = page.locator('.leaflet-container');
    await expect(mapContainer).toBeVisible();
  });

  test('runs a full demo search and renders proof markers', async ({ page }) => {
    await page.goto(baseURL);

    await page.getByLabel('Destination station').fill('Ernakulam');
    await page.getByRole('button', { name: 'ERNAKULAM JN ERS - Unknown' }).click();

    await page.getByLabel('Start station').fill('Delhi');
    await page.getByRole('button', { name: /NEW DELHI/ }).click();

    await page.getByLabel('Data source').selectOption('demo');
    await page.getByLabel('Delay between live calls').fill('0');
    await page.getByRole('button', { name: /Scan nearest first/ }).click();

    await expect(page.getByText(/Nearest confirmed practical station/i)).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('heading', { name: 'AGRA CANTT' })).toBeVisible();

    await expect.poll(async () => page.locator('.leaflet-interactive').count()).toBeGreaterThan(2);
  });
});
