import { expect, test } from '@playwright/test';

const API_HEALTH_URL = 'http://localhost:4100/health';

const apps = [
  { name: 'dashboard', url: 'http://localhost:3100', heading: 'Dashboard' },
  { name: 'demo', url: 'http://localhost:3101', heading: 'Demo' },
];

for (const app of apps) {
  test(`${app.name}이 열리고 브라우저에서 API를 호출할 수 있다`, async ({
    page,
  }) => {
    await page.goto(app.url);
    await expect(
      page.getByRole('heading', { name: app.heading }),
    ).toBeVisible();

    const health = await page.evaluate(async (url) => {
      const response = await fetch(url);
      return response.json();
    }, API_HEALTH_URL);

    expect(health).toEqual({ status: 'ok', database: 'ok' });
  });
}
