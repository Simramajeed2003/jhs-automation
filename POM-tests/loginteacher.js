// POM-tests/loginteacher.js
import { expect } from '@playwright/test';

export class LoginTeacher {
  constructor(page) {
    this.page = page;
    this.loginUrl = 'https://jhs-test.beyondvision.biz/teacher/alogin?type=false';
    this.usernameSelector = '#login-username';
    this.passwordSelector = '#login-password';
    this.submitSelector = "button[type='submit']";
  }

  async openAndScreenshot(path = 'test-results/login-page.png', timeout = 12000) {
    await this.page.goto(this.loginUrl, { waitUntil: 'domcontentloaded', timeout });
    await this.page.waitForSelector(this.usernameSelector, { timeout: 8000 });
    await this.page.screenshot({ path, fullPage: true });
    return path;
  }

  async loginAndCapture(username = '20433355', password = 'hussain5152', screenshotPath = 'test-results/teacher-dashboard.png') {
    try {
      // increase navigation timeout for slow pages
      this.page.setDefaultNavigationTimeout(120000); // 120 seconds
      this.page.setDefaultTimeout(120000); // also raise general wait timeout

      // navigate to login page
      await this.page.goto(this.loginUrl, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await this.page.waitForSelector(this.usernameSelector, { timeout: 8000 });

      // fill credentials
      await this.page.fill(this.usernameSelector, String(username));
      await this.page.fill(this.passwordSelector, String(password));

      // click submit and wait for dashboard navigation
      await Promise.all([
        this.page.waitForURL('**/teacher/home', { timeout: 60000 }),
        this.page.click(this.submitSelector),
      ]);

      await this.page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
      await this.page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
      return screenshotPath;
    } catch (err) {
      try {
        await this.page.screenshot({ path: 'test-results/login-failure.png', fullPage: true });
        const fs = require('fs');
        fs.writeFileSync('test-results/login-failure.html', await this.page.content());
      } catch (e) {
        // ignore
      }
      throw err;
    }
  }
}
