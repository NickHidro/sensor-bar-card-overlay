import { SensorBarCard } from './card/SensorBarCard.js';
import { SensorBarCardPlusFeature, supportsSensorBarFeature } from './feature/SensorBarCardPlusFeature.js';
import { setEditorRuntimeOwners } from './editor-loader.js';

setEditorRuntimeOwners(SensorBarCard, SensorBarCardPlusFeature);

for (const [name, element] of [
  ['sensor-bar-card-overlay', SensorBarCard],
  ['sensor-bar-card-overlay-feature', SensorBarCardPlusFeature],
]) {
  if (!customElements.get(name)) customElements.define(name, element);
}

window.customCards = window.customCards || [];
if (!window.customCards.some(card => card.type === 'sensor-bar-card-overlay')) {
  window.customCards.push({
    type: 'sensor-bar-card-overlay',
    name: 'Sensor Bar Card Overlay',
    description: 'Animated, colour-coded horizontal bar card for Home Assistant with extended target and layout features.',
  });
}
window.customCardFeatures = window.customCardFeatures || [];
if (!window.customCardFeatures.some(feature => feature.type === 'sensor-bar-card-overlay-feature')) {
  window.customCardFeatures.push({
    type: 'sensor-bar-card-overlay-feature',
    name: 'Sensor Bar Card Overlay',
    isSupported: supportsSensorBarFeature,
    configurable: true,
  });
}
