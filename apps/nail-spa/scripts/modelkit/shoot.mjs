// Render GLB views headlessly. Usage: node shoot.mjs <out.png> "<query string>" [more pairs...]
import { chromium } from 'playwright-core';
import path from 'node:path';
import { startServer } from './server.mjs';

const server = await startServer();
const exe = path.join(process.env.USERPROFILE, 'AppData/Local/ms-playwright/chromium-1140/chrome-win/chrome.exe');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const args = process.argv.slice(2);
try {
  for (let i = 0; i < args.length; i += 2) {
    const page = await browser.newPage();
    page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
    page.on('pageerror', (e) => console.log('pageerror:', e.message));
    await page.goto(`http://localhost:8799/?${args[i + 1]}`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
    const info = await page.evaluate(() => window.__info);
    await page.locator('canvas').screenshot({ path: args[i] });
    console.log(path.basename(args[i]), JSON.stringify(info));
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
