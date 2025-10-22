import { expect } from '@playwright/test';

export class SearchPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
    // Primary selectors (CSS) and XPaths as requested
    this.heading = page.locator("h4.d-flex.align-items-center");
    this.headingXpath = page.locator("//h4[normalize-space()='Doctor Listing']");
    this.searchButton = page.locator('#searchButton');
    this.searchButtonXpath = page.locator("//button[@id='searchButton']");
    this.modalHeading = page.locator('.fs-4.fw-bold');
    this.modalHeadingXpath = page.locator("//div[@class='fs-4 fw-bold']");
  }

  /**
   * Verifies we're on the Doctor Listing page, opens the search modal,
   * asserts the modal heading, and captures a screenshot of the modal.
   * All waits use Playwright's built-in waiting via expect - no hard waits.
   */
  async verifyDoctorListingAndOpenSearch() {
    // First assertion: heading is visible and has expected text
    await expect(this.headingXpath).toBeVisible();
    await expect(this.headingXpath).toHaveText('Doctor Listing');

    // Second assertion: search button is visible
    await expect(this.searchButton).toBeVisible();

    // Click the search button (will open the modal)
    await this.searchButton.click();

    // Third assertion: modal heading is visible and reads 'Search'
    await expect(this.modalHeading).toBeVisible();
    await expect(this.modalHeading).toHaveText('Search');

    // Take screenshot using the same helper pattern as adddoc form
    await this.takeFormScreenshot('test-results/search-modal.png');
  }
  
  async takeFormScreenshot(path = 'test-results/search-modal.png') {
    await this.page.screenshot({ path, fullPage: true });
    return path;
  }
  /**
   * Click the Doctor field inside the open search modal, wait until the
   * dropdown/input shows aria-expanded='true', then take a screenshot.
   * Uses the same screenshot helper so files are saved under test-results.
   */
  async openDoctorDropdownAndScreenshot(screenshotPath = 'test-results/search-dropdown.png') {
    // Robustly click the doctor input inside the modal by choosing the first visible match.
    const modalInputSelector = "div.modal-dialog input[type='text']";
    const fallbackInputSelector = "input[type='text']";

    let clicked = false;

    // Helper to try clicking the first visible element from a locator
    const tryClickVisible = async selector => {
      const loc = this.page.locator(selector);
      const count = await loc.count();
      if (count === 0) return false;
      for (let i = 0; i < count; i++) {
        const el = loc.nth(i);
        if (await el.isVisible()) {
          await el.click({ timeout: 5000 }).catch(() => {});
          return true;
        }
      }
      return false;
    };

    clicked = await tryClickVisible(modalInputSelector);
    if (!clicked) clicked = await tryClickVisible(fallbackInputSelector);

    // Last-resort: use page.evaluate to find a visible input and click it (synchronous in page)
    if (!clicked) {
      await this.page.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll("input[type='text']"));
        for (const input of inputs) {
          const rect = input.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            try { input.click(); } catch (e) {}
            break;
          }
        }
      }).catch(() => {});
    }

    // Wait for the dropdown/input to indicate it's expanded (as requested)
    const expandedInput = this.page.locator("div[aria-expanded='true'] input[type='text']").first();
    await expandedInput.waitFor({ state: 'visible', timeout: 5000 });

    // Take screenshot using the same helper pattern as adddoc form
    await this.takeFormScreenshot(screenshotPath);

    // Type 'All' into the opened input and try to select the matching option
    await expandedInput.fill('All');

    // Prefer options inside the dropdown panel if present
    const panelOption = this.page.locator(".ng-dropdown-panel >> text=All").first();
    let optionFound = false;
    try {
      await panelOption.waitFor({ state: 'visible', timeout: 3000 });
      optionFound = true;
    } catch (e) {
      // fallback to any visible 'All' text
      const anyOption = this.page.locator("text=All").first();
      try {
        await anyOption.waitFor({ state: 'visible', timeout: 2000 });
        optionFound = true;
        // reuse variable
        panelOption = anyOption;
      } catch (e2) {
        optionFound = false;
      }
    }

    if (!optionFound) {
      console.error('Name "All" not found in dropdown');
      throw new Error('Name "All" not found in dropdown');
    }

    await panelOption.click().catch(() => {});

    // Wait for dropdown to close (aria-expanded no longer true) or panel detached
    await this.page.waitForSelector("div[aria-expanded='true'] input[type='text']", { state: 'hidden', timeout: 5000 }).catch(() => {});

    // Click the search button and wait for listings
    const searchBtn = this.page.locator('#btnSearch');
    await expect(searchBtn).toBeVisible();
    await Promise.all([
      this.page.waitForSelector('table tbody tr', { state: 'visible', timeout: 50000 }),
      searchBtn.click(),
    ]);
  }

  //2ND METHOD FOR SEARCH AND CAPTURE LISTING (TYPING NAME OF THE DOCTOR)


  async searchDoctorAndCaptureListing(searchText = 'playwright doctor', listingScreenshotPath = 'test-results/search-listing.png') {
  // Ensure the modal input is open / visible - reuse the same approach as above
  const modalInputSelector = "div.modal-dialog input[type='text']";
  const fallbackInputSelector = "input[type='text']";

  const tryOpenInput = async selector => {
    const loc = this.page.locator(selector);
    const count = await loc.count();
    if (count === 0) return false;
    for (let i = 0; i < count; i++) {
      const el = loc.nth(i);
      if (await el.isVisible()) {
        await el.click({ timeout: 5000 }).catch(() => {});
        return true;
      }
    }
    return false;
  };

  let opened = await tryOpenInput(modalInputSelector);
  if (!opened) opened = await tryOpenInput(fallbackInputSelector);

  if (!opened) {
    // last-resort try via evaluate
    await this.page.evaluate(() => {
      const inputs = Array.from(document.querySelectorAll("input[type='text']"));
      for (const input of inputs) {
        const rect = input.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          try { input.click(); } catch (e) {}
          break;
        }
      }
    }).catch(() => {});
  }

  // locate the expanded input that ng-select uses (aria-expanded true) or fallback to first visible text input
  let expandedInput = this.page.locator("div[aria-expanded='true'] input[type='text']").first();
  try {
    await expandedInput.waitFor({ state: 'visible', timeout: 3000 });
  } catch (e) {
    expandedInput = this.page.locator("input[type='text']").first();
    await expandedInput.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  }

  // Clear and type the search text (some ng-selects require typing to trigger async load)
  await expandedInput.fill('');
  await expandedInput.type(searchText, { delay: 60 });

  // common option containers (ng-select usually uses .ng-dropdown-panel .ng-option OR role=listbox)
  const panelOptions = this.page.locator(".ng-dropdown-panel .ng-option");
  const roleListboxOptions = this.page.locator("div[role='listbox'] .ng-option");
  const genericOptionByText = this.page.locator(`text="${searchText}"`).first();

  // Try to find the matching option and pick the FIRST one
  let matchingOption = null;
  try {
    // prefer panelOptions with partial match and take first()
    matchingOption = panelOptions.filter({ hasText: searchText }).first();
    await matchingOption.waitFor({ state: 'visible', timeout: 7000 });
  } catch (e1) {
    try {
      matchingOption = roleListboxOptions.filter({ hasText: searchText }).first();
      await matchingOption.waitFor({ state: 'visible', timeout: 3000 });
    } catch (e2) {
      try {
        // fallback: any visible element whose text contains searchText
        await genericOptionByText.waitFor({ state: 'visible', timeout: 3000 });
        matchingOption = genericOptionByText;
      } catch (e3) {
        matchingOption = null;
      }
    }
  }

  if (!matchingOption) {
    // capture screenshot to help debug selectors and fail gracefully
    await this.takeFormScreenshot('test-results/search-no-option-found.png');
    return { optionClicked: false, rowsFound: 0, listingScreenshotPath: null, selectedOptionText: null };
  }

  // Get the visible text of the first matching option (for later verification)
  let selectedOptionText = (await matchingOption.textContent()) || '';
  selectedOptionText = selectedOptionText.trim();

  // click the first matching option (we already used .first())
  await matchingOption.scrollIntoViewIfNeeded();
  await matchingOption.click().catch(() => {});

  // wait for dropdown to close (panel detached) or aria-expanded to hide
  await this.page.waitForSelector(".ng-dropdown-panel", { state: 'detached', timeout: 10000 }).catch(() => {});
  await this.page.waitForSelector("div[aria-expanded='true'] input[type='text']", { state: 'hidden', timeout: 10000 }).catch(() => {});

  // Click Search and wait for listing rows to appear for that specific name
  const searchBtn = this.page.locator('#btnSearch');
  await expect(searchBtn).toBeVisible();

  // click and wait for the row that contains the selectedOptionText
  const rowLocator = this.page.locator('table tbody tr').filter({ hasText: selectedOptionText }).first();

  await Promise.all([
    rowLocator.waitFor({ state: 'visible', timeout: 50000 }),
    searchBtn.click()
  ]).catch(async (err) => {
    // If waiting for a row with exact text fails, still wait for any row as a fallback and capture screenshot
    await this.page.waitForSelector('table tbody tr', { state: 'visible', timeout: 50000 }).catch(() => {});
  });

  // Count rows and screenshot the listing
  const rows = await this.page.locator('table tbody tr').count();
  await this.takeFormScreenshot(listingScreenshotPath);

  return { optionClicked: true, rowsFound: rows, listingScreenshotPath, selectedOptionText };
}

}
