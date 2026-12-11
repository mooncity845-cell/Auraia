import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

let browser;
let server;
let url;

before(async () => {
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  url = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Preview did not start')), 10_000);
    server.once('error', reject);
    server.once('exit', code => reject(new Error('Preview exited with ' + code)));
    server.stdout.once('data', () => { clearTimeout(timeout); resolve(); });
    server.stderr.on('data', chunk => process.stderr.write(chunk));
  });
  browser = await chromium.launch({ executablePath: process.env.AURAIA_CHROMIUM || undefined });
});

after(async () => {
  await browser?.close();
  server?.kill();
});

async function withPage(run, options) {
  const page = await browser.newPage(options);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

test('French dashboard, all twelve routes and honest desktop-only controls', () => withPage(async page => {
  await page.goto(url);
  await page.getByRole('heading', { name: /Façonnez vos/ }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Nouveau projet' }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: 'Ouvrir un dossier' }).isDisabled(), true);
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  assert.equal(await nav.getByRole('link').count(), 12);
  for (const name of ['Projets', 'AI Workspace', 'Build Studio', 'Animation Studio', 'UI Studio', 'VFX Studio', 'Game Design', 'Skills', 'Outils MCP', 'Tests et optimisation', 'Paramètres']) {
    await nav.getByRole('link', { name, exact: true }).click();
    await page.getByRole('heading', { name, level: 1, exact: true }).waitFor();
  }
  await nav.getByRole('link', { name: 'Build Studio' }).click();
  await page.getByRole('heading', { name: 'Indisponible' }).waitFor();
  await page.goBack();
  await page.getByRole('heading', { name: 'Paramètres', level: 1 }).waitFor();
}));

test('preferences save and survive reload, including operating-system theme', () => withPage(async page => {
  await page.goto(url + '/#settings');
  await page.getByRole('radio', { name: 'Clair' }).check();
  await page.getByRole('combobox', { name: 'Langue' }).selectOption('en');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await page.getByText('Settings saved.').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  await page.reload();
  await page.getByRole('heading', { name: 'Settings', level: 1 }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.getByRole('radio', { name: 'Light' }).isChecked(), true);
  await page.getByRole('radio', { name: 'System' }).check();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await page.getByRole('button', { name: 'Passer en français' }).click();
  await page.getByRole('heading', { name: 'Paramètres', level: 1 }).waitFor();
}));

test('workspace contains four truthful regions and resizes via keyboard and pointer', () => withPage(async page => {
  await page.goto(url + '/#workspace');
  for (const name of ['Explorateur', 'Conversation', 'Activité des agents', 'Terminal']) {
    await page.getByRole('region', { name, exact: true }).waitFor();
  }
  assert.equal(await page.getByRole('textbox', { name: 'Commande du terminal' }).isDisabled(), true);
  const explorer = page.getByRole('separator', { name: 'Redimensionner l’explorateur' });
  await explorer.press('ArrowRight');
  assert.equal(await explorer.getAttribute('aria-valuenow'), '236');
  const terminal = page.getByRole('separator', { name: 'Redimensionner le terminal' });
  await terminal.press('ArrowUp');
  assert.equal(await terminal.getAttribute('aria-valuenow'), '206');
  const activity = page.getByRole('separator', { name: 'Redimensionner le panneau d’activité' });
  await activity.press('ArrowLeft');
  assert.equal(await activity.getAttribute('aria-valuenow'), '238');
  const sidebar = page.getByRole('separator', { name: 'Redimensionner la barre latérale' });
  const box = await sidebar.boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + 2, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 32, box.y + 100);
  await page.mouse.up();
  assert.equal(await sidebar.getAttribute('aria-valuenow'), '264');
}));

test('narrow preview keeps pages within the viewport', () => withPage(async page => {
  for (const route of ['/','/#workspace','/#settings']) {
    await page.goto(url + route);
    await page.getByRole('heading', { level: 1 }).waitFor();
    assert.equal(await page.evaluate(() => {
      const area = document.querySelector('main');
      return area.scrollWidth <= area.clientWidth;
    }), true);
  }
}, { viewport: { width: 390, height: 844 } }));
