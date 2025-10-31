import { expect } from '@playwright/test';

export class AddAppointmentPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
    // Generic selectors for table rows and action buttons
    this.tableRows = page.locator('table tbody tr');
  }

  /**
   * Finds a doctor row by visible text, highlights it, opens the Action dropdown,
   * clicks Edit, waits for edit form, scrolls down to find Appointment Schedule section
   * @param {string} doctorVisibleText Exact or unique substring of the doctor's name
   * @param {Object} screenshots Optional screenshot paths
   */
  async openEditFormAndFindAppointmentSection(doctorVisibleText, screenshots = {}) {
    const nameHighlightScreenshot = screenshots.nameHighlightScreenshot || 'test-results/addappointment-name-highlight.png';
    const actionDropdownScreenshot = screenshots.actionDropdownScreenshot || 'test-results/addappointment-action-dropdown.png';
    const editFormScreenshot = screenshots.editFormScreenshot || 'test-results/addappointment-edit-form-opened.png';
    const appointmentSectionScreenshot = screenshots.appointmentSectionScreenshot || 'test-results/addappointment-section-visible.png';

    // Locate the row that contains the doctor's text
    const row = this.tableRows.filter({ hasText: doctorVisibleText }).first();

    // Wait for the row to be attached and visible
    await row.waitFor({ state: 'visible', timeout: 20000 });

    // Locate the name cell in that row (first column)
    const nameCell = row.locator('td:nth-child(1)').first();

    // Ensure the name cell contains the expected text
    const actualText = (await nameCell.textContent())?.trim() || '';
    if (!actualText.includes(doctorVisibleText)) {
      throw new Error(`Expected row first cell to contain "${doctorVisibleText}", but found "${actualText}"`);
    }

    // Highlight the name cell
    await nameCell.evaluate((el) => {
      el.dataset.__origOutline = el.style.outline || '';
      el.style.outline = '3px solid red';
      el.style.transition = 'outline 150ms ease-in-out';
    });

    // Wait for highlight to render
    await this.page.waitForTimeout(150);

    // Take screenshot of highlighted name
    await this.page.screenshot({ path: nameHighlightScreenshot, fullPage: true });

    // ===== Open Action Dropdown =====
    await row.hover();
    await this.page.waitForTimeout(120);

    // Find action toggle button
    let actionLocator = row.locator("a[aria-expanded='false']").first();
    if ((await actionLocator.count()) === 0) actionLocator = row.locator('.dropdown-toggle').first();
    if ((await actionLocator.count()) === 0) actionLocator = row.locator("button[aria-expanded], a[aria-expanded]").first();
    if ((await actionLocator.count()) === 0) actionLocator = row.locator('a.btn, button.btn').first();
    
    // Fallback: look in last cell for action buttons
    if ((await actionLocator.count()) === 0) {
      const cells = row.locator('td');
      const cellCount = await cells.count();
      if (cellCount > 0) {
        const lastCell = cells.nth(cellCount - 1);
        const inside = lastCell.locator('a, button, [role="button"]');
        if ((await inside.count()) > 0) actionLocator = inside.first();
      }
    }

    // Final fallback: any clickable in row
    if ((await actionLocator.count()) === 0) {
      const anyClickable = row.locator('a, button, [role="button"]').first();
      if ((await anyClickable.count()) > 0) actionLocator = anyClickable;
    }

    // Error if no action toggle found
    if ((await actionLocator.count()) === 0) {
      const rowHtml = await row.evaluate(r => r.innerHTML).catch(() => '<no-html>');
      const pageUrl = this.page.url();
      await this.page.screenshot({ path: 'test-results/addappointment-action-notfound-debug.png', fullPage: true }).catch(() => {});
      console.error('Action toggle not found in row. Current URL:', pageUrl);
      console.error('Row HTML (truncated):', rowHtml.substring(0, 2000));
      throw new Error('Action toggle not found in the doctor row. See test-results/addappointment-action-notfound-debug.png');
    }

    // Diagnostic logging
    const actionOuter = await actionLocator.evaluate(el => el.outerHTML).catch(() => null);
    const actionAttrs = await actionLocator.evaluate(el => {
      const o = {}; for (const a of el.attributes) o[a.name] = a.value; return o;
    }).catch(() => ({}));

    console.log('DBG: action outerHTML ->', (actionOuter || ''));
    console.log('DBG: action attrs ->', actionAttrs);

    // Remove href/target to avoid navigation
    const actionHandle = await actionLocator.elementHandle();
    if (actionHandle) {
      await this.page.evaluate(el => {
        try {
          el.removeAttribute('href');
          el.removeAttribute('target');
        } catch (e) { }
      }, actionHandle);
    }

    // Scroll and ensure visible
    await actionLocator.scrollIntoViewIfNeeded();
    await expect(actionLocator).toBeVisible({ timeout: 5000 });

    // Click the action toggle
    let clicked = false;
    try {
      const box = actionHandle ? await actionHandle.boundingBox() : null;
      if (box) {
        await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        clicked = true;
      } else {
        await actionLocator.click({ timeout: 5000 });
        clicked = true;
      }
    } catch (e) {
      try {
        await actionLocator.click({ force: true });
        clicked = true;
      } catch (_) { }
      if (!clicked && actionHandle) {
        try {
          await this.page.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
            el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
            el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
            el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
          }, actionHandle);
          clicked = true;
        } catch (_) { }
      }
    }

    // Screenshot after click attempt
    await this.page.screenshot({ path: 'test-results/addappointment-after-click-try.png', fullPage: true }).catch(() => { });

    // Helper to find dropdown
    const findDropdown = async () => {
      const local = row.locator('.dropdown-menu.show').first();
      if ((await local.count()) > 0) return { locator: local, where: 'local' };
      
      const global = this.page.locator('body .dropdown-menu.show').first();
      if ((await global.count()) > 0) return { locator: global, where: 'global' };
      
      // aria-labelledby by toggle id
      const id = await actionLocator.getAttribute('id').catch(() => null);
      if (id) {
        const byAria = this.page.locator(`.dropdown-menu[aria-labelledby="${id}"]`).first();
        if ((await byAria.count()) > 0) return { locator: byAria, where: 'aria-labelledby' };
      }
      
      // data-target references
      const dataTarget = actionAttrs['data-bs-target'] || actionAttrs['data-target'];
      if (dataTarget) {
        try {
          const sel = dataTarget.startsWith('#') ? dataTarget : dataTarget;
          const byData = this.page.locator(`.dropdown-menu${sel}`).first();
          if ((await byData.count()) > 0) return { locator: byData, where: 'data-target' };
        } catch (e) { }
      }
      return null;
    };

    let found = await findDropdown();
    if (!found) {
      await this.page.waitForTimeout(300);
      found = await findDropdown();
    }

    // PROGRAMMATIC FALLBACK: Bootstrap JS API
    if (!found) {
      const usedBootstrap = await this.page.evaluate(() => {
        try {
          return !!(window.bootstrap && window.bootstrap.Dropdown);
        } catch (e) { return false; }
      });
      if (usedBootstrap) {
        await this.page.evaluate((el) => {
          try {
            const toggle = el;
            const inst = window.bootstrap.Dropdown.getOrCreateInstance(toggle);
            inst.show();
          } catch (e) { }
        }, actionHandle);
        await this.page.waitForTimeout(250);
        found = await findDropdown();
      }
    }

    // DOM-only fallback
    if (!found) {
      const candidateLocal = await row.locator('.dropdown-menu').first().count() ? row.locator('.dropdown-menu').first() : null;
      if (!candidateLocal) {
        const candidateGlobal = await this.page.locator('body .dropdown-menu').first().count() ? this.page.locator('body .dropdown-menu').first() : null;
        if (candidateGlobal) {
          await candidateGlobal.evaluate(el => {
            el.classList.add('show');
            el.style.display = 'block';
          });
          found = { locator: candidateGlobal, where: 'global-programmatic' };
        }
      } else {
        await candidateLocal.evaluate(el => {
          el.classList.add('show');
          el.style.display = 'block';
        });
        found = { locator: candidateLocal, where: 'local-programmatic' };
      }
    }

    // Final check
    if (!found) {
      const rowHtml = await row.evaluate(r => r.innerHTML).catch(() => '<no-html>');
      const currentUrl = this.page.url();
      await this.page.screenshot({ path: 'test-results/addappointment-no-dropdown-debug.png', fullPage: true }).catch(() => { });
      console.error('Dropdown not found after all strategies. Current URL:', currentUrl);
      console.error('Action outerHTML:', actionOuter);
      console.error('Row HTML (truncated):', rowHtml.substring(0, 2000));
      throw new Error('Dropdown did not appear after clicking action toggle. See test-results/addappointment-no-dropdown-debug.png');
    }

    // Wait for dropdown to be visible and screenshot
    const dropdownLocator = found.locator;
    await dropdownLocator.waitFor({ state: 'visible', timeout: 3000 }).catch(() => { });
    await this.page.waitForTimeout(150);
    await this.page.screenshot({ path: actionDropdownScreenshot, fullPage: true });

    // ===== Click "Edit" in the dropdown =====
    let editOption = null;
    try {
      editOption = dropdownLocator.locator("a.dropdown-item", { hasText: 'Edit' }).first();
      if ((await editOption.count()) === 0) {
        editOption = this.page.locator("div.dropdown-menu.show a.dropdown-item", { hasText: 'Edit' }).first();
      }
    } catch (e) {
      editOption = this.page.locator("//div[@class='dropdown-menu show']//a[@class='dropdown-item'][normalize-space()='Edit']").first();
    }

    // Ensure we found the Edit option
    if ((await editOption.count()) === 0) {
      await this.page.screenshot({ path: 'test-results/addappointment-edit-option-notfound-debug.png', fullPage: true }).catch(() => { });
      throw new Error("Could not find the 'Edit' option in the opened dropdown. See test-results/addappointment-edit-option-notfound-debug.png");
    }

    // Click the Edit option
    const editHandle = await editOption.elementHandle();
    if (editHandle) {
      const box = await editHandle.boundingBox();
      if (box) {
        await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      } else {
        await editOption.click();
      }
    } else {
      await editOption.click();
    }

    // ===== Wait for Edit form to appear =====
    const formSelectors = [
      'div.modal-dialog form',
      'div.modal-dialog',
      'form#editForm',
      'form',
      'div[role="dialog"] form',
      '.modal-content form'
    ];

    let formFound = null;
    for (const sel of formSelectors) {
      try {
        const locator = this.page.locator(sel).first();
        if ((await locator.count()) > 0) {
          await locator.waitFor({ state: 'visible', timeout: 5000 }).catch(() => { });
          if (await locator.isVisible()) {
            formFound = locator;
            break;
          }
        }
      } catch (e) { }
    }

    // Extra wait if form not found immediately
    if (!formFound) {
      await this.page.waitForTimeout(500);
      for (const sel of formSelectors) {
        try {
          const locator = this.page.locator(sel).first();
          if ((await locator.count()) > 0) {
            await locator.waitFor({ state: 'visible', timeout: 5000 }).catch(() => { });
            if (await locator.isVisible()) {
              formFound = locator;
              break;
            }
          }
        } catch (e) { }
      }
    }

    if (!formFound) {
      await this.page.screenshot({ path: 'test-results/addappointment-edit-form-notfound-debug.png', fullPage: true }).catch(() => { });
      const currentUrl = this.page.url();
      console.error('Edit form did not appear. Current URL:', currentUrl);
      throw new Error("Edit form did not appear after clicking 'Edit'. See test-results/addappointment-edit-form-notfound-debug.png");
    }

    // If selector matched a container, find form inside it
    if ((await formFound.locator('form').count()) > 0) {
      formFound = formFound.locator('form').first();
      await formFound.waitFor({ state: 'visible', timeout: 5000 }).catch(() => { });
    }

    // Screenshot of the opened Edit form
    await this.page.waitForTimeout(150);
    await this.page.screenshot({ path: editFormScreenshot, fullPage: true });

    // ===== Scroll within modal to find Appointment Schedule heading =====
    console.log('Looking for Appointment Schedule heading in the edit form...');
    
    // Find the modal content container to scroll within
    const modalContent = this.page.locator('.modal-content').first();
    if ((await modalContent.count()) === 0) {
      throw new Error('Modal content container not found');
    }

    // Try to find Appointment Schedule heading
    const appointmentHeadingSelectors = [
      "h4.mt-5",
      "//h4[normalize-space()='Appointment Schedule']",
      "h4:has-text('Appointment Schedule')"
    ];

    let appointmentHeading = null;
    
    // Scroll down within the modal multiple times to find the heading
    for (let attempt = 0; attempt < 5; attempt++) {
      for (const selector of appointmentHeadingSelectors) {
        try {
          const heading = this.page.locator(selector).first();
          if ((await heading.count()) > 0) {
            appointmentHeading = heading;
            console.log(`Found Appointment Schedule heading with selector: ${selector} on attempt ${attempt + 1}`);
            break;
          }
        } catch (e) { }
      }
      
      if (appointmentHeading) break;
      
      // Scroll down a bit within the modal
      await modalContent.evaluate((el) => {
        el.scrollTop += 200; // Scroll down 200px
      });
      await this.page.waitForTimeout(500);
    }

    if (!appointmentHeading) {
      await this.page.screenshot({ path: 'test-results/addappointment-heading-notfound-debug.png', fullPage: true });
      throw new Error('Appointment Schedule heading not found after scrolling. See test-results/addappointment-heading-notfound-debug.png');
    }

    // Scroll the heading into view and highlight it
    await appointmentHeading.scrollIntoViewIfNeeded();
    await this.page.waitForTimeout(300);
    
    // Highlight the Appointment Schedule heading
    await appointmentHeading.evaluate((el) => {
      el.dataset.__origOutline = el.style.outline || '';
      el.style.outline = '3px solid blue';
      el.style.transition = 'outline 150ms ease-in-out';
      el.style.backgroundColor = 'yellow';
    });

    await this.page.waitForTimeout(200);

    // Take screenshot of the highlighted Appointment Schedule section
    await this.page.screenshot({ path: appointmentSectionScreenshot, fullPage: true });

    console.log('Successfully opened edit form and found Appointment Schedule heading');

    return {
      editForm: formFound,
      appointmentHeading: appointmentHeading
    };
  }

  /**
   * HELPER METHOD: Validates that all required fields in the edit form are filled
   * @returns {Promise<Object>} Validation results
   */
  async validateRequiredFieldsAreFilled() {
    // Define required fields for Edit form
    const requiredFields = {
      doctorName: {
        selector: "input[placeholder='Enter Doctor Name']",
        label: 'Doctor Name'
      },
      contactNo: {
        selector: "input[placeholder='Enter 10 digit Contact Number']",
        label: 'Contact No'
      },
      email: {
        selector: "input[placeholder='Enter Email ID']",
        label: 'Email ID'
      },
      qualification: {
        selector: "input[placeholder='Enter Qualification']",
        label: 'Qualification'
      },
      address: {
        selector: "textarea[placeholder='Enter Address']",
        label: 'Address'
      }
    };

    const validationResults = {
      allFilled: true,
      emptyFields: [],
      fieldValues: {}
    };

    // Find the form context
    let form = this.page.locator('div.modal-dialog form').first();
    if ((await form.count()) === 0) {
      form = this.page.locator('form').first();
    }

    // Check each required field
    for (const [fieldKey, fieldInfo] of Object.entries(requiredFields)) {
      const fieldLocator = form.locator(fieldInfo.selector).first();

      if ((await fieldLocator.count()) > 0) {
        const value = await fieldLocator.inputValue();
        validationResults.fieldValues[fieldKey] = value;

        if (!value || value.trim() === '') {
          validationResults.allFilled = false;
          validationResults.emptyFields.push(fieldInfo.label);
        }
      } else {
        validationResults.allFilled = false;
        validationResults.emptyFields.push(`${fieldInfo.label} (field not found)`);
      }
    }

    return validationResults;
  }
}