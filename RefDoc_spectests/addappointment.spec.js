import { test, expect } from '@playwright/test';
import { LoginTeacher } from '../POM-tests/loginteacher.js';
import { AddAppointmentPage } from '../POM-tests/addappointment.js';

test('open edit form, find appointment schedule section and validate required fields', async ({ page }) => {
  test.setTimeout(120_000); // 120s for slow networks

  const login = new LoginTeacher(page);
  const addAppointmentPage = new AddAppointmentPage(page);

  // Login using existing helper
  await login.loginAndCapture('20433355', 'hussain5152', 'test-results/teacher-dashboard-addappointment.png');

  // Navigate to doctor listing page
  await page.goto('https://jhs-test.beyondvision.biz/teacher/referencedoctor', { waitUntil: 'networkidle' });

  // Wait for the table/listing to load
  await page.waitForSelector("h4.d-flex.align-items-center", { state: 'visible', timeout: 10000 });

  // Target doctor name (adjust based on your test data)
  const doctorFullName = 'Orthopedic';

  // Perform the action to open Edit form and find Appointment Schedule section
  const formSections = await addAppointmentPage.openEditFormAndFindAppointmentSection(doctorFullName, {
    nameHighlightScreenshot: 'test-results/addappointment-name-highlight.png',
    actionDropdownScreenshot: 'test-results/addappointment-action-dropdown.png',
    editFormScreenshot: 'test-results/addappointment-edit-form-opened.png',
    appointmentSectionScreenshot: 'test-results/addappointment-section-visible.png'
  });

  // ✅ VALIDATION: Check that all required fields in edit form are filled
  const validation = await addAppointmentPage.validateRequiredFieldsAreFilled();
  
  // ASSERTIONS for required fields
  expect(validation.allFilled, `All required fields should be filled. Empty fields: ${validation.emptyFields.join(', ')}`).toBe(true);
  
  // ✅ ASSERTION: Verify Appointment Schedule heading is visible and has correct text
  const appointmentHeading = formSections.appointmentHeading;
  await expect(appointmentHeading, 'Appointment Schedule heading should be visible').toBeVisible();
  
  const headingText = await appointmentHeading.textContent();
  expect(headingText?.trim(), 'Appointment Schedule heading should have correct text').toBe('Appointment Schedule');

  // Take screenshot of the form with filled data and highlighted section for evidence
  await page.screenshot({ path: 'test-results/addappointment-form-with-filled-fields.png', fullPage: true });

  // Log field values for debugging
  console.log('Field validation results:', validation);
  console.log('Appointment Schedule heading found successfully with text:', headingText);

  // Test continues here... (you can add appointment creation logic next)
});