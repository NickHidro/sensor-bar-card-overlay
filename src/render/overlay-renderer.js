// Fork addition: DOM for the reserve layer and the allocation pill. Both live
// inside .bar-fill-reveal, so the fill's own clip and animation apply to them.
import { escapeHtml } from '../utils/dom.js';

const NODES = [
  ['reserve', 'bar-reserve-layer'],
  ['allocation', 'bar-allocation-layer'],
];

function allocationContent(allocation) {
  return `<div class="bar-allocation-overlap" style="${escapeHtml(allocation.overlapCss)}"></div>`
    + `<div class="bar-allocation-label" style="${escapeHtml(allocation.labelCss)}"><span>${escapeHtml(allocation.label)}</span></div>`;
}

export function renderOverlays(overlays) {
  return NODES.map(([key, className]) => {
    const layer = overlays?.[key];
    if (!layer) return '';
    return `
                  <div class="${className}"${key === 'reserve' ? ` data-style="${escapeHtml(layer.style)}"` : ''} style="${escapeHtml(layer.css)}">${key === 'allocation' ? allocationContent(layer) : ''}</div>`;
  }).join('');
}

const hasClass = (node, name) => node.className === name;
const setStyle = (node, css) => { if (node.getAttribute('style') !== css) node.setAttribute('style', css); };

export function patchOverlays(reveal, overlays) {
  for (const [key, className] of NODES) {
    const layer = overlays?.[key];
    let node = [...reveal.children].find(child => hasClass(child, className));
    if (!layer) { node?.remove(); continue; }
    if (!node) {
      node = reveal.ownerDocument.createElement('div');
      node.className = className;
      if (key === 'allocation') node.innerHTML = allocationContent(layer);
      const allocation = [...reveal.children].find(child => hasClass(child, 'bar-allocation-layer'));
      reveal.insertBefore(node, key === 'reserve' ? allocation ?? null : null);
    }
    setStyle(node, layer.css);
    if (key === 'reserve') {
      if (node.dataset.style !== layer.style) node.dataset.style = layer.style;
      continue;
    }
    setStyle(node.children[0], layer.overlapCss);
    setStyle(node.children[1], layer.labelCss);
    const text = node.children[1].firstElementChild;
    if (text.textContent !== layer.label) text.textContent = layer.label;
  }
}

const transition = 'var(--sbcp-reveal-duration, 600ms) cubic-bezier(0.4,0,0.2,1)';

export const overlayStyles = `
        .bar-reserve-layer,
        .bar-allocation-layer {
          position: absolute;
          top: 0;
          bottom: 0;
          pointer-events: none;
          z-index: 3;
        }
        .bar-reserve-layer {
          background: var(--sbco-reserve-color);
          transition: width ${transition};
        }
        .bar-reserve-layer[data-style="hatch"] {
          box-sizing: border-box;
          border: 1px solid var(--sbco-reserve-color);
          background:
            repeating-linear-gradient(45deg, var(--sbco-reserve-color) 0 1.5px, transparent 1.5px 7px),
            repeating-linear-gradient(-45deg, var(--sbco-reserve-color) 0 1.5px, transparent 1.5px 7px);
        }
        .bar-allocation-layer {
          left: 0;
          right: 0;
          z-index: 4;
          transition: clip-path ${transition};
        }
        .bar-allocation-overlap {
          position: absolute;
          top: 0;
          bottom: 0;
          transition: width ${transition};
        }
        .bar-allocation-label {
          position: absolute;
          top: 50%;
          height: 14px;
          margin-top: -7px;
          padding: 0 6px;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          overflow: hidden;
          color: #fff;
          font-size: 11px;
          font-weight: 600;
          line-height: 14px;
          white-space: nowrap;
          transition: left ${transition}, right ${transition};
        }
        /* Text that doesn't fit wraps under this strut and out of view, so it is never cut in half. */
        .bar-allocation-label::before {
          content: '';
          width: 1px;
          height: 14px;
        }
        .bar-fill-reveal.no-anim .bar-reserve-layer,
        .bar-fill-reveal.no-anim .bar-allocation-layer,
        .bar-fill-reveal.no-anim .bar-allocation-overlap,
        .bar-fill-reveal.no-anim .bar-allocation-label {
          transition: none;
        }
`;
