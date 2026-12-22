// Fork addition: sizes and text for the layers drawn inside a bar's fill.
import { ALLOCATION_DEFAULTS, RESERVE_DEFAULT_COLORS } from '../config/overlays.js';
import { getFiniteNumber } from '../config/normalize.js';
import { getNormalizedResolvableNumericValue, resolveEntitySource } from '../config/resolve.js';
import { createMarkerLabelPresentation } from '../utils/format.js';
import { safeCssColor } from '../utils/css-values.js';

const MIN_PILL_WIDTH = 8;
// The fill's own corner radius (.bar-track and getRevealCornerRadii).
const BAR_RADIUS = 6;
const round = value => Number(value.toFixed(4));

/** An amount is a size on the scale, not a position: min and direction don't matter. */
function resolveAmount(hass, source, range) {
  const value = getNormalizedResolvableNumericValue(hass, source, 0, range);
  if (!Number.isFinite(value) || value <= 0) return { value: Number.isFinite(value) ? value : null, percent: 0 };
  return { value, percent: Math.min(100, value / range * 100) };
}

function resolveLabelSource(hass, source) {
  if (!source?.entity) return null;
  const { found, available, attributeFound, value, stateObj } = resolveEntitySource(hass, source.entity, source.attribute);
  if (!found || !available || !attributeFound || value === null || value === undefined || String(value).trim() === '') return { value: null, unit: '' };
  return { value: getFiniteNumber(value) ?? String(value),
    unit: source.attribute ? '' : stateObj?.attributes?.unit_of_measurement ?? '' };
}

/** Entity-dependent part, resolved with the row. Undefined when nothing is configured. */
export function resolveRowOverlays(hass, config, { min, max, unit = '', decimal = null } = {}) {
  const { reserve, allocation, extra_value: extra } = config ?? {};
  if (!reserve?.enabled && !allocation?.enabled && !extra?.enabled) return undefined;
  const range = max - min || 1;
  const locale = hass?.locale ?? null;
  const allocated = allocation?.enabled ? resolveAmount(hass, allocation.amount, range) : null;
  let label = '';
  if (allocated?.percent > 0 && allocation.label.show) {
    const own = resolveLabelSource(hass, allocation.label.source);
    label = createMarkerLabelPresentation(own ? own.value : allocated.value, own ? own.unit : unit,
      allocation.label.precision ?? decimal, {
        text: allocation.label.text, showValue: allocation.label.show_value,
        showUnit: allocation.label.show_unit && (own ? own.value : allocated.value) !== null,
      }, locale).text;
  }
  const extraSource = extra?.enabled ? resolveLabelSource(hass, extra.source) : null;
  return {
    reservePercent: reserve?.enabled ? resolveAmount(hass, reserve.amount, range).percent : 0,
    allocationPercent: allocated?.percent ?? 0,
    allocationLabel: label,
    extraText: extraSource && extraSource.value !== null
      ? [createMarkerLabelPresentation(extraSource.value, extraSource.unit, extra.precision ?? decimal, {}, locale).text,
        extra.text?.trim()].filter(Boolean).join(' ')
      : '',
  };
}

/** Geometry relative to the drawn fill, which may run in either direction. */
export function buildOverlayModel(overlays, config, geometry, { needleActive = false } = {}) {
  if (!config?.reserve?.enabled && !config?.allocation?.enabled) return undefined;
  const drawable = !!overlays && !needleActive && !!geometry && !geometry.usesBaseline && !geometry.hidden;
  const reversed = geometry?.endpointSemantics?.left === 'value';
  const [anchor, far] = reversed ? ['right', 'left'] : ['left', 'right'];
  const fill = drawable ? geometry.end - geometry.start : 0;
  const reservePercent = drawable ? round(Math.min(100, overlays.reservePercent)) : 0;
  const model = {};
  if (config.reserve?.enabled) {
    const { style, color, opacity, border } = config.reserve;
    const fallback = RESERVE_DEFAULT_COLORS[style];
    // Follow the fill's corners: only the outer end is round, or both ends when the reserve covers the fill.
    const outer = `${BAR_RADIUS}px`;
    const inner = reservePercent >= fill ? outer : '0';
    const reserveRadius = reversed ? `${inner} ${outer} ${outer} ${inner}` : `${outer} ${inner} ${inner} ${outer}`;
    model.reserve = {
      style,
      // Ends at the value when the reserve is larger, so its border closes there.
      css: reservePercent > 0
        ? `${anchor}:0;width:${round(Math.min(fill, reservePercent))}%;border-radius:${reserveRadius};--sbco-reserve-color:${safeCssColor(color, fallback)};${style === 'shade' ? `--sbco-reserve-opacity:${opacity}%;` : ''}${border ? '' : 'border:0;'}`
        : 'display:none;',
    };
  }
  if (config.allocation?.enabled) {
    const { inset, color, overlap_color: overlapColor } = config.allocation;
    const amount = drawable ? Math.min(fill, overlays.allocationPercent) : 0;
    const start = round(fill - amount);
    const end = round(fill);
    // Start edge, held back so a tiny amount stays visible, and never past the fill's start.
    const startEdge = `max(${inset}px, min(calc(${start}% + ${inset}px), calc(${end}% - ${inset + MIN_PILL_WIDTH}px)))`;
    const endEdge = `calc(${round(100 - end)}% + ${inset}px)`;
    const vertical = `min(${inset}px, 40%)`;
    // Concentric with the fill's corners, so the gap keeps one width around them.
    const radius = `${Math.max(1, BAR_RADIUS - inset)}px`;
    const edges = reversed ? { right: startEdge, left: endEdge } : { right: endEdge, left: startEdge };
    model.allocation = {
      css: amount > 0
        ? `clip-path:inset(${vertical} ${edges.right} ${vertical} ${edges.left} round ${radius});background:${safeCssColor(color, ALLOCATION_DEFAULTS.color)};`
        : 'display:none;',
      overlapCss: `${anchor}:0;${far}:auto;width:${reservePercent}%;background:${safeCssColor(overlapColor, ALLOCATION_DEFAULTS.overlap_color)};`,
      label: amount > 0 ? overlays.allocationLabel : '',
      labelCss: `left:${edges.left};right:${edges.right};`,
    };
  }
  return model;
}
