import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { LoginTeacher } from '../POM-tests/loginteacher.js';
import { ExportPage } from '../POM-tests/exportrefdoc.js';

test('export button downloads excel and shows notification', async ({ page }) => {
  test.setTimeout(120_000);
  const login = new LoginTeacher(page);
  const exportPage = new ExportPage(page);

  // perform login using existing helper (captures dashboard screenshot)
  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');

  // Navigate to the page that contains Export button (adjust if different)
  await page.goto('https://jhs-test.beyondvision.biz/teacher/referencedoctor', { waitUntil: 'networkidle' });

  // Wait for the export button to be present
  await page.waitForSelector("//button[normalize-space()='Export']", { state: 'visible', timeout: 10000 });

  // Run export flow: save into test-results/downloads and capture notification screenshot
  const downloadDir = path.join(process.cwd(), 'test-results', 'downloads');
  const notifScreenshot = path.join(process.cwd(), 'test-results', 'export-notification.png');

  const result = await exportPage.exportAndSave(downloadDir, notifScreenshot, 60000);

  console.log('Export result:', result);

  // Assertions
  expect(result.screenshotPath).toBeTruthy();
  expect(fs.existsSync(result.screenshotPath)).toBeTruthy();

  // If file saved, assert it exists and has size > 0
  if (result.savedPath) {
    const stats = fs.statSync(result.savedPath);
    expect(stats.size).toBeGreaterThan(0);
    console.log('Saved file:', result.savedPath);
  } else {
    // Fail the test if no saved file
    throw new Error('Export file was not saved.');
  }
});
