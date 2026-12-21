const { test, expect } = require('./visual-test.cjs');

const row = { entity: 'sensor.charge', name: 'Combined Charge', scale: { min: 0, max: 100 }, bar: { animated: false },
  reserve: { amount: { entity: 'sensor.reserve' } }, allocation: { amount: { entity: 'sensor.need' } },
  extra_value: { entity: 'sensor.free', text: 'free', precision: 1 } };
const states = (charge, need) => ({
  'sensor.charge': { state: String(charge), attributes: { unit_of_measurement: '%' } },
  'sensor.reserve': { state: '20', attributes: { unit_of_measurement: '%' } },
  'sensor.need': { state: String(need), attributes: { unit_of_measurement: '%' } },
  'sensor.free': { state: '32.2', attributes: { unit_of_measurement: 'kWh' } },
});

// Colors are sampled from a screenshot: the layers are clipped, so their boxes say nothing.
async function sample(page, points) {
  const track = page.locator('sensor-bar-card-overlay .bar-track');
  const { width } = await track.boundingBox();
  const png = (await track.screenshot()).toString('base64');
  return page.evaluate(async ({ png, points, width }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const ratio = image.width / width;
    return points.map(([percent, offset, y]) => [...context.getImageData(
      Math.round((percent / 100 * width + offset) * ratio), Math.round(y * ratio), 1, 1).data].slice(0, 3).join(','));
  }, { png, points, width });
}

async function mount(page, charge, need, extra = {}, reserve = {}) {
  await page.goto('/tests/visual/fixtures/harness.html');
  await page.evaluate(async ({ config, states }) => { await window.__sbcpRenderCard({ config, states }); }, {
    config: { easter_eggs: 'never', layout: { label: { position: 'off' } }, entities: [{ ...row, ...extra,
      reserve: { ...row.reserve, style: 'solid', color: '#ff0000', ...reserve }, bar: { animated: false, paint: { fill_style: 'solid', color: '#00ff00' } },
      allocation: { ...row.allocation, color: '#0000ff', overlap_color: '#ff00ff' }, extra_value: undefined }] },
    states: states(charge, need),
  });
}

test('overlays: pill is inset on all sides and changes color where it crosses the reserve', async ({ page }) => {
  await mount(page, 40, 30);
  // The pill spans 10%..40%, the reserve 0..20%; the bar is 38px high.
  expect(await sample(page, [[5, 0, 19], [15, 10, 19], [30, 0, 19], [40, -2, 19], [30, 0, 1], [30, 0, 36], [40, 4, 19]]))
    .toEqual(['255,0,0', '255,0,255', '0,0,255', '0,255,0', '0,255,0', '0,255,0', expect.not.stringMatching('^0,255,0$')]);
});

test('overlays: the default reserve style greys the bar color and lets it show through', async ({ page }) => {
  await mount(page, 80, 0, {}, { style: undefined, color: '#000000', opacity: 60 });
  const [shaded, plain] = await sample(page, [[10, 0, 19], [50, 0, 19]]);
  expect(plain).toBe('0,255,0');
  const [red, green, blue] = shaded.split(',').map(Number);
  expect([red, blue]).toEqual([0, 0]);
  expect(Math.abs(green - 102)).toBeLessThanOrEqual(2);
});

test('overlays: pill stays clear of the reserve when the usable part is large enough', async ({ page }) => {
  await mount(page, 80, 30);
  expect(await sample(page, [[10, 0, 19], [35, 0, 19], [65, 0, 19], [80, -2, 19]]))
    .toEqual(['255,0,0', '0,255,0', '0,0,255', '0,255,0']);
});

test('overlays: layers patch in place when the sensors change', async ({ page }) => {
  await mount(page, 80, 30);
  const result = await page.evaluate(next => {
    const card = document.querySelector('sensor-bar-card-overlay');
    const node = card.shadowRoot.querySelector('.bar-allocation-layer');
    card.hass = { ...card._hass, states: next };
    return { same: node === card.shadowRoot.querySelector('.bar-allocation-layer'), display: getComputedStyle(node).display };
  }, states(80, 0));
  expect(result).toEqual({ same: true, display: 'none' });
});

test('overlays: second value sits after the value and gives way on a narrow bar', async ({ page }) => {
  await page.goto('/tests/visual/fixtures/harness.html');
  const read = width => page.evaluate(async ({ width, row, states }) => {
    document.querySelector('#mount').style.width = `${width}px`;
    const card = await window.__sbcpRenderCard({ width, hass: { states, locale: { language: 'en', number_format: 'language' } }, config: { easter_eggs: 'never', layout: { label: { position: 'inside' } }, entities: [row] } });
    await new Promise(resolve => setTimeout(resolve, 150));
    const box = name => card.shadowRoot.querySelector(`.${name}`).getBoundingClientRect();
    const [name, value, extra] = ['inside-name', 'inside-value', 'inside-extra'].map(box);
    return { text: card.shadowRoot.querySelector('.inside-extra').textContent, shown: extra.width > 0, valueShown: value.width > 0,
      ordered: name.right <= value.left && value.right <= extra.left };
  }, { width, row, states: states(35.8, 23.9) });
  expect(await read(420)).toEqual({ text: '32.2 kWh free', shown: true, valueShown: true, ordered: true });
  expect(await read(200)).toMatchObject({ shown: false, valueShown: true });
});

test('overlays: hatching lines all have the same thickness', async ({ page }) => {
  await page.goto('/tests/visual/fixtures/harness.html');
  await page.evaluate(async () => {
    await window.__sbcpRenderCard({ width: 400, states: { 'sensor.charge': { state: '90', attributes: {} } },
      config: { easter_eggs: 'never', layout: { label: { position: 'off' } }, entities: [{ entity: 'sensor.charge', icon: false,
        bar: { animated: false, paint: { fill_style: 'solid', color: '#ffffff' } }, reserve: { amount: 70, style: 'hatch', color: '#000000' } }] } });
  });
  const png = (await page.locator('sensor-bar-card-overlay .bar-track').screenshot()).toString('base64');
  const widths = await page.evaluate(async source => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(8, 12, 180, 1).data;
    const lines = [];
    let sum = 0;
    for (let x = 0; x < 180; x += 1) {
      const ink = 1 - pixels[x * 4] / 255;
      if (ink > 0.02) sum += ink;
      else if (sum) { lines.push(sum); sum = 0; }
    }
    return lines.slice(1, -1);
  }, png);
  expect(widths.length).toBeGreaterThan(10);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.2);
});
