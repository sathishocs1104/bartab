import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { manifestFor, renderIcon } from '../src/services/pwa.js';

test('bar manifests use independent origins and versioned branding', () => {
  const a = manifestFor({ name: 'The Neighborhood', logo: '' });
  const b = manifestFor({ name: 'Unwind', logo: '' });
  assert.equal(a.name, 'The Neighborhood');
  assert.equal(b.short_name, 'Unwind');
  assert.notEqual(new URL(a.id, 'https://theneighborhood.example').href, new URL(b.id, 'https://unwind.example').href);
  assert.notEqual(a.icons[0].src, b.icons[0].src);
  assert.equal(a.start_url, '/staff/login');
  assert.equal(a.scope, '/');
  assert.equal(a.display, 'standalone');
});
test('uploaded non-square logo becomes real square PNG icons at all required sizes', async () => {
  const logo = await sharp({ create: { width: 80, height: 40, channels: 3, background: '#ff0000' } }).png().toBuffer();
  for (const size of [180, 192, 512]) {
    const icon = await renderIcon({ name: 'Test', logo: `data:image/png;base64,${logo.toString('base64')}` }, size);
    const metadata = await sharp(icon).metadata();
    assert.equal(metadata.width, size);
    assert.equal(metadata.height, size);
    assert.equal(metadata.format, 'png');
  }
});
test('missing logos produce distinct name-based icons', async () => {
  const a = await renderIcon({ name: 'Neighborhood' }, 192);
  const b = await renderIcon({ name: 'Unwind' }, 192);
  assert.notDeepEqual(a, b);
});
