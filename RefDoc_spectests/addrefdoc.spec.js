import { test, expect } from '@playwright/test'
import { LoginTeacher } from '../POM-tests/loginteacher.js';
import { RefDoctorsPage} from '../POM-tests/addrefdocpom.js';

test('POSITIVE CASE - Add a Reference doctor successfully', async ({ page }) => {
  test.setTimeout(120_000); // 120s for slow networks
  const login = new LoginTeacher(page);
  const refdoctorsPage = new RefDoctorsPage(page);

  // perform login using provided credentials
  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');


  // now navigate to doctors page and verify
  await refdoctorsPage.navigate();
  await refdoctorsPage.waitForPageLoad();
  await refdoctorsPage.verifyAllDoctorsDisplayed();

  // now navigate to doctors page and verify
  await refdoctorsPage.navigate();
  await refdoctorsPage.waitForPageLoad();
  await refdoctorsPage.verifyAllDoctorsDisplayed();

  // --- New: add a doctor via the Add button and verify ---
  const refdoctorData = {
    name: 'reference doctor playwright test doctor',
    contact: '1234567890',
    email: 'playwrighttest334@gmail.com',
    qualification: 'BS PLAYWRIGHT',
    address: 'playwright pakistan',
    // optional fields
    role: 'dentist',
    type: 'tooth doctor',
    pan: '1234'
  };

  const screenshots = await refdoctorsPage.addRefDoctor(refdoctorData, {
    formScreenshot: 'test-results/add-refdoctor-form.png',
    successScreenshot: 'test-results/add-refdoctor-success.png'
  });

  // Basic assertions: after adding, doctors page still loaded and shows at least one row
  await refdoctorsPage.waitForPageLoad();
  const newCount = await refdoctorsPage.getDoctorCount();
  expect(newCount).toBeGreaterThan(0);

  // optional: log screenshot paths (Playwright test output will show file creation)
  console.log('Form screenshot saved to:', screenshots.formScreenshot);
  console.log('Success screenshot saved to:', screenshots.successScreenshot);
});


test('NEGATIVE CASE - Verify add doctor validation messages for missing required fields', async ({ page }) => {
  const login = new LoginTeacher(page);
  const refdoctorsPage = new RefDoctorsPage(page);

  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');
  await refdoctorsPage.navigate();
  await refdoctorsPage.waitForPageLoad();

  // open add form
  await refdoctorsPage.openAddForm();
  // record current number of doctors so we can assert it doesn't increase
  const beforeCount = await refdoctorsPage.getDoctorCount();

  // Intentionally leave required fields empty and only fill optional fields
  await refdoctorsPage.fillAddDoctorFormWithOptional({ role: 'dentist', type: 'tooth doctor', pan: '1234' });

  // Verify validation messages for required fields — returns a map rather than throwing
  const validationResults = await refdoctorsPage.verifyRequiredFieldErrors(['name', 'contact', 'email', 'qualification']);

  // Assert that all required-field validations were observed. If any are false, the page may allow incomplete submit.
  const missing = Object.entries(validationResults).filter(([, v]) => !v).map(([k]) => k);
  expect(missing.length, `Expected validation messages for: ${missing.join(', ') || 'none'}`).toBe(0);

  // Ensure doctor count didn't increase (negative case: doctor NOT added)
  // give a short wait for any asynchronous updates then re-check count
  await refdoctorsPage.page.waitForLoadState('networkidle').catch(() => {});
  const afterCount = await refdoctorsPage.getDoctorCount();
  expect(afterCount).toBe(beforeCount);

  console.log('Negative case: required-field validations present and doctor was not added (as expected)');
});


