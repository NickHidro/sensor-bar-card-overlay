// Fork additions: layers drawn inside the filled part of a bar, and a second
// value pill. Kept apart from normalize.js so upstream merges stay small.
import {
  getFiniteNumber, normalizeDecimalPlaces, normalizeOptionalEnabled, normalizeStructuredResolvableValue,
} from './normalize.js';

export const RESERVE_STYLES = Object.freeze(['shade', 'hatch', 'solid']);
export const RESERVE_DEFAULT_COLORS = Object.freeze({ shade: '#616161', hatch: '#616161', solid: '#d9776f' });
export const RESERVE_DEFAULT_OPACITY = 60;
export const ALLOCATION_DEFAULTS = Object.freeze({ inset: 3, color: '#2196f3', overlap_color: '#9c27b0' });
export const OVERLAY_KEYS = Object.freeze(['reserve', 'allocation', 'extra_value']);

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const hasValue = value => value !== undefined && value !== null && value !== '';

/** Own object, inherited normalized object, or null when neither scope uses it. */
function scopes(entityConfig, cardConfig, key) {
  const raw = entityConfig?.[key];
  const inherited = cardConfig?._normalized && isObject(cardConfig[key]) ? cardConfig[key] : null;
  if (raw === null || raw === false) return null;
  if (raw !== undefined && !isObject(raw)) return { raw: {}, inherited, invalid: true };
  if (raw === undefined && !inherited) return null;
  return { raw: raw ?? {}, inherited, invalid: false };
}

function normalizeEntityOnly(raw, inherited) {
  return normalizeStructuredResolvableValue(
    raw === undefined ? undefined : raw === null || raw === '' ? null : { entity: raw }, inherited, null);
}

function pickColor(raw, inherited) {
  return typeof raw === 'string' && raw.trim() ? raw.trim() : inherited ?? null;
}

function normalizePrecision(raw, inherited) {
  if (!hasValue(raw)) return { precision: inherited ?? null };
  const precision = normalizeDecimalPlaces(raw);
  return precision === null ? { precision: inherited ?? null, precision_invalid: true } : { precision };
}

function base({ raw, inherited, invalid }) {
  return {
    enabled: normalizeOptionalEnabled(raw.enabled) ?? inherited?.enabled ?? true,
    ...(invalid ? { structure_invalid: true } : {}),
  };
}

export function normalizeReserveConfig(entityConfig, cardConfig) {
  const scope = scopes(entityConfig, cardConfig, 'reserve');
  if (!scope) return null;
  const { raw, inherited } = scope;
  const opacity = getFiniteNumber(raw.opacity);
  const opacityValid = !hasValue(raw.opacity) || Number.isFinite(opacity) && opacity >= 0 && opacity <= 100;
  const styleValid = !hasValue(raw.style) || RESERVE_STYLES.includes(raw.style);
  return {
    ...base(scope),
    amount: normalizeStructuredResolvableValue(raw.amount, inherited?.amount, null, { allowPercent: true }),
    style: hasValue(raw.style) && styleValid ? raw.style : inherited?.style ?? 'shade',
    // null keeps the style's own default, so changing only the style also changes the color.
    color: pickColor(raw.color, inherited?.color),
    border: typeof raw.border === 'boolean' ? raw.border : inherited?.border ?? true,
    // How strongly `shade` covers the bar's own color.
    opacity: hasValue(raw.opacity) && opacityValid ? opacity : inherited?.opacity ?? RESERVE_DEFAULT_OPACITY,
    ...(styleValid ? {} : { style_invalid: true }),
    ...(opacityValid ? {} : { opacity_invalid: true }),
  };
}

export function normalizeAllocationConfig(entityConfig, cardConfig) {
  const scope = scopes(entityConfig, cardConfig, 'allocation');
  if (!scope) return null;
  const { raw, inherited } = scope;
  const inset = getFiniteNumber(raw.inset);
  const insetValid = !hasValue(raw.inset) || Number.isFinite(inset) && inset >= 0;
  const label = isObject(raw.label) ? raw.label : {};
  const parent = inherited?.label;
  const flag = (value, fallback) => typeof value === 'boolean' ? value : fallback;
  return {
    ...base(scope),
    amount: normalizeStructuredResolvableValue(raw.amount, inherited?.amount, null, { allowPercent: true }),
    inset: hasValue(raw.inset) && insetValid ? inset : inherited?.inset ?? ALLOCATION_DEFAULTS.inset,
    color: pickColor(raw.color, inherited?.color) ?? ALLOCATION_DEFAULTS.color,
    overlap_color: pickColor(raw.overlap_color, inherited?.overlap_color) ?? ALLOCATION_DEFAULTS.overlap_color,
    label: {
      show: flag(label.show, parent?.show ?? false),
      text: typeof label.text === 'string' ? label.text : parent?.text ?? null,
      source: normalizeEntityOnly(label.entity, parent?.source),
      show_value: flag(label.show_value, parent?.show_value ?? true),
      show_unit: flag(label.show_unit, parent?.show_unit ?? true),
      ...normalizePrecision(label.precision, parent?.precision),
    },
    ...(insetValid ? {} : { inset_invalid: true }),
  };
}

export function normalizeExtraValueConfig(entityConfig, cardConfig) {
  const scope = scopes(entityConfig, cardConfig, 'extra_value');
  if (!scope) return null;
  const { raw, inherited } = scope;
  return {
    ...base(scope),
    source: normalizeEntityOnly(raw.entity, inherited?.source),
    text: typeof raw.text === 'string' ? raw.text : inherited?.text ?? null,
    ...normalizePrecision(raw.precision, inherited?.precision),
  };
}

/** Replace the raw keys on an already-spread normalized scope. */
export function applyOverlayConfig(normalized, rawConfig, cardConfig) {
  for (const [key, normalize] of [
    ['reserve', normalizeReserveConfig], ['allocation', normalizeAllocationConfig], ['extra_value', normalizeExtraValueConfig],
  ]) {
    const value = normalize(rawConfig, cardConfig);
    if (value) normalized[key] = value;
    else delete normalized[key];
  }
}

export function getOverlayEntities(config) {
  return [config?.reserve?.amount?.entity, config?.allocation?.amount?.entity,
    config?.allocation?.label?.source?.entity, config?.extra_value?.source?.entity];
}

const hasSource = source => !!source && (!!source.entity || hasValue(source.fixed) || Number.isFinite(source.percent));

export function validateOverlayConfig(config, path, entity, warn) {
  for (const key of OVERLAY_KEYS) {
    const value = config?.[key];
    if (!value) continue;
    const at = `${path}.${key}`;
    if (value.structure_invalid) { warn(`${key}.invalid_structure`, `${key} must be an object; ignoring it.`, at, entity); continue; }
    const source = key === 'extra_value' ? value.source : value.amount;
    const sourcePath = key === 'extra_value' ? `${at}.entity` : `${at}.amount`;
    if (source?.entity_invalid) {
      warn('source.invalid_entity_source', 'Entity source must be an entity ID or `{ id: entity_id, attribute: attribute_name }`.', sourcePath, entity);
    } else if (value.enabled && path !== 'card' && !hasSource(source)) {
      warn(`${key}.missing_source`, key === 'extra_value'
        ? 'extra_value needs an entity.' : `${key} needs an amount: a fixed value, a percentage or an entity.`, sourcePath, entity);
    }
    if (value.precision_invalid || value.label?.precision_invalid) {
      warn(`${key}.invalid_precision`, 'Precision must be a whole number from 0 to 20; ignoring it.',
        `${at}${key === 'allocation' ? '.label' : ''}.precision`, entity);
    }
    if (value.label?.source?.entity_invalid) {
      warn('source.invalid_entity_source', 'Label entity must be an entity ID or `{ id: entity_id, attribute: attribute_name }`.', `${at}.label.entity`, entity);
    }
  }
  if (config?.reserve?.style_invalid) {
    warn('reserve.invalid_style', 'Reserve style must be `shade`, `hatch` or `solid`; using the inherited or default style.', `${path}.reserve.style`, entity);
  }
  if (config?.reserve?.opacity_invalid) {
    warn('reserve.invalid_opacity', 'Reserve opacity must be from 0 to 100; using the inherited or default opacity.', `${path}.reserve.opacity`, entity);
  }
  if (config?.allocation?.inset_invalid) {
    warn('allocation.invalid_inset', 'Allocation inset must be 0 or more pixels; using the inherited or default inset.', `${path}.allocation.inset`, entity);
  }
  if (path === 'card') return;
  const drawn = ['reserve', 'allocation'].filter(key => config?.[key]?.enabled);
  const baseline = config?.baseline?.enabled !== false && hasSource(config?.baseline?.at);
  if (drawn.length && (baseline || config?.bar?.needle?.show === true)) {
    warn('overlays.unsupported_mode', `${drawn.join(' and ')} cannot be drawn on a bar with a Baseline or a Needle.`, path, entity);
  }
  if (config?.extra_value?.enabled && config?.layout?.label?.position !== 'inside') {
    warn('extra_value.needs_inside_label', 'extra_value is shown only when the label position is `inside`.', `${path}.extra_value`, entity);
  }
}
