import { expect, test } from '@playwright/test';

const cities = ['toronto', 'brampton', 'mississauga', 'vaughan', 'oakville', 'milton'];

test('public production app serves real forecasts for all six cities and exposes saved showings', async ({ page, request }) => {
  const response = await page.goto('/');
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole('combobox', { name: 'Forecast city' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '7-day forecast' })).toBeVisible();
  for (const city of cities) {
    const weather = await request.get('/api/weather', { params: { city }, timeout: 15_000 });
    expect(weather.ok(), `forecast for ${city}`).toBe(true);
    const data = await weather.json();
    expect(data.city).toBe(city);
    expect(data.days).toHaveLength(7);
    expect(data.freshness).toBe('fresh');
    expect(Number.isFinite(Date.parse(data.fetchedAt))).toBe(true);
  }
  const saved = await request.get('/api/showings');
  expect(saved.ok()).toBe(true);
  expect((await saved.json()).showings).toBeInstanceOf(Array);
});

test('persists a fictional booking on the hosted project', async ({ page }) => {
  test.skip(process.env.HOSTED_TEST_WRITE !== '1', 'Set HOSTED_TEST_WRITE=1 to save fictional data to the public demo.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Plan this showing' }).first().click();
  const address = `${Date.now()} Fictional Test Avenue`;
  await page.getByLabel('Property address').fill(address);
  await page.getByLabel('Agent name').fill('Hosted Smoke Test');
  await page.getByRole('button', { name: 'Save showing' }).click();
  await expect(page.getByText(address, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(address, { exact: true })).toBeVisible();
});
