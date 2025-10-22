import { test, expect } from '@playwright/test';
import { LoginTeacher } from '../POM-tests/loginteacher.js';

test('Open login page and take screenshot', async ({ page }) => {
   test.setTimeout(120_000); // 120s for slow networks
  const login = new LoginTeacher(page);

  // perform login and capture dashboard screenshot
  const dashboardScreenshot = await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');

  // assert we've reached the dashboard URL
  await expect(page).toHaveURL(/.*\/teacher\/home/);

  console.log('Dashboard screenshot saved to:', dashboardScreenshot);
});
