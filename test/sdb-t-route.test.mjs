import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const routePath = '/products/automotive/sdb-t';
const legacyPage = '325Automotive.aspx';

function read(relativePath) {
  return readFileSync(path.join(rootDir, relativePath), 'utf8');
}

function assertContains(relativePath, expected) {
  assert.match(read(relativePath), new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
}

test('SDB-T scraped content is reachable from generated routes and redirects', () => {
  const scraped = JSON.parse(read('src/data/scraped/325Automotive.json'));

  assert.equal(scraped.page, legacyPage);
  assert.match(scraped.h1, /^SDB-T\b/);

  assertContains('src/data/url-map.ts', `'${legacyPage}': '${routePath}'`);
  assertContains('scripts/generate-pages.mjs', `'${legacyPage}': '${routePath}'`);
  assertContains('scripts/generate-redirects.mjs', `'${legacyPage}': '${routePath}'`);
  assertContains('src/data/navigation.ts', `{ label: 'SDB-T', href: '${routePath}' }`);
  assertContains('src/pages/products/automotive/sdb-t.astro', `getPage('${routePath}')`);
  assertContains('redirects.web.config', `<action type="Redirect" url="${routePath}/" redirectType="Permanent" />`);
});
