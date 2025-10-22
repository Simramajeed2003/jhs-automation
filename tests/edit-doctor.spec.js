// editpage.spec.js
import { test} from '@playwright/test';
import { LoginTeacher } from '../POM-tests/loginteacher.js';
import { EditPage} from '../POM-tests/editpage.js';

test('open edit dropdown for Dr Shabbir Indorwala and take screenshot', async ({ page }) => {
  test.setTimeout(120_000);

  const login = new LoginTeacher(page);
  const editPage = new EditPage(page);

  // Step 1: Login
  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard.png');

  // Step 2: Go to the doctor listing page (like your export test)
  await page.goto('https://jhs-test.beyondvision.biz/teacher/doctor', { waitUntil: 'networkidle' });

  // Step 3: Open the action dropdown for Dr Shabbir Indorwala (M.D.)
  await editPage.openEditDropdownForDoctor('Dr Shabbir Indorwala (M.D test.)', 'test-results/edit-dropdown-open.png');

  console.log('✅ Dropdown opened and screenshot captured successfully.');

    // click the Edit option and wait for the edit form/modal to appear
  await editPage.clickEditOptionAndWaitForForm('Dr Shabbir Indorwala (M.D test.)', {
    editText: 'Edit',
    formSelector: 'form#doctor-edit-form, .doctor-edit-modal, form[action*="update"]',
    screenshotPath: 'test-results/edit-form-open.png'
  });

  console.log('✅ Edit clicked and edit form appeared (screenshot saved).');

});
