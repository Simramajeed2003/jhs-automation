import { expect } from '@playwright/test';

export class RefDoctorsPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
    this.url = 'https://jhs-test.beyondvision.biz/teacher/referencedoctor';
    this.doctorRow = 'table tbody tr';
    this.root = 'body';

    // add button and form selectors (from user)
    this.addButton = '.btn.btn-primary.me-2.ng-star-inserted';
    this.formSelectors = {
      name: "input[placeholder='Enter Doctor Name']",
      contact: "input[placeholder='Enter 10 digit Contact Number']",
      email: "input[placeholder='Enter Email ID']",
      qualification: "input[placeholder='Enter Qualification']",
      address: "textarea[placeholder='Enter Address']",
      // optional fields (non-required)
      role: "input[placeholder='Ex. Dentist']",
      type: "input[placeholder='Ex. Physical Assistant']",
      pan: "input[placeholder='Enter PAN Number']",
      submit: "div[class='modal-footer'] button[class='btn btn-primary']",
      modalRoot: "div.modal-dialog, div.modal-content" // generic modal selector
    };

    // success/toast fallback locators
    this.successLocator = "div.alert-success, .toast, .toast-success, text=successfully, text=Success";
  }

  async navigate() {
    await this.page.goto(this.url, { waitUntil: 'networkidle' });
  }

  async waitForPageLoad(timeout = 8000) {
    // Wait for either doctor rows or the body to be visible
    try {
      await this.page.waitForSelector(this.doctorRow, { timeout });
    } catch (e) {
      await this.page.waitForSelector(this.root, { timeout });
    }
  }

  async getDoctorCount() {
    const rows = await this.page.$$(this.doctorRow);
    return rows.length;
  }

  async verifyAllDoctorsDisplayed() {
    // Verify current URL
    expect(this.page.url()).toContain('/teacher/referencedoctor');

    const count = await this.getDoctorCount();
    expect(count).toBeGreaterThan(0);
  }

  // New methods for adding a reference doctor

  async openAddForm(timeout = 5000) {
    await this.page.waitForSelector(this.addButton, { state: 'visible', timeout });
    await Promise.all([
      this.page.waitForSelector(this.formSelectors.modalRoot, { timeout }),
      this.page.click(this.addButton)
    ]);
    // ensure form modal is visible
    await this.page.waitForSelector(this.formSelectors.name, { state: 'visible', timeout });
  }

  async takeFormScreenshot(path = 'test-results/add-refdoctor-form.png') {
    await this.page.screenshot({ path, fullPage: true });
    return path;
  }

  async fillAddRefDoctorForm({ name, contact, email, qualification, address }) {
    // Only fill fields that have defined (non-undefined, non-null) values
    if (typeof name !== 'undefined' && name !== null) {
      await this.page.fill(this.formSelectors.name, String(name));
    }
    if (typeof contact !== 'undefined' && contact !== null) {
      await this.page.fill(this.formSelectors.contact, String(contact));
    }
    if (typeof email !== 'undefined' && email !== null) {
      await this.page.fill(this.formSelectors.email, String(email));
    }
    if (typeof qualification !== 'undefined' && qualification !== null) {
      await this.page.fill(this.formSelectors.qualification, String(qualification));
    }
    if (typeof address !== 'undefined' && address !== null) {
      await this.page.fill(this.formSelectors.address, String(address));
    }
  }

  /**
   * Fill add ref doctor form with optional fields when provided.
   * doctor may contain role, type, pan in addition to required fields
   */
  async fillAddRefDoctorFormWithOptional(doctor) {
    const { name, contact, email, qualification, address, role, type, pan } = doctor;
    await this.fillAddRefDoctorForm({ name, contact, email, qualification, address });
    if (role) await this.page.fill(this.formSelectors.role, role).catch(() => {});
    if (type) await this.page.fill(this.formSelectors.type, type).catch(() => {});
    if (pan) await this.page.fill(this.formSelectors.pan, pan).catch(() => {});
  }

  /**
   * Submit form and assert that required field validation messages appear when fields are missing.
   * missingFields: array of field keys among ['name','contact','email','qualification']
   */
  async verifyRequiredFieldErrors(missingFields = []) {
    // Click submit to trigger client-side validation. We do not throw on missing validations;
    // instead we return a map of which validations were observed so the caller can treat this as a negative test.
    await this.page.click(this.formSelectors.submit).catch(() => {});

    const messages = {
      name: ['Doctor Name is required', 'Name is required', 'Enter Doctor Name', 'Doctor Name is required'],
      contact: ['Contact Number is required', 'Enter Contact Number', 'Contact is required'],
      email: ['Email ID is required', 'Enter Email ID', 'Email is required'],
      qualification: ['Qualification is required', 'Enter Qualification', 'Qualification is required']
    };

    const results = {};

    for (const field of missingFields) {
      const possibles = messages[field] || [];
      let found = false;
      for (const txt of possibles) {
        try {
          await this.page.waitForSelector(`text=${txt}`, { timeout: 1500 });
          found = true;
          break;
        } catch (e) {
          // not found, continue
        }
      }

      // Last resort: check for aria-invalid or 'is-invalid' class on the input
      if (!found) {
        try {
          const sel = this.formSelectors[field];
          if (sel) {
            const el = this.page.locator(sel);
            const aria = await el.getAttribute('aria-invalid').catch(() => null);
            const classAttr = await el.getAttribute('class').catch(() => null);
            if (aria === 'true' || (classAttr && classAttr.includes('is-invalid'))) {
              found = true;
            }
          }
        } catch (e) {}
      }

      results[field] = found;
    }

    return results;
  }

  async submitRefAddDoctor(timeout = 8000) {
    // Some apps show a native browser dialog (confirm) or an in-page confirmation modal
    // Attach a one-time native dialog handler to accept if shown
    try {
      this.page.once('dialog', async dialog => {
        try {
          await dialog.accept();
        } catch (err) {
          // ignore accept errors
        }
      });
    } catch (err) {
      // ignore if attaching handler fails
    }

    // Click submit
    await this.page.click(this.formSelectors.submit).catch(() => null);

    // If an in-page confirmation modal appears with the expected text, click its OK/Confirm button.
    try {
      // short wait for the confirmation text (non-blocking)
      await this.page.waitForSelector("text=Are you sure you want to Create this record", { timeout: 2000 });
      // try a few possible OK buttons inside the confirmation
      const okButtons = [
        "button:has-text('OK')",
        "button:has-text('Ok')",
        "button:has-text('Yes')",
        "button:has-text('Confirm')",
        "button:has-text('Proceed')",
      ];
      for (const sel of okButtons) {
        const loc = this.page.locator(sel);
        if ((await loc.count()) > 0) {
          await loc.first().click().catch(() => {});
          break;
        }
      }
    } catch (e) {
      // no in-page confirmation appeared; proceed
    }

    // wait for modal to be detached/hidden (if it exists)
    await this.page.waitForSelector(this.formSelectors.modalRoot, { state: 'detached', timeout }).catch(() => null);

    // wait for a success message / toast if present
    try {
      await this.page.waitForSelector(this.successLocator, { timeout: 5000 });
    } catch (e) {
      // fallback: wait briefly for network idle to allow table update
      await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => null);
    }
  }

  async takeSuccessScreenshot(path = 'test-results/add-doctor-success.png') {
    try {
      // if page/context is closed, avoid calling screenshot which throws
      if (this.page.isClosed && this.page.isClosed()) {
        console.warn('takeSuccessScreenshot: page is already closed');
        return null;
      }

      // Wait briefly for a success/toast selector if present, but don't block long
      await this.page.waitForSelector(this.successLocator, { timeout: 3000 }).catch(() => null);

      // Ensure the page is at least in a stable state before taking screenshot
      await this.page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => null);

      // Try to take screenshot; wrap in try/catch because the page may close concurrently
      await this.page.screenshot({ path, fullPage: true });
      return path;
    } catch (err) {
      // Don't let screenshot errors fail the whole test — log and continue
      // Common error is: Target page, context or browser has been closed
      console.warn('takeSuccessScreenshot: failed to capture screenshot:', err && err.message ? err.message : err);
      return null;
    }
  }

  /**
   * High-level helper that opens the add form, fills, submits and captures screenshots.
   * Returns an object with screenshot paths.
   */
  async addRefDoctor(doctor, options = {}) {
    const { formScreenshot = 'test-results/add-refdoctor-form.png', successScreenshot = 'test-results/add-refdoctor-success.png' } = options;
    await this.openAddForm();
    await this.takeFormScreenshot(formScreenshot);
    await this.fillAddRefDoctorFormWithOptional(doctor);
    await this.submitRefAddDoctor();
    await this.takeSuccessScreenshot(successScreenshot);
    return { formScreenshot, successScreenshot };
  }
}
