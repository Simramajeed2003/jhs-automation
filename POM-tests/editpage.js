// editpage.js
import { expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

class EditPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
    this.actionButtonSelector = '.btn.btn-secondary.btn-sm.dropdown-toggle';
    this.dropdownSelector = '.dropdown-menu.show';
  }

  /**
   * Click the action dropdown for the specified doctor and take a screenshot.
   */
  async openEditDropdownForDoctor(doctorName, screenshotPath = 'test-results/edit-dropdown-open.png') {
    // find the row that contains the doctor's name
    const doctorRow = this.page.locator('tr', { hasText: doctorName }).first();
    await expect(doctorRow, `Doctor "${doctorName}" should exist in the listing`).toHaveCount(1);

    // find and click the action button in that row
    const actionButton = doctorRow.locator(this.actionButtonSelector).first();
    await actionButton.click();

    // wait for dropdown to appear
    await this.page.locator(this.dropdownSelector).waitFor({ state: 'visible', timeout: 5000 });

    // take screenshot once dropdown is visible
    const dir = path.dirname(screenshotPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    await this.page.screenshot({ path: screenshotPath, fullPage: false });

    // ensure dropdown is visible for assertion
    const dropdownVisible = await this.page.locator(this.dropdownSelector).isVisible();
    expect(dropdownVisible).toBeTruthy();

    
  }
}

module.exports = { EditPage };
