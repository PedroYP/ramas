import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const localChrome = process.platform === 'win32'
  && existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe');
const channel = process.env.PLAYWRIGHT_CHANNEL || (localChrome ? 'chrome' : undefined);
const venvPython = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python';
const python = existsSync(venvPython) ? '"' + resolve(venvPython) + '"' : 'python';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:4199',
    channel,
    viewport: { width: 1440, height: 960 },
    // Animations are decorative; the same state must be reachable without them.
    reducedMotion: 'reduce',
    trace: 'retain-on-failure'
  },
  webServer: [{
    command: python + ' -m backend.tests.browser_server',
    url: 'http://127.0.0.1:8799/api/metadata',
    reuseExistingServer: false,
    timeout: 30_000
  }, {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4199 --strictPort',
    env: { RAMAS_API_ORIGIN: 'http://127.0.0.1:8799' },
    url: 'http://127.0.0.1:4199',
    reuseExistingServer: false,
    timeout: 30_000
  }]
});
