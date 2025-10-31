import { test, expect } from '@playwright/test';
import { LoginTeacher } from '../POM-tests/loginteacher.js';
import { SearchPage } from '../POM-tests/searchpage.js';

test('search modal opens from doctor listing and shows Search heading', async ({ page }) => {
  test.setTimeout(120_000); // 120s for slow networks
  const login = new LoginTeacher(page)
  const searchPage = new SearchPage(page);

  // perform login using provided credentials from existing helper
  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');

  // Navigate to the Doctor Listing page (same URL used in other tests)
  await page.goto('https://jhs-test.beyondvision.biz/teacher/doctor', { waitUntil: 'networkidle' });

  // Ensure the listing heading is visible before invoking the POM method
  await page.waitForSelector("h4.d-flex.align-items-center", { state: 'visible', timeout: 10000 });

  // Run the composed verification which includes assertions and screenshot
  await searchPage.verifyDoctorListingAndOpenSearch();
  
  
  // Click the Doctor field inside modal to open its dropdown and take a screenshot

});

test('search modal opens and searched via doctor name', async ({ page }) => {
  test.setTimeout(120_000); // 120s for slow networks
  const login = new LoginTeacher(page);
  const searchPage = new SearchPage(page);

  // perform login using provided credentials from existing helper
  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');

  // Navigate to the Doctor Listing page (same URL used in other tests)
  await page.goto('https://jhs-test.beyondvision.biz/teacher/doctor', { waitUntil: 'networkidle' });

  // Ensure the listing heading is visible before invoking the POM method
  await page.waitForSelector("h4.d-flex.align-items-center", { state: 'visible', timeout: 10000 });

  // Run the composed verification which includes assertions and screenshot
  await searchPage.verifyDoctorListingAndOpenSearch();


const res = await searchPage.searchDoctorAndCaptureListing('playwright doctor', 'test-results/search-listing.png');
console.log('search result:', res);

// Basic assertions so the test fails when nothing was selected or no rows displayed
expect(res.optionClicked).toBeTruthy();
expect(res.rowsFound).toBeGreaterThan(0);

// Optional: assert the listing actually contains the selected name (helps ensure correct row)
if (res.selectedOptionText) {
  const rowHasName = await page.locator('table tbody tr').filter({ hasText: res.selectedOptionText }).count();
  expect(rowHasName).toBeGreaterThan(0);
}

});
