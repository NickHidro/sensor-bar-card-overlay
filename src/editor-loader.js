import { defineCompanion, loadCompanion } from './companion-loader.js';

const editorFile = typeof __SBCP_EDITOR_FILE__ === 'string'
  ? __SBCP_EDITOR_FILE__
  : './sensor-bar-card-overlay-editor.js';
// Used only to distinguish companion cache entries. The fetched bytes are not
// hashed at runtime; build-identity equality is the integrity check.
const editorCacheKey = typeof __SBCP_EDITOR_DIGEST__ === 'string' ? __SBCP_EDITOR_DIGEST__ : '';
const editorTags = ['sensor-bar-card-overlay-editor', 'sensor-bar-card-overlay-feature-editor'];
const runtimeTags = ['sensor-bar-card-overlay', 'sensor-bar-card-overlay-feature'];
const updateMessage = 'Sensor Bar Card Overlay was updated. Refresh Home Assistant to load the matching visual editor.';
const conflictMessage = 'Sensor Bar Card Overlay resources conflict. Load only one production or development resource, then refresh Home Assistant.';
const loadMessage = 'Unable to load the Sensor Bar Card Overlay visual editor. Check connectivity, then reopen the editor or refresh Home Assistant.';
let runtimes;
let ownedEditors;

export function setEditorRuntimeOwners(card, feature) {
  runtimes = [card, feature];
}

function validateOwners() {
  if (!runtimes || runtimeTags.some((tag, index) => customElements.get(tag) !== runtimes[index])) {
    throw new Error(conflictMessage);
  }
  if (ownedEditors && editorTags.some((tag, index) => customElements.get(tag) !== ownedEditors[index])) {
    throw new Error(conflictMessage);
  }
}

defineCompanion('editor', {
  file: editorFile,
  cacheKey: editorCacheKey,
  messages: {
    sourceMode: 'Use the Sensor Bar Card Overlay development server for source visual editors, then refresh Home Assistant.',
    updated: updateMessage,
    unavailable: loadMessage,
  },
  validate(companion) {
    validateOwners();
    const constructors = [companion.SensorBarCardPlusEditor, companion.SensorBarCardPlusFeatureEditor];
    if (constructors.some(ctor => typeof ctor !== 'function' || !(ctor.prototype instanceof HTMLElement))
        || constructors[0] === constructors[1]) throw new Error(updateMessage);
    // Preflight the complete pair before defining either tag. Existing tags are
    // trusted only when this loader registered these exact constructors itself.
    if (editorTags.some((tag, index) => {
      const existing = customElements.get(tag);
      return existing && (!ownedEditors || existing !== ownedEditors[index] || existing !== constructors[index]);
    })) throw new Error(conflictMessage);
    for (let index = 0; index < editorTags.length; index++) {
      if (!customElements.get(editorTags[index])) customElements.define(editorTags[index], constructors[index]);
    }
    ownedEditors = constructors;
  },
});

export async function createConfigEditor(tag) {
  validateOwners();
  await loadCompanion('editor');
  validateOwners();
  return document.createElement(tag);
}
