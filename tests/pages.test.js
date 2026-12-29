const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const handler = require('../server');

const site = 'https://quickdrop11.vercel.app';
const pages = [
  ['/', 'public/index.html'],
  ['/what-is-quick-drop-11', 'public/what-is-quick-drop-11.html'],
  ['/share-text-between-devices', 'public/share-text-between-devices.html'],
  ['/4-digit-code-clipboard', 'public/4-digit-code-clipboard.html'],
  ['/11-hour-expiry', 'public/11-hour-expiry.html']
];

function visible(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

function meta(html, attr, key) {
  const match = html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`));
  assert.ok(match, `missing ${attr}=${key}`);
  return match[1];
}

function get(url) {
  return new Promise((resolve) => {
    const res = {
      status: 200,
      headers: {},
      writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
      end(body) { resolve({ status: this.status, headers: this.headers, body: body ? String(body) : '' }); }
    };
    handler({ method: 'GET', url, headers: {} }, res);
  });
}

test('robots.txt allows the site and points at the sitemap', () => {
  const robots = fs.readFileSync('public/robots.txt', 'utf8');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, new RegExp(`^Sitemap: ${site}/sitemap.xml$`, 'm'));
  assert.doesNotMatch(robots, /Disallow/i);
  assert.doesNotMatch(robots, /noindex/i);
});

test('sitemap lists only the stable pages', () => {
  const xml = fs.readFileSync('public/sitemap.xml', 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(locs, pages.map(([route]) => route === '/' ? `${site}/` : site + route));
});

test('stable pages are indexable HTML with matching structured data', () => {
  const seen = new Set();
  for (const [route, file] of pages) {
    const html = fs.readFileSync(file, 'utf8');
    const text = visible(html);
    assert.doesNotMatch(html, /noindex/i);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(title.includes('Quick Drop 11'));
    assert.ok(!seen.has(title), 'duplicate title ' + title);
    seen.add(title);
    const description = meta(html, 'name', 'description');
    assert.ok(description.length > 40 && description.length <= 180);
    const canonical = route === '/' ? `${site}/` : site + route;
    assert.match(html, new RegExp(`<link rel="canonical" href="${canonical}">`));
    assert.equal(meta(html, 'property', 'og:type'), 'website');
    assert.equal(meta(html, 'property', 'og:site_name'), 'Quick Drop 11');
    assert.equal(meta(html, 'property', 'og:image'), `${site}/og.png`);
    assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image');
    assert.match(html, /alt="Quick Drop 11"/);
    assert.match(text, /Quick Drop 11/);
    assert.match(text, /QuickDrop/);
    for (const block of html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      const data = JSON.parse(block.replace(/<\/?script[^>]*>/g, ''));
      const nodes = data['@graph'] || [data];
      for (const node of nodes) {
        if (node['@type'] === 'WebApplication') {
          assert.equal(node.name, 'Quick Drop 11');
          assert.equal(node.alternateName, 'QuickDrop');
          assert.ok(text.includes(node.description), file + ' hides its WebApplication description');
        }
        if (node['@type'] === 'FAQPage') {
          for (const question of node.mainEntity) {
            assert.ok(text.includes(question.name), file + ' hides question ' + question.name);
            assert.ok(text.includes(question.acceptedAnswer.text), file + ' hides answer ' + question.name);
          }
        }
      }
    }
  }
  const home = fs.readFileSync('public/index.html', 'utf8');
  assert.match(visible(home), /Quick Drop 11 \(QuickDrop\) is a temporary way to share text, images, and PDFs between devices, with a 4-digit code, no account, a 5 MB limit, gone after 11 hours, usable as a clipboard between a phone and a computer\./);
  assert.match(home, /id="textInput"/);
  assert.match(home, /id="addBtn"/);
  assert.doesNotMatch(visible(home) + visible(fs.readFileSync('public/share-text-between-devices.html', 'utf8')), /autocomplete/i);
});

test('phone layout rules wrap the header, search and share cards', () => {
  const css = fs.readFileSync('public/style.css', 'utf8');
  assert.match(css, /\.compact-heading \{[^}]*flex-wrap:\s*wrap/);
  assert.match(css, /@media \(max-width:640px\) \{[\s\S]*\.share-heading-right \{[^}]*width:\s*100%/);
  assert.match(css, /@media \(max-width: 640px\) \{[\s\S]*\.search-box \{\s*flex:\s*1 1 100%/);
  const script = fs.readFileSync('public/script.js', 'utf8');
  assert.match(script, /indexedDB/);
  assert.match(script, /fileInIdb/);
});

test('the local server serves clean page URLs and the sitemap', async () => {
  const robots = await get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.headers['Content-Type'], /text\/plain/);
  assert.match(robots.body, /Sitemap: https:\/\/quickdrop11\.vercel\.app\/sitemap\.xml/);
  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers['Content-Type'], /application\/xml/);
  assert.match(sitemap.body, /what-is-quick-drop-11/);
  const page = await get('/11-hour-expiry');
  assert.equal(page.status, 200);
  assert.match(page.headers['Content-Type'], /text\/html/);
  assert.match(page.body, /How a share expires after 11 hours/);
  const missing = await get('/share/1234');
  assert.equal(missing.status, 404);
});
