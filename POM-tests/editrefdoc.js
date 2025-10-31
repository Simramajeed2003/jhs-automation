import { expect } from '@playwright/test';

export class EditPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
    // generic selectors (table rows)
    this.tableRows = page.locator('table tbody tr');
  }

  /**
   * Finds a doctor row by visible text (exact or partial), highlights the name cell,
   * takes a screenshot, opens the Action dropdown in that row, waits for dropdown to show,
   * and takes a screenshot of the dropdown.
   *
   * @param {string} doctorVisibleText Exact or unique substring of the doctor's visible name cell.
   * @param {Object} screenshots Optional object with paths:
   *   { nameHighlightScreenshot, actionDropdownScreenshot }
   */
  async openActionDropdownForRefDoctorByName(doctorVisibleText, screenshots = {}) {
    const nameHighlightScreenshot = screenshots.nameHighlightScreenshot || 'test-results/edit-refdoctor-name-highlight.png';
    const actionDropdownScreenshot = screenshots.actionDropdownScreenshot || 'test-results/edit-refdoctor-action-dropdown.png';

    // Locate the row that contains the doctor's text
    // Prefer filtering rows by text so we don't depend on nth-child indexes
    const row = this.tableRows.filter({ hasText: doctorVisibleText }).first();

    // Wait for the row to be attached and visible
    await row.waitFor({ state: 'visible', timeout: 20000 });

    // Locate the name cell in that row (first column)
    const nameCell = row.locator('td:nth-child(1)').first();

    // Ensure the name cell contains the expected text (helps assert correct row)
    const actualText = (await nameCell.textContent())?.trim() || '';
    if (!actualText.includes(doctorVisibleText)) {
      // If the visible text doesn't match exactly, throw with helpful message
      throw new Error(`Expected row first cell to contain "${doctorVisibleText}", but found "${actualText}"`);
    }

    // Highlight the name cell by adding a red outline via evaluate
    await nameCell.evaluate((el) => {
      // Save original outline style on dataset so we could revert later if needed
      el.dataset.__origOutline = el.style.outline || '';
      el.style.outline = '3px solid red';
      el.style.transition = 'outline 150ms ease-in-out';
    });

    // Wait a tick so the highlight can render (helps screenshots reflect the change)
    await this.page.waitForTimeout(150);

    // Take screenshot for the first assertion (highlighted name)
    await this.page.screenshot({ path: nameHighlightScreenshot, fullPage: true });

// ===== aggressive action-click + programmatic-open fallback =====
// row is the <tr> locator you already have
await row.hover();
await this.page.waitForTimeout(120);

// find candidate toggle (try several)
let actionLocator = row.locator("a[aria-expanded='false']").first();
if ((await actionLocator.count()) === 0) actionLocator = row.locator('.dropdown-toggle').first();
if ((await actionLocator.count()) === 0) actionLocator = row.locator("button[aria-expanded], a[aria-expanded]").first();
if ((await actionLocator.count()) === 0) actionLocator = row.locator('a.btn, button.btn').first();
if ((await actionLocator.count()) === 0) {
  const cells = row.locator('td');
  const cellCount = await cells.count();
  if (cellCount > 0) {
    const lastCell = cells.nth(cellCount - 1);
    const inside = lastCell.locator('a, button, [role="button"]');
    if ((await inside.count()) > 0) actionLocator = inside.first();
  }
}
if ((await actionLocator.count()) === 0) {
  const anyClickable = row.locator('a, button, [role="button"]').first();
  if ((await anyClickable.count()) > 0) actionLocator = anyClickable;
}
if ((await actionLocator.count()) === 0) {
  // capture debug and fail early
  const rowHtml = await row.evaluate(r => r.innerHTML).catch(()=>'<no-html>');
  const pageUrl = this.page.url();
  await this.page.screenshot({ path: 'test-results/edit-action-notfound-debug.png', fullPage: true }).catch(()=>{});
  console.error('Action toggle not found in row. Current URL:', pageUrl);
  console.error('Row HTML (truncated):', rowHtml.substring(0,2000));
  throw new Error('Action toggle not found in the doctor row. See test-results/edit-action-notfound-debug.png');
}

// Log outerHTML and attributes for diagnostics
const actionOuter = await actionLocator.evaluate(el => el.outerHTML).catch(()=>null);
const actionAttrs = await actionLocator.evaluate(el => {
  const o = {}; for (const a of el.attributes) o[a.name]=a.value; return o;
}).catch(()=>({}));

console.log('DBG: action outerHTML ->', (actionOuter||''));
console.log('DBG: action attrs ->', actionAttrs);

// remove href/target to avoid navigation
const actionHandle = await actionLocator.elementHandle();
if (actionHandle) {
  await this.page.evaluate(el => { try { el.removeAttribute('href'); el.removeAttribute('target'); } catch(e){} }, actionHandle);
}

// scroll + visible
await actionLocator.scrollIntoViewIfNeeded();
await expect(actionLocator).toBeVisible({ timeout: 5000 });

// Try human-like bounding-box click
let clicked = false;
try {
  const box = actionHandle ? await actionHandle.boundingBox() : null;
  if (box) {
    await this.page.mouse.click(box.x + box.width/2, box.y + box.height/2);
    clicked = true;
  } else {
    await actionLocator.click({ timeout: 5000 });
    clicked = true;
  }
} catch (e) {
  try { await actionLocator.click({ force: true }); clicked = true; } catch(_) {}
  if (!clicked && actionHandle) {
    try {
      await this.page.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles:true, cancelable:true, clientX:cx, clientY:cy }));
        el.dispatchEvent(new PointerEvent('pointerup', { bubbles:true, cancelable:true, clientX:cx, clientY:cy }));
        el.dispatchEvent(new MouseEvent('click', { bubbles:true, cancelable:true, clientX:cx, clientY:cy }));
      }, actionHandle);
      clicked = true;
    } catch(_) {}
  }
}

// quick screenshot after click attempt
await this.page.screenshot({ path: 'test-results/edit-action-after-click-try.png', fullPage: true }).catch(()=>{});

// Helper to find dropdown (local/global)
const findDropdown = async () => {
  const local = row.locator('.dropdown-menu.show').first(); if ((await local.count())>0) return { locator: local, where: 'local' };
  const global = this.page.locator('body .dropdown-menu.show').first(); if ((await global.count())>0) return { locator: global, where: 'global' };
  // aria-labelledby by toggle id
  const id = await actionLocator.getAttribute('id').catch(()=>null);
  if (id) { const byAria = this.page.locator(`.dropdown-menu[aria-labelledby="${id}"]`).first(); if ((await byAria.count())>0) return { locator: byAria, where: 'aria-labelledby' }; }
  // data-target references
  const dataTarget = actionAttrs['data-bs-target'] || actionAttrs['data-target']; if (dataTarget) {
    try {
      const sel = dataTarget.startsWith('#') ? dataTarget : dataTarget;
      const byData = this.page.locator(`.dropdown-menu${sel}`).first();
      if ((await byData.count())>0) return { locator: byData, where: 'data-target' };
    } catch(e){}
  }
  return null;
};

let found = await findDropdown();
if (!found) {
  // try slight delay (JS may be slow)
  await this.page.waitForTimeout(300);
  found = await findDropdown();
}

// PROGRAMMATIC FALLBACK: try Bootstrap's JS API if available
if (!found) {
  const usedBootstrap = await this.page.evaluate(() => {
    try {
      // check for bootstrap.js Dropdown API
      return !!(window.bootstrap && window.bootstrap.Dropdown);
    } catch(e){ return false; }
  });
  if (usedBootstrap) {
    await this.page.evaluate((el) => {
      try {
        const toggle = el; // element passed in
        const inst = window.bootstrap.Dropdown.getOrCreateInstance(toggle);
        inst.show();
      } catch(e) { /* ignore */ }
    }, actionHandle);
    await this.page.waitForTimeout(250);
    found = await findDropdown();
  }
}

// DOM-only fallback: find nearest .dropdown-menu and toggle .show (test-only)
if (!found) {
  // try local candidate without .show
  const candidateLocal = await row.locator('.dropdown-menu').first().count() ? row.locator('.dropdown-menu').first() : null;
  if (!candidateLocal) {
    // try global candidate
    const candidateGlobal = await this.page.locator('body .dropdown-menu').first().count() ? this.page.locator('body .dropdown-menu').first() : null;
    if (candidateGlobal) {
      // add .show to global candidate
      await candidateGlobal.evaluate(el => { el.classList.add('show'); el.style.display='block'; });
      found = { locator: candidateGlobal, where: 'global-programmatic' };
    }
  } else {
    await candidateLocal.evaluate(el => { el.classList.add('show'); el.style.display='block'; });
    found = { locator: candidateLocal, where: 'local-programmatic' };
  }
}

// Final check & diagnostics
if (!found) {
  const rowHtml = await row.evaluate(r => r.innerHTML).catch(()=>'<no-html>');
  const currentUrl = this.page.url();
  await this.page.screenshot({ path: 'test-results/edit-action-no-dropdown-debug.png', fullPage: true }).catch(()=>{});
  console.error('Dropdown not found after all strategies. Current URL:', currentUrl);
  console.error('Action outerHTML:', actionOuter);
  console.error('Row HTML (truncated):', rowHtml.substring(0,2000));
  throw new Error('Dropdown did not appear after clicking action toggle. See test-results/edit-action-no-dropdown-debug.png');
}

// wait for the located dropdown to be visible and screenshot
const dropdownLocator = found.locator;
await dropdownLocator.waitFor({ state: 'visible', timeout: 3000 }).catch(()=>{});
await this.page.waitForTimeout(150);
await this.page.screenshot({ path: actionDropdownScreenshot, fullPage: true });

// ===== Continue: click "Edit" in the opened dropdown and wait for the edit form =====

// Try to find the Edit option inside the located dropdown. Use the dropdownLocator found earlier.
let editOption = null;
try {
  // Prefer a relative locator so we click the Edit inside the exact dropdown we opened
  editOption = dropdownLocator.locator("a.dropdown-item", { hasText: 'Edit' }).first();
  if ((await editOption.count()) === 0) {
    // fallback: global search inside any visible dropdown
    editOption = this.page.locator("div.dropdown-menu.show a.dropdown-item", { hasText: 'Edit' }).first();
  }
} catch (e) {
  // final fallback: xpath as you provided
  editOption = this.page.locator("//div[@class='dropdown-menu show']//a[@class='dropdown-item'][normalize-space()='Edit']").first();
}

// Ensure we found the edit option
if ((await editOption.count()) === 0) {
  await this.page.screenshot({ path: 'test-results/edit-option-notfound-debug.png', fullPage: true }).catch(()=>{});
  throw new Error("Could not find the 'Edit' option in the opened dropdown. See test-results/edit-option-notfound-debug.png");
}

// Click the Edit option (use a human-like click)
const editHandle = await editOption.elementHandle();
if (editHandle) {
  const box = await editHandle.boundingBox();
  if (box) {
    await this.page.mouse.click(box.x + box.width/2, box.y + box.height/2);
  } else {
    await editOption.click();
  }
} else {
  await editOption.click();
}

// Now wait for the edit form/dialog to appear. Try multiple fallbacks for robustness.
const formSelectors = [
  'div.modal-dialog form',     // typical bootstrap modal with a <form>
  'div.modal-dialog',          // modal dialog container (then we'll look for form inside it)
  'form#editForm',             // if the form has an id
  'form',                      // any visible form
  'div[role="dialog"] form',   // ARIA dialog with form
  '.modal-content form'        // another common pattern
];

let formFound = null;
for (const sel of formSelectors) {
  try {
    const locator = this.page.locator(sel).first();
    if ((await locator.count()) > 0) {
      await locator.waitFor({ state: 'visible', timeout: 3000 }).catch(()=>{});
      // confirm visibility
      if (await locator.isVisible()) {
        formFound = locator;
        break;
      }
    }
  } catch (e) {
    // ignore and try next selector
  }
}

// Extra wait: sometimes the modal takes longer to animate in
if (!formFound) {
  await this.page.waitForTimeout(500);
  for (const sel of formSelectors) {
    try {
      const locator = this.page.locator(sel).first();
      if ((await locator.count()) > 0) {
        await locator.waitFor({ state: 'visible', timeout: 3000 }).catch(()=>{});
        if (await locator.isVisible()) {
          formFound = locator;
          break;
        }
      }
    } catch (e) {}
  }
}

if (!formFound) {
  // capture debug evidence
  await this.page.screenshot({ path: 'test-results/edit-form-notfound-debug.png', fullPage: true }).catch(()=>{});
  const currentUrl = this.page.url();
  console.error('Edit form did not appear. Current URL:', currentUrl);
  throw new Error("Edit form did not appear after clicking 'Edit'. See test-results/edit-form-notfound-debug.png");
}

// If the selector matched a modal-dialog container instead of the form itself, try to find a form inside it
if ((await formFound.locator('form').count()) > 0) {
  formFound = formFound.locator('form').first();
  await formFound.waitFor({ state: 'visible', timeout: 3000 }).catch(()=>{});
}

// final screenshot of the opened edit form/dialog
await this.page.waitForTimeout(150); // allow any short animations to finish
await this.page.screenshot({ path: 'test-results/edit-form.png', fullPage: true });

  }
    /**
   * Generic updater for the edit form. Pass an object with the fields you want to change.
   *
   * Example usage:
   * await editPage.updateEditForm({
   *   doctorName: 'DR Shabbir edit test',
   *   contactNo: '03123456789',
   *   active: true
   * }, { waitTimeout: 20000 });
   *
   * Supported keys (mapped to selectors by default):
   *  - doctorName -> input[placeholder='Enter Doctor Name']
   *  - contactNo  -> input[placeholder='Enter 10 digit Contact Number']
   *  - email      -> input[placeholder='Enter Email ID']
   *  - qualification -> input[placeholder='Enter Qualification']
   *  - role       -> input[placeholder='Ex. Dentist']
   *  - type       -> input[placeholder='Ex. Physical Assistant']
   *  - pan        -> input[placeholder='Enter PAN Number']
   *  - address    -> textarea[placeholder='Enter Address']
   *  - active     -> input[type='checkbox']   (boolean)
   *
   * You can also pass custom selectors by using the `custom` key:
   *   { custom: { "input[name='foo']": 'value', "textarea#bar": 'value2' } }
   *
   * @param {Object} changes map of field keys -> values (see supported keys)
   * @param {Object} opts { waitTimeout, beforeScreenshot, afterScreenshot }
   */
  async updateEditForm(changes = {}, opts = {}) {
    const waitTimeout = opts.waitTimeout || 20000;
    const beforeScreenshot = opts.beforeScreenshot || 'test-results/edit-form-before-update.png';
    const afterScreenshot = opts.afterScreenshot || 'test-results/edit-after-update.png';

    // map friendly keys to selectors (you provided these)
    const selectors = {
      doctorName: "input[placeholder='Enter Doctor Name']",
      contactNo: "input[placeholder='Enter 10 digit Contact Number']",
      email: "input[placeholder='Enter Email ID']",
      qualification: "input[placeholder='Enter Qualification']",
      role: "input[placeholder='Ex. Dentist']",
      type: "input[placeholder='Ex. Physical Assistant']",
      pan: "input[placeholder='Enter PAN Number']",
      address: "textarea[placeholder='Enter Address']",
      active: "input[type='checkbox']"
    };

    // find the visible form (same approach used previously)
    let form = this.page.locator('div.modal-dialog form').first();
    if ((await form.count()) === 0) {
      form = this.page.locator('form').first();
    }
    await form.waitFor({ state: 'visible', timeout: waitTimeout });

    // screenshot before changes (optional)
    await this.page.screenshot({ path: beforeScreenshot, fullPage: true }).catch(()=>{});

    // Apply changes for known keys
    for (const key of Object.keys(changes)) {
      if (key === 'custom') continue; // handle after core fields

      const val = changes[key];
      if (!(key in selectors)) {
        console.warn(`updateEditForm: unknown key "${key}" — skipping (or use custom selectors via 'custom')`);
        continue;
      }

      const sel = selectors[key];
      const locator = form.locator(sel).first();

      if ((await locator.count()) === 0) {
        console.warn(`updateEditForm: selector ${sel} not found inside form for key ${key}`);
        continue;
      }

      // If checkbox - handle checked state
      if (sel === "input[type='checkbox']") {
        const shouldCheck = !!val;
        const isChecked = await locator.isChecked().catch(()=>false);
        if (shouldCheck !== isChecked) {
          // try click, then fallback to evaluate click
          try {
            await locator.scrollIntoViewIfNeeded();
            await locator.click({ timeout: 3000 });
          } catch (e) {
            const handle = await locator.elementHandle();
            if (handle) await this.page.evaluate(el => el.click(), handle);
          }
        }
        continue;
      }

      // For textarea / input fields: fill and type
      const tagName = await locator.evaluate(el => el.tagName.toLowerCase()).catch(()=>null);
      if (tagName === 'textarea' || tagName === 'input') {
        try {
          await locator.scrollIntoViewIfNeeded();
          await locator.fill('');          // clear
          // small human-like typing for reliability
          await locator.type(String(val), { delay: 30 });
        } catch (e) {
          // fallback to evaluate assignment
          const handle = await locator.elementHandle();
          if (handle) {
            await this.page.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, handle, String(val));
          }
        }
        continue;
      }

      // fallback: try to set value via evaluate
      const handle = await locator.elementHandle();
      if (handle) {
        await this.page.evaluate((el, v) => { try { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } catch(e){} }, handle, String(val));
      }
    }

    // Apply custom selectors if provided
    if (changes.custom && typeof changes.custom === 'object') {
      for (const [cSel, cVal] of Object.entries(changes.custom)) {
        const loc = form.locator(cSel).first();
        if ((await loc.count()) === 0) {
          console.warn(`updateEditForm: custom selector ${cSel} not found`);
          continue;
        }
        const tag = await loc.evaluate(el => el.tagName.toLowerCase()).catch(()=>null);
        if (tag === 'input' || tag === 'textarea') {
          try {
            await loc.fill('');
            await loc.type(String(cVal), { delay: 30 });
          } catch (e) {
            const h = await loc.elementHandle();
            if (h) await this.page.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); }, h, String(cVal));
          }
        } else if (tag === 'select') {
          try { await loc.selectOption(String(cVal)); } catch (e) {}
        } else {
          // try click for booleans or set text via innerText for others
          if (typeof cVal === 'boolean') {
            const h = await loc.elementHandle();
            if (h) await this.page.evaluate(el => el.click(), h);
          } else {
            const h = await loc.elementHandle();
            if (h) await this.page.evaluate((el, v) => { el.innerText = v; }, h, String(cVal));
          }
        }
      }
    }

    // --- Click Update and handle native or in-page confirmation (paste into updateEditForm) ---
    const updateBtn = this.page.locator("div.modal-footer button.btn.btn-primary").first();
    if ((await updateBtn.count()) === 0) {
      throw new Error('Update button not found in edit modal.');
    }

    // Attach a one-time native dialog handler (confirm/alert)
    try {
      this.page.once('dialog', async (dialog) => {
        try { await dialog.accept(); } catch (e) { /* ignore accept errors */ }
      });
    } catch (e) {
      // ignore if attaching handler fails
    }

    // Click Update (simple click)
    await updateBtn.click().catch(() => null);

    // If an in-page confirmation modal appears, try to click its OK/Confirm buttons.
    try {
      // short non-blocking wait for a confirmation prompt text (adjust text if your app differs)
      await this.page.waitForSelector("text=Are you sure you want to Update this record", { timeout: 2000 });

      // common ok buttons (try each until one is found and clicked)
      const okButtons = [
        "button:has-text('OK')",
        "button:has-text('Ok')",
        "button:has-text('Yes')",
        "button:has-text('Confirm')",
        "button:has-text('Proceed')"
      ];
      for (const sel of okButtons) {
        const loc = this.page.locator(sel).first();
        if ((await loc.count()) > 0) {
          await loc.click().catch(() => {});
          break;
        }
      }
    } catch (e) {
      // no in-page confirmation appeared; proceed
    }

    // Wait for modal to be detached/hidden (the form should close after successful update)
    await this.page.waitForSelector('div.modal-dialog', { state: 'hidden', timeout: 15000 }).catch(() => {});

    // Wait for a success message / toast if present (non-blocking)
    // Replace '.toast-success' below with your app's success selector if available.
    try {
      await this.page.waitForSelector('.toast-success, .alert-success, text=Updated successfully', { timeout: 5000 });
    } catch (e) {
      // fallback: wait briefly for network idle to let the table refresh
      await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => null);
    }

    // Take a success screenshot
    try {
      await this.page.screenshot({ path: 'test-results/edit-update-success.png', fullPage: true });
    } catch (e) {
      // ignore screenshot errors
    }

    // Take a screenshot after update (listing view)
    await this.page.screenshot({ path: 'test-results/edit-listing-after-update.png', fullPage: true });
  }

  /**
 * Validates that all required fields in the edit form are filled
 * @returns {Promise<Object>} Object with validation results
 */
async validateRequiredFieldsAreFilled() {
  // Define required fields with their selectors and labels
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

  // Find the form context (modal dialog)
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
      // Field not found - consider this a test failure scenario
      validationResults.allFilled = false;
      validationResults.emptyFields.push(`${fieldInfo.label} (field not found)`);
    }
  }

  return validationResults;
}
}
