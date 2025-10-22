import { expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';

export class ExportPage {
  /**
   * @param {import('@playwright/test').Page} page
   */
  constructor(page) {
    this.page = page;
    // Export button - uses the XPath you provided
    this.exportButton = this.page.locator("//button[normalize-space()='Export']");
    // A couple fallback CSS selectors (rare) - not required, main selector is xpath above
    this.exportButtonCss = this.page.locator("button:has-text('Export')");
    // Notification/toast candidate selectors (we will probe them)
    this.notificationSelectors = [
      '.toast',
      '.ngx-toastr',
      '.notification',
      '.alert',
      '[role="status"]',
      '.toastr',
      '.ant-notification',
    ];
  }

  /**
   * Clicks the Export button, waits for the download, saves it to downloadDir (absolute or relative),
   * waits for notification/toast at top and screenshots that (or full page if not found).
   *
   * @param {string} downloadDir - directory where downloaded file will be saved (will be created if missing)
   * @param {string} notifScreenshotPath - path to save notification screenshot
   * @param {number} timeoutMs - maximum time to wait for download (ms)
   * @returns {Promise<{ savedPath: string|null, screenshotPath: string, filename: string|null }>}
   */
  async exportAndSave(downloadDir = 'test-results/downloads', notifScreenshotPath = 'test-results/export-notification.png', timeoutMs = 60000) {
    // ensure download directory exists
    if (!fs.existsSync(downloadDir)) fs.mkdirSync(downloadDir, { recursive: true });

    // Choose the export button to click (prefer XPath locator)
    const btn = (await this.exportButton.count()) > 0 ? this.exportButton : this.exportButtonCss;

    await expect(btn).toBeVisible({ timeout: 10000 });

    // Start waiting for download before clicking the button
    const downloadPromise = this.page.waitForEvent('download', { timeout: timeoutMs });

    // click (normal click, fallback to force click if click fails)
    try {
      await btn.click();
    } catch (e) {
      // try a forced click if normal fails
      await btn.click({ force: true });
    }

    // Wait for the download event
    let download;
    try {
      download = await downloadPromise;
    } catch (e) {
      // if no download event fired within timeout, capture debug screenshot and throw
      await this.page.screenshot({ path: 'test-results/export-download-failed.png', fullPage: true }).catch(() => {});
      const htmlPath = 'test-results/export-download-failed.html';
      try { fs.writeFileSync(htmlPath, await this.page.content()); } catch (_) {}
      throw new Error(`No download detected within ${timeoutMs} ms. See test-results/export-download-failed.*`);
    }

    // suggested filename from server/browser
    const suggested = download.suggestedFilename();
    const saveAs = path.join(downloadDir, suggested || `export-${Date.now()}.xlsx`);

    // Save the file to disk
    try {
      // download.path() may be implementation-dependent; saveAs is preferred
      await download.saveAs(saveAs);
    } catch (e) {
      // fallback: try getting the temporary path and copy (best-effort)
      try {
        const tmpPath = await download.path();
        if (tmpPath) fs.copyFileSync(tmpPath, saveAs);
      } catch (e2) {
        // give up — still return null savedPath but keep screenshot logic
        console.warn('Could not save download via saveAs or copy:', e2);
      }
    }

    // Wait briefly for any notification/toast to appear (toast usually appears quickly)
    let notifFound = false;
    let notifLocator = null;
    for (const sel of this.notificationSelectors) {
      const loc = this.page.locator(sel);
      try {
        await loc.first().waitFor({ state: 'visible', timeout: 3000 });
        notifFound = true;
        notifLocator = loc.first();
        break;
      } catch (e) {
        // not found, try next
      }
    }

    // Additional attempt: common top notification using role=alert or aria-live
    if (!notifFound) {
      const alt = this.page.locator('[role="alert"], [aria-live="polite"], [aria-live="assertive"]');
      try {
        await alt.first().waitFor({ state: 'visible', timeout: 3000 });
        notifFound = true;
        notifLocator = alt.first();
      } catch (e) {}
    }

    // Take screenshot of the notification if found, else fall back to full-page screenshot
    if (notifFound && notifLocator) {
      try {
        await notifLocator.screenshot({ path: notifScreenshotPath });
      } catch (e) {
        // if direct element screenshot fails, fallback to full page
        await this.page.screenshot({ path: notifScreenshotPath, fullPage: false });
      }
    } else {
      // fallback: screenshot top of page area (attempt to crop by viewport top)
      try {
        await this.page.screenshot({ path: notifScreenshotPath, fullPage: false });
      } catch (e) {
        // final fallback: full page
        await this.page.screenshot({ path: notifScreenshotPath, fullPage: true }).catch(() => {});
      }
    }

    return { savedPath: fs.existsSync(saveAs) ? saveAs : null, screenshotPath: notifScreenshotPath, filename: suggested || null };
  }
}
