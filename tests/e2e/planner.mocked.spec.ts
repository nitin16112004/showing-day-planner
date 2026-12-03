import { expect, test, type Page } from '@playwright/test';
import { addCalendarDays, torontoDate } from '../../src/lib/timezone';
import type { WeatherResponse, SlotRecommendation } from '../../src/lib/types';

function forecast(city: WeatherResponse['city']): WeatherResponse {
  const today = torontoDate(new Date());
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = addCalendarDays(today, index);
    const bestSlot: SlotRecommendation | null = index === 0 ? null : {
      date,
      start: '10:00',
      end: '12:00',
      score: 100,
      suitability: 'recommended',
      weather: { temperature: 18, precipitationProbability: 5, precipitation: 0, snowfall: 0, windGust: 12, weatherCode: 0 },
      reason: `Dry, comfortable conditions for ${city}.`,
    };
    return { date, minTemperature: 15, maxTemperature: 20, precipitationProbability: 5, windSpeed: 7, windGust: 12, snowfall: 0, weatherCode: 0, bestSlot };
  });
  const slots = days.flatMap(({ bestSlot }) => bestSlot ? [bestSlot] : []);
  return { city, days, rankedDays: days.slice(1), slots, bestSlot: slots[0], fetchedAt: new Date().toISOString(), freshness: 'fresh' };
}

const weatherPath = (url: URL) => url.pathname === '/api/weather';
const savedPath = (url: URL) => url.pathname === '/api/showings';

async function mockShowings(page: Page) {
  const showings: unknown[] = [];
  await page.route(savedPath, async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { showings } });
      return;
    }

    const input = route.request().postDataJSON();
    const response = forecast(input.cityId);
    const slot = response.slots.find(({ date, start }) => date === input.date && start === input.slotStart);
    if (!slot) {
      await route.fulfill({ status: 422, json: { error: { message: 'Select a showing slot with a forecast.' } } });
      return;
    }

    const snapshot = { forecast: slot, fetchedAt: response.fetchedAt, freshness: 'fresh' };
    const showing = {
      id: input.requestId, cityId: input.cityId, propertyAddress: input.propertyAddress, agentName: input.agentName,
      date: input.date, slotStart: slot.start, slotEnd: slot.end, createdAt: response.fetchedAt,
      booked: snapshot, current: snapshot, status: 'unchanged',
    };
    showings.push(showing);
    await route.fulfill({ status: 201, json: { showing } });
  });
}

async function mockForecast(page: Page) {
  await page.route(weatherPath, (route) => {
    const city = new URL(route.request().url()).searchParams.get('city') as WeatherResponse['city'];
    return route.fulfill({ json: forecast(city) });
  });
}

test('displays the seven-day forecast and updates the recommendation when switching cities', async ({ page }) => {
  await mockShowings(page);
  await mockForecast(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '7-day forecast' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Best showing opportunity' })).toBeVisible();
  await expect(page.getByText('Dry, comfortable conditions for toronto.').first()).toBeVisible();
  const outlook = page.getByRole('region', { name: '7-day forecast' });
  await expect(outlook.locator('time')).toHaveCount(7);
  await page.getByRole('combobox', { name: 'Forecast city' }).selectOption('milton');
  await expect(page.getByText('Dry, comfortable conditions for milton.').first()).toBeVisible();
  await expect(page.getByText('Dry, comfortable conditions for toronto.')).toHaveCount(0);
});

test('ignores an earlier city request when the latest city has already loaded', async ({ page }) => {
  await mockShowings(page);
  let releaseBrampton = () => {};
  const bramptonGate = new Promise<void>((resolve) => { releaseBrampton = resolve; });
  await page.route(weatherPath, async (route) => {
    const city = new URL(route.request().url()).searchParams.get('city') as WeatherResponse['city'];
    if (city === 'brampton') await bramptonGate;
    await route.fulfill({ json: forecast(city) });
  });

  await page.goto('/');
  await expect(page.getByText('Dry, comfortable conditions for toronto.').first()).toBeVisible();
  const picker = page.getByRole('combobox', { name: 'Forecast city' });
  const slowRequest = page.waitForRequest((request) => new URL(request.url()).searchParams.get('city') === 'brampton');
  try {
    await picker.selectOption('brampton');
    await slowRequest;
    await picker.selectOption('oakville');
    await expect(page.getByText('Dry, comfortable conditions for oakville.').first()).toBeVisible();
  } finally {
    releaseBrampton();
    await page.unrouteAll({ behavior: 'wait' });
  }
  await expect(picker).toHaveValue('oakville');
  await expect(page.getByText('Dry, comfortable conditions for brampton.')).toHaveCount(0);
});

test('pre-fills a recommended slot, saves a showing and displays it after reload', async ({ page }) => {
  await mockShowings(page);
  await mockForecast(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Plan this showing' }).first().click();
  await page.getByLabel('Property address').fill('123 Fictional Maple Lane');
  await page.getByLabel('Agent name').fill('Demo Agent');
  const submitted = page.waitForRequest((request) => request.method() === 'POST' && savedPath(new URL(request.url())));
  await page.getByRole('button', { name: 'Save showing' }).click();
  expect((await submitted).postDataJSON()).toMatchObject({ cityId: 'toronto', date: forecast('toronto').bestSlot!.date, slotStart: '10:00' });
  await expect(page.getByText('123 Fictional Maple Lane', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('123 Fictional Maple Lane', { exact: true })).toBeVisible();
});

test('keeps the forecast and booking form usable at 360 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockShowings(page);
  await mockForecast(page);
  await page.goto('/');
  await expect(page.getByRole('combobox', { name: 'Forecast city' })).toBeVisible();
  await page.getByRole('button', { name: 'Plan this showing' }).first().click();
  await expect(page.getByLabel('Property address')).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Upcoming saved showings' })).toBeVisible();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(360);
});

test('shows a recoverable error when the browser cannot reach the weather API', async ({ page }) => {
  await mockShowings(page);
  let blocked = true;
  await page.route(weatherPath, (route) => blocked ? route.abort() : route.fulfill({ json: forecast('toronto') }));
  await page.goto('/');
  await expect(page.getByText('Could not load the forecast')).toBeVisible();
  blocked = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('Dry, comfortable conditions for toronto.').first()).toBeVisible();
});
