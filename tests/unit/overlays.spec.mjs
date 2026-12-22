import { describe, expect, it } from 'vitest';
import { normalizeCardConfig } from '../../src/config/normalize.js';
import { validateNormalizedConfig } from '../../src/config/validate.js';
import { buildRowViewModel } from '../../src/view-model/row-view-model.js';
import { buildBarRenderModel } from '../../src/view-model/bar-render-model.js';
import { renderBar } from '../../src/render/bar-renderer.js';
import { createDomEditorFixture, dispatchDomEvent } from '../support/dom-editor-fixture.mjs';

const state = (value, unit = '%') => ({ state: String(value), attributes: { unit_of_measurement: unit } });
const entity = (extra = {}) => ({ entity: 'sensor.charge', layout: { label: { position: 'inside' } },
  reserve: { amount: { entity: 'sensor.reserve' } }, allocation: { amount: { entity: 'sensor.need' } }, ...extra });
const normalize = (row, card = {}) => normalizeCardConfig({ ...card, entities: [row] }).entities[0];

function model(row, { charge = 82, reserve = 19, need = 24, ...states } = {}, card) {
  const config = normalize(row, card);
  const hass = { locale: { language: 'en', number_format: 'language' }, states: { 'sensor.charge': state(charge),
    'sensor.reserve': state(reserve), 'sensor.need': state(need), ...states } };
  const view = buildRowViewModel({ hass, entityConfig: config, entityState: hass.states['sensor.charge'] });
  return { view, bar: buildBarRenderModel(view, config, { height: '38px' }) };
}

describe('overlay configuration', () => {
  it('adds nothing to a bar that does not use overlays', () => {
    const { view, bar } = model({ entity: 'sensor.charge' });
    expect(view.overlays).toBeUndefined();
    expect(bar).not.toHaveProperty('overlays');
    expect(renderBar(bar)).not.toMatch(/bar-reserve|bar-allocation/);
  });

  it('applies defaults and inherits each property from the card', () => {
    const card = { reserve: { amount: 19, color: '#111111' }, allocation: { inset: 5, label: { show: true, text: 'Car' } } };
    const row = normalize({ entity: 'sensor.x', reserve: { style: 'solid' }, allocation: { amount: '10%', label: { precision: 1 } } }, card);
    expect(row.reserve).toMatchObject({ enabled: true, amount: { fixed: 19 }, style: 'solid', color: '#111111' });
    expect(row.allocation).toMatchObject({ amount: { percent: 10 }, inset: 5, color: '#2196f3', overlap_color: '#9c27b0',
      label: { show: true, text: 'Car', show_value: true, precision: 1 } });
    expect(normalize({ entity: 'sensor.x', reserve: null }, card).reserve).toBeUndefined();
    expect(normalize({ entity: 'sensor.x', reserve: { enabled: false } }, card).reserve.enabled).toBe(false);
  });

  it('reports invalid settings and unsupported combinations', () => {
    const codes = row => validateNormalizedConfig(normalizeCardConfig({ entities: [row] })).warnings.map(issue => issue.code);
    expect(codes(entity())).toEqual([]);
    expect(codes({ entity: 'sensor.x', reserve: { amount: 5, style: 'dots', opacity: 140 }, allocation: { amount: 5, inset: -1 } }))
      .toEqual(['reserve.invalid_style', 'reserve.invalid_opacity', 'allocation.invalid_inset']);
    expect(codes({ entity: 'sensor.x', reserve: {}, allocation: 5 })).toEqual(['reserve.missing_source', 'allocation.invalid_structure']);
    expect(codes(entity({ baseline: 0 }))).toContain('overlays.unsupported_mode');
    expect(codes({ entity: 'sensor.x', extra_value: { entity: 'sensor.y' } })).toEqual(['extra_value.needs_inside_label']);
  });
});

describe('overlay geometry', () => {
  it('sizes the reserve from the start and the allocation back from the value', () => {
    const { bar } = model(entity());
    expect(bar.overlays.reserve).toEqual({ style: 'shade', css: 'left:0;width:19%;border-radius:6px 0 0 6px;--sbco-reserve-color:#616161;--sbco-reserve-opacity:60%;' });
    const styled = reserve => model(entity({ reserve: { amount: 19, ...reserve } })).bar.overlays.reserve;
    expect(styled({ opacity: 40 }).css).toContain('--sbco-reserve-opacity:40%;');
    expect(styled({}).css).not.toContain('border:0;');
    expect(styled({ border: false }).css).toMatch(/border:0;$/);
    expect(styled({ style: 'hatch' })).toEqual({ style: 'hatch', css: 'left:0;width:19%;border-radius:6px 0 0 6px;--sbco-reserve-color:#616161;' });
    expect(bar.overlays.allocation.css).toBe('clip-path:inset(min(3px, 40%) calc(18% + 3px) min(3px, 40%) max(3px, min(calc(58% + 3px), calc(82% - 11px))) round 3px);background:#2196f3;');
    expect(bar.overlays.allocation.overlapCss).toBe('left:0;right:auto;width:19%;background:#9c27b0;');
  });

  it('treats amounts as sizes on scales that do not start at zero', () => {
    const { view } = model(entity({ scale: { min: 50, max: 150 }, reserve: { amount: 20 }, allocation: { amount: '10%' } }), { charge: 100 });
    expect(view.overlays).toMatchObject({ reservePercent: 20, allocationPercent: 10 });
  });

  it('clamps an allocation larger than the whole charge to the fill', () => {
    expect(model(entity(), { charge: 12 }).bar.overlays.allocation.css).toContain('min(calc(0% + 3px), calc(12% - 11px))');
  });

  it('ends the reserve at the value and rounds both ends when it covers the fill', () => {
    expect(model(entity(), { charge: 12 }).bar.overlays.reserve.css).toContain('width:12%;border-radius:6px 6px 6px 6px;');
  });

  it('keeps the pill corners concentric with the bar for any gap', () => {
    const radius = inset => model(entity({ allocation: { amount: 24, inset } })).bar.overlays.allocation.css.match(/round (\S+)\)/)[1];
    expect([0, 2, 3, 5, 10].map(radius)).toEqual(['6px', '4px', '3px', '1px', '1px']);
  });

  it('mirrors on a reversed bar', () => {
    const { bar } = model(entity({ scale: { direction: 'reverse' }, bar: { direction: 'reverse' } }));
    expect(bar.overlays.reserve.css).toContain('right:0;width:19%');
    expect(bar.overlays.allocation.css).toContain('inset(min(3px, 40%) max(3px, min(calc(58% + 3px), calc(82% - 11px))) min(3px, 40%) calc(18% + 3px)');
  });

  it.each([
    ['zero amounts', entity(), { reserve: 0, need: 0 }],
    ['negative amounts', entity(), { reserve: -5, need: -5 }],
    ['unavailable amounts', entity(), { reserve: 'unavailable', need: 'unknown' }],
    ['an unavailable value', entity(), { charge: 'unavailable' }],
    ['an empty bar', entity(), { charge: 0 }],
    ['a needle', entity({ bar: { needle: true } }), {}],
    ['a baseline', entity({ baseline: 50 }), {}],
  ])('hides both layers for %s', (_name, row, states) => {
    const { bar } = model(row, states);
    expect(bar.overlays.reserve.css).toBe('display:none;');
    expect(bar.overlays.allocation.css).toBe('display:none;');
  });

  it('ignores unsafe colors and escapes label text', () => {
    const { bar } = model(entity({ allocation: { amount: 24, color: 'red;}', label: { show: true, text: '<b>', show_value: false } } }));
    expect(bar.overlays.allocation.css).toContain('background:#2196f3;');
    expect(renderBar(bar)).toContain('&lt;b&gt;');
  });
});

describe('overlay text', () => {
  it('labels the pill with its amount or another entity', () => {
    const label = (options, states) => model(entity({ allocation: { amount: { entity: 'sensor.need' }, label: { show: true, ...options } } }), states).view.overlays.allocationLabel;
    expect(label({ text: 'TARS' })).toBe('TARS 24 %');
    expect(label({ text: 'TARS', entity: 'sensor.kwh', precision: 1 }, { 'sensor.kwh': state(12, 'kWh') })).toBe('TARS 12.0 kWh');
    expect(label({ text: 'TARS', entity: 'sensor.gone' })).toBe('TARS');
    expect(label({ show: false })).toBe('');
  });

  it('formats the second value and drops it when unavailable', () => {
    const row = entity({ extra_value: { entity: 'sensor.free', text: 'free', precision: 1 } });
    expect(model(row, { 'sensor.free': state(32.24, 'kWh') }).view.overlays.extraText).toBe('32.2 kWh free');
    expect(model(row, { 'sensor.free': state('unavailable', 'kWh') }).view.overlays.extraText).toBe('');
  });
});

describe('overlay editor', () => {
  async function open(config) {
    const { editor } = await createDomEditorFixture();
    const events = [];
    editor.addEventListener('config-changed', event => events.push(event.detail.config));
    editor.setConfig(config);
    const edit = (selector, value, type = 'change') => {
      const control = editor.shadowRoot.querySelector(selector);
      if (control.type === 'checkbox') control.checked = value; else control.value = value;
      dispatchDomEvent(control, type);
    };
    return { editor, edit, latest: () => JSON.parse(JSON.stringify(events.at(-1) ?? null)) };
  }

  it('writes every per-entity setting and keeps the rest of the row', async () => {
    const { edit, latest } = await open({ type: 'custom:sensor-bar-card-overlay', entities: [{ entity: 'sensor.charge', name: 'Charge' }] });
    edit('#entity-0-overlay-reserve-enabled', true);
    edit('[data-overlay="reserve"][data-prop="amount.entity"][data-index="0"]', 'sensor.reserve');
    edit('#entity-0-overlay-reserve-style', 'solid');
    edit('#entity-0-overlay-reserve-opacity', '45');
    edit('#entity-0-overlay-reserve-border', false);
    edit('[data-overlay="allocation"][data-prop="amount.entity"][data-index="0"]', 'sensor.need');
    edit('#entity-0-overlay-allocation-inset', '5');
    edit('#entity-0-overlay-allocation-overlap-color', '#112233');
    edit('#entity-0-overlay-allocation-label-show', true);
    edit('#entity-0-overlay-allocation-label-text', 'TARS');
    edit('#entity-0-overlay-allocation-label-precision', '1');
    edit('[data-overlay="extra_value"][data-prop="entity"][data-index="0"]', 'sensor.free');
    edit('#entity-0-overlay-extra-value-text', 'free');
    expect(latest().entities).toEqual([{ entity: 'sensor.charge', name: 'Charge',
      reserve: { enabled: true, amount: { entity: 'sensor.reserve' }, style: 'solid', opacity: 45, border: false },
      allocation: { amount: { entity: 'sensor.need' }, inset: 5, overlap_color: '#112233', label: { show: true, text: 'TARS', precision: 1 } },
      extra_value: { entity: 'sensor.free', text: 'free' } }]);
  });

  it('says which card-wide settings an entity overrides, and keeps that current', async () => {
    const { editor, edit } = await open({ type: 'custom:sensor-bar-card-overlay', allocation: { inset: 5 },
      entities: [{ entity: 'sensor.charge', name: 'Charge <1>', allocation: { amount: 10, inset: 3 } }, { entity: 'sensor.other', reserve: null }] });
    const note = key => editor.shadowRoot.querySelector(`#overlay-${key}-override-note`);
    expect(note('allocation').textContent).toBe("Charge <1> sets its own amount and gap under Overrides, so changes here don't affect those.");
    expect(note('allocation').hidden).toBe(false);
    expect(note('reserve').textContent).toBe('sensor.other turns this off under Overrides.');
    expect(note('extra-value').hidden).toBe(true);
    edit('#entity-0-overlay-allocation-inset', '');
    expect(note('allocation').textContent).toBe("Charge <1> sets its own amount under Overrides, so changes here don't affect that.");
  });

  it('shows inherited values, and inheriting again removes the override', async () => {
    const { editor, edit, latest } = await open({ type: 'custom:sensor-bar-card-overlay',
      allocation: { amount: 10, inset: 7 }, entities: [{ entity: 'sensor.charge' }] });
    const inset = () => editor.shadowRoot.querySelector('#entity-0-overlay-allocation-inset');
    expect(inset().value).toBe('7');
    expect(editor.shadowRoot.querySelector('#entity-0-overlay-allocation-inherit').checked).toBe(true);
    edit('#entity-0-overlay-allocation-inset', '2');
    expect(latest().entities[0].allocation).toEqual({ inset: 2 });
    expect(editor.shadowRoot.querySelector('#entity-0-overlay-allocation-inherit').checked).toBe(false);
    edit('#entity-0-overlay-allocation-inherit', true);
    expect(latest().entities[0].allocation).toBeUndefined();
    expect(latest().allocation).toEqual({ amount: 10, inset: 7 });
  });
});
