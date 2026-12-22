// Fork addition: editor groups for reserve, allocation and extra_value.
// Every control routes through data-overlay (the config key) and data-prop (the
// path inside it), so Card and Entity scopes share one handler.
import { deletePathValue, getPathValue, isObject, normalizeDecimalValue, normalizeNumberValue,
  pruneEmptyObjectsInTarget, setPathValue } from '../shared/editor-config.js';
import { escapeAttribute, normalizeEditorColorValue, renderColorInput, renderEntitySourceInput, syncColorInput } from '../shared/editor-controls.js';
import { readResolvableSourceParts, updateResolvableSourceParts, writeResolvableSourceParts } from '../shared/resolvable-source.js';
import { renderResolvableSourceControls } from '../shared/resolvable-source-controls.js';
import { ALLOCATION_DEFAULTS, RESERVE_DEFAULT_COLORS, RESERVE_DEFAULT_OPACITY, RESERVE_STYLES } from '../../config/overlays.js';

export const OVERLAY_GROUPS = Object.freeze([
  { key: 'reserve', title: 'Reserve (unusable part)', toggle: 'Show the reserve' },
  { key: 'allocation', title: 'Allocation pill', toggle: 'Show the allocation pill' },
  { key: 'extra_value', title: 'Second value', toggle: 'Show a second value in the bar' },
]);

// Names used in the note about entities that override the card-wide settings.
const SETTING_NAMES = Object.freeze({
  reserve: { enabled: 'on/off switch', amount: 'amount', style: 'style', color: 'color', opacity: 'strength', border: 'border' },
  allocation: { enabled: 'on/off switch', amount: 'amount', inset: 'gap', color: 'color', overlap_color: 'overlap color', label: 'label' },
  extra_value: { enabled: 'on/off switch', entity: 'entity', text: 'text', precision: 'decimals' },
});

const TEXT_PROPS = new Set(['text', 'label.text']);
const PRECISION_PROPS = new Set(['precision', 'label.precision']);
const COLOR_PROPS = new Set(['color', 'overlap_color']);
const ENTITY_PROPS = new Set(['entity', 'label.entity']);

export class OverlaysSection {
  constructor(context) { this.context = context; }

  _id(scope, key, prop) {
    return `${scope.type === 'entity' ? `entity-${scope.index}-` : ''}overlay-${key}-${prop}`.replace(/[._]/g, '-');
  }

  _own(scope, key) {
    const value = this.context.read(scope, [key]);
    return isObject(value) ? value : undefined;
  }

  hasOverride(scope, key) { return this.context.read(scope, [key]) !== undefined; }

  /** The scope's own value, else the card's when editing an entity. */
  _value(scope, key, prop) {
    const path = prop.split('.');
    const own = getPathValue(this._own(scope, key), path);
    if (own !== undefined || scope.type !== 'entity') return own;
    return getPathValue(this._own({ type: 'card' }, key), path);
  }

  isEnabled(scope, key) {
    const raw = this.context.read(scope, [key]);
    if (raw === undefined) return scope.type === 'entity' ? this.isEnabled({ type: 'card' }, key) : false;
    if (!isObject(raw)) return false;
    return (this._value(scope, key, 'enabled') ?? true) !== false;
  }

  /** Entity values win over the card's, so say which ones the card-wide controls can't change. */
  getOverrideNote(key) {
    const rows = this.context.read({ type: 'card' }, ['entities']);
    return (Array.isArray(rows) ? rows : []).map(row => {
      if (!isObject(row) || row[key] === undefined) return '';
      const name = row.name || row.entity || 'An entity';
      if (!isObject(row[key])) return `${name} turns this off under Overrides.`;
      const own = Object.entries(SETTING_NAMES[key]).filter(([prop]) => row[key][prop] !== undefined).map(([, label]) => label);
      if (!own.length) return '';
      const list = own.length > 1 ? `${own.slice(0, -1).join(', ')} and ${own.at(-1)}` : own[0];
      return `${name} sets its own ${list} under Overrides, so changes here don't affect ${own.length > 1 ? 'those' : 'that'}.`;
    }).filter(Boolean).join(' ');
  }

  _reserveStyle(scope) {
    const style = this._value(scope, 'reserve', 'style');
    return RESERVE_STYLES.includes(style) ? style : 'shade';
  }

  _defaultColor(scope, key, prop) {
    return key === 'reserve' ? RESERVE_DEFAULT_COLORS[this._reserveStyle(scope)] : ALLOCATION_DEFAULTS[prop];
  }

  _source(scope, key) { return readResolvableSourceParts(this._value(scope, key, 'amount')); }

  _entityId(value) { return isObject(value) ? value.id ?? '' : value ?? ''; }

  getSummary(scope, key) {
    if (scope.type === 'entity' && !this.hasOverride(scope, key)) return 'Inherited';
    if (!this.isEnabled(scope, key)) return 'Off';
    const source = key === 'extra_value' ? { entity: this._entityId(this._value(scope, key, 'entity')) } : this._source(scope, key);
    return source.entity || (source.fixed !== undefined ? String(source.fixed)
      : Number.isFinite(source.percent) ? `${source.percent}%` : 'On');
  }

  _set(scope, key, prop, value, options) {
    const path = [key, ...prop.split('.')];
    return this.context.mutate(scope, target => {
      const next = isObject(target?.[key]) || target?.[key] === undefined ? target : deletePathValue(target, [key]);
      if (value !== undefined) return setPathValue(next, path, value);
      let cleared = deletePathValue(next, path);
      if (path.length > 2) cleared = pruneEmptyObjectsInTarget(cleared, path.slice(0, -1));
      return pruneEmptyObjectsInTarget(cleared, [key]);
    }, options);
  }

  handleField({ target, kind, value }) {
    if (!kind?.startsWith('overlay-')) return false;
    const { overlay: key, prop, index } = target.dataset;
    const scope = index === 'card' ? { type: 'card' } : { type: 'entity', index: Number(index) };
    if (prop === 'inherit') {
      if (value) this.context.mutate(scope, entry => deletePathValue(entry, [key]), { rerender: true });
      else this._set(scope, key, 'enabled', this.isEnabled(scope, key), { rerender: true });
    } else if (prop === 'amount.value' || prop === 'amount.entity') {
      const { valid, parts } = updateResolvableSourceParts(this._source(scope, key), prop.slice(7), value);
      if (!valid) return true;
      const source = writeResolvableSourceParts(parts);
      this._set(scope, key, 'amount', Object.keys(source).length ? source : undefined);
    } else if (ENTITY_PROPS.has(prop)) {
      this._set(scope, key, prop, String(value ?? '').trim() || undefined);
    } else if (PRECISION_PROPS.has(prop)) {
      this._set(scope, key, prop, normalizeDecimalValue(value) ?? undefined);
    } else if (prop === 'opacity') {
      const opacity = normalizeNumberValue(value);
      this._set(scope, key, prop, opacity === null ? undefined : Math.min(100, Math.max(0, opacity)));
    } else if (prop === 'inset') {
      const inset = normalizeNumberValue(value);
      this._set(scope, key, prop, inset === null ? undefined : Math.max(0, inset));
    } else if (COLOR_PROPS.has(prop)) {
      this._set(scope, key, prop, normalizeEditorColorValue(value) || undefined);
    } else if (TEXT_PROPS.has(prop)) {
      this._set(scope, key, prop, String(value ?? '') || undefined);
    } else if (prop === 'style') {
      this._set(scope, key, prop, value);
    } else {
      this._set(scope, key, prop, !!value);
    }
    return true;
  }

  /** Current value for an entity picker owned by this section. */
  getPickerValue(picker) {
    const { overlay: key, prop, index } = picker.dataset;
    const scope = index === 'card' ? { type: 'card' } : { type: 'entity', index: Number(index) };
    return prop === 'amount.entity' ? this._source(scope, key).entity ?? '' : this._entityId(this._value(scope, key, prop));
  }

  /** Reflect edits made elsewhere in the form without remounting controls. */
  sync(root, scope, { setText, setChecked, colorOptions } = {}) {
    for (const { key } of OVERLAY_GROUPS) {
      const summaryId = scope.type === 'entity'
        ? `entity-${scope.index}-group-overlay-${key}-summary` : `card-group-overlay-${key}-summary`;
      setText?.(summaryId, this.getSummary(scope, key));
      setChecked?.(this._id(scope, key, 'enabled'), this.isEnabled(scope, key));
      if (scope.type === 'entity') setChecked?.(this._id(scope, key, 'inherit'), !this.hasOverride(scope, key));
      else {
        const note = root?.getElementById?.(this._id(scope, key, 'override-note'));
        if (note) {
          note.textContent = this.getOverrideNote(key);
          note.hidden = !note.textContent;
        }
      }
    }
    for (const [key, prop] of [['reserve', 'color'], ['allocation', 'color'], ['allocation', 'overlap_color']]) {
      const text = root?.getElementById?.(`${this._id(scope, key, prop)}-text-fallback`);
      if (text) text.placeholder = this._defaultColor(scope, key, prop);
      syncColorInput(root, this._id(scope, key, prop), this._value(scope, key, prop) ?? '',
        this._defaultColor(scope, key, prop), colorOptions);
    }
  }

  render(scope, key) {
    const index = scope.type === 'entity' ? scope.index : 'card';
    const id = prop => this._id(scope, key, prop);
    const route = (kind, prop) => `data-kind="overlay-${kind}" data-overlay="${key}" data-prop="${prop}" data-index="${index}"`;
    const extraDataset = prop => ({ overlay: key, prop });
    const check = (prop, label, checked) => `<div class="field-row"><div class="toggle">
        <input id="${id(prop)}" type="checkbox" ${route('toggle', prop)}${checked ? ' checked' : ''}>
        <label for="${id(prop)}">${label}</label>
      </div></div>`;
    const input = (kind, prop, label, attributes, placeholder = '') => `<div class="field-row">
        <label for="${id(prop)}">${label}</label>
        <input id="${id(prop)}" ${attributes} ${route(kind, prop)} value="${escapeAttribute(this._value(scope, key, prop) ?? '')}" placeholder="${escapeAttribute(placeholder)}">
      </div>`;
    const color = (prop, label) => `<div class="field-row"><label for="${id(prop)}">${label}</label>
        ${renderColorInput({ id: id(prop), kind: 'overlay-color', index, label, extraDataset: extraDataset(prop),
          value: this._value(scope, key, prop) ?? '', fallbackHex: this._defaultColor(scope, key, prop), placeholder: this._defaultColor(scope, key, prop) })}</div>`;
    const entity = (prop, label) => `<div class="field-row"><label>${label}</label>
        ${renderEntitySourceInput('overlay-entity', index, this._entityId(this._value(scope, key, prop)), 'sensor.example', extraDataset(prop))}</div>`;
    const amount = label => renderResolvableSourceControls({ source: this._source(scope, key), showAttribute: false,
      value: { id: id('amount-value'), kind: 'overlay-amount', index, extraDataset: extraDataset('amount.value') },
      entity: { kind: 'overlay-entity', index, extraDataset: extraDataset('amount.entity') },
      labels: { value: `${label} (fixed or fallback)`, entity: `${label} entity` } });
    const flag = (prop, fallback) => this._value(scope, key, prop) ?? fallback;
    const note = scope.type === 'entity' ? '' : this.getOverrideNote(key);
    const head = `${scope.type === 'entity' ? check('inherit', 'Inherit card settings', !this.hasOverride(scope, key))
      : `<div id="${id('override-note')}" class="section-note"${note ? '' : ' hidden'}>${escapeAttribute(note)}</div>`}
      ${check('enabled', OVERLAY_GROUPS.find(group => group.key === key).toggle, this.isEnabled(scope, key))}`;
    if (key === 'reserve') {
      const style = this._reserveStyle(scope);
      return `${head}
      <div class="section-note">Marks the start of the fill, up to this amount, as charge that can't be used.</div>
      ${amount('Reserve amount')}
      <div class="field-row"><label for="${id('style')}">Style</label>
        <select id="${id('style')}" ${route('select', 'style')}>
          <option value="shade"${style === 'shade' ? ' selected' : ''}>Greyed out, bar color shows through</option>
          <option value="hatch"${style === 'hatch' ? ' selected' : ''}>Diagonal lines over the bar color</option>
          <option value="solid"${style === 'solid' ? ' selected' : ''}>Solid color</option>
        </select></div>
      ${color('color', 'Reserve color')}
      ${input('number', 'opacity', 'Strength of the greyed-out style (%)', 'type="number" min="0" max="100" step="5"', String(RESERVE_DEFAULT_OPACITY))}
      ${check('border', 'Show border (greyed-out and diagonal line styles)', this._value(scope, key, 'border') ?? true)}`;
    }
    if (key === 'allocation') return `${head}
      <div class="section-note">A pill at the end of the fill, sized by this amount. The part that crosses the reserve uses the overlap color.</div>
      ${amount('Allocation amount')}
      ${input('number', 'inset', 'Gap around the pill (px)', 'type="number" min="0" step="1"', String(ALLOCATION_DEFAULTS.inset))}
      ${color('color', 'Pill color')}
      ${color('overlap_color', 'Overlap color')}
      ${check('label.show', 'Show pill label', flag('label.show', false))}
      <div class="section-note">The label is hidden when the pill is too short for it.</div>
      ${input('text', 'label.text', 'Label text', 'type="text"', 'optional')}
      ${entity('label.entity', 'Label value entity (default: the amount)')}
      ${check('label.show_value', 'Show value', flag('label.show_value', true))}
      ${check('label.show_unit', 'Show unit', flag('label.show_unit', true))}
      ${input('precision', 'label.precision', 'Label decimals', 'type="number" min="0" step="1"', 'inherit')}`;
    return `${head}
      <div class="section-note">A second pill after the main value. Needs the inside label position; it is hidden when the bar is too narrow.</div>
      ${entity('entity', 'Entity')}
      ${input('text', 'text', 'Text after the value', 'type="text"', 'optional, such as free')}
      ${input('precision', 'precision', 'Decimals', 'type="number" min="0" step="1"', 'inherit')}`;
  }
}
