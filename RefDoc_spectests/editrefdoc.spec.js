import { test, expect } from '@playwright/test';
import { LoginTeacher } from '../POM-tests/loginteacher.js';
import { EditPage } from '../POM-tests/editrefdoc.js';

test('open action dropdown for a specific doctor row and capture screenshots', async ({ page }) => {
  test.setTimeout(120_000); // 120s for slow networks

  const login = new LoginTeacher(page);
  const editPage = new EditPage(page);

  // reuse existing login helper (same credentials you used before)
  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');

  // navigate to doctor listing (same URL pattern as other tests)
  await page.goto('https://jhs-test.beyondvision.biz/teacher/referencedoctor', { waitUntil: 'networkidle' });

  // Wait for the table/listing header to be present (re-using a stable check)
  await page.waitForSelector("h4.d-flex.align-items-center", { state: 'visible', timeout: 10000 });

  // Target doctor name (exact visible text from your message)
  const doctorFullName = 'Orthopedic';

  // Perform the composed POM action which highlights, screenshots, opens action dropdown and screenshots
  await editPage.openActionDropdownForRefDoctorByName(doctorFullName, {
    nameHighlightScreenshot: 'test-results/edit-refdoctor-name-highlight.png',
    actionDropdownScreenshot: 'test-results/edit-refdoctor-action-dropdown.png'
  });

  // ✅ NEW VALIDATION: Check that all required fields are filled before proceeding
  const validation = await editPage.validateRequiredFieldsAreFilled();
  
  // ASSERTIONS in the test spec file
  expect(validation.allFilled, `Required fields should be filled. Empty fields: ${validation.emptyFields.join(', ')}`).toBe(true);
  // Example: update only name and active checkbox (same behavior as earlier)
await editPage.updateEditForm({
  doctorName: 'Orthopedic test',
  contactNo: '1234567890',
  email: 'orthopedic@example.com',
  qualification: 'MD Orthopedics',
  address: '123 Ortho St, City, Country',
  active: true
}, {
  beforeScreenshot: 'test-results/edit-form-before-update.png',
  afterScreenshot: 'test-results/edit-after-update.png',
  waitTimeout: 20000
});


});
