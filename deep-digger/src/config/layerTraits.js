// Small material bonuses make ore types feel different without punishing idle play.
// The first layer stays neutral; existing HP and progression do not change.
import { layerDef } from './worlds.js';

const NORMAL = { title: 'Standard rock', description: 'Tap or use helpers', tap: 1, weak: 1, ore: 1 };
const TRAITS = {
  pebble: NORMAL,
  lump: { ...NORMAL, title: 'Fractured', description: '+20% tap damage', tap: 1.2 },
  nugget: { ...NORMAL, title: 'Rich vein', description: '+12% ore value', ore: 1.12 },
  metal: { ...NORMAL, title: 'Metal seam', description: '+25% weak-spot damage', weak: 1.25 },
  crystal: { ...NORMAL, title: 'Crystal lattice', description: '+50% weak-spot damage', weak: 1.5 },
  gem: { ...NORMAL, title: 'Precious vein', description: '+18% ore value', ore: 1.18 },
  glow: { ...NORMAL, title: 'Radiant ore', description: '+15% tap damage', tap: 1.15 },
  shard: { ...NORMAL, title: 'Brittle', description: '+30% tap damage', tap: 1.3 },
  lava: { ...NORMAL, title: 'Molten seam', description: '+20% tap damage', tap: 1.2 },
  core: { ...NORMAL, title: 'Core resonance', description: '+25% ore value', ore: 1.25 },
};
const CLAY = { ...NORMAL, title: 'Soft clay', description: '+15% tap damage', tap: 1.15 };

export function getLayerTrait(world, layer) {
  const material = layerDef(world, layer);
  return material.id === 'clay' ? CLAY : TRAITS[material.oreStyle] ?? NORMAL;
}
