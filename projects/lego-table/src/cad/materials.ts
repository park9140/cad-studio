export * from '@cad-studio/cad-core';

import type { BoxRigidMaterial } from '@cad-studio/cad-core';

export interface SnapmakerColorPreset {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly studTileColorId: string;
  readonly railColorId: string;
  readonly boxRigidColorId: string;
  readonly boxTpuColorId: string;
  readonly shelfPartColorId: string;
  readonly boxRigidMaterial: BoxRigidMaterial;
  readonly platePaletteHex: readonly string[];
}

export const COLOR_PRESETS: ReadonlyArray<SnapmakerColorPreset> = [
  {
    id: 'classic-brick',
    name: 'Classic Brick Workshop',
    description: 'Charcoal stud tiles & rails, Orange PETG HF bins + Yellow TPU flex clips',
    studTileColorId: 'pla-charcoal',
    railColorId: 'pla-charcoal',
    boxRigidColorId: 'petg-orange',
    boxTpuColorId: 'tpu-yellow',
    shelfPartColorId: 'pla-charcoal',
    boxRigidMaterial: 'PETG_HF',
    platePaletteHex: ['#2D9E59', '#0066D9', '#8C9099', '#D9DFE5'],
  },
  {
    id: 'studio-slate',
    name: 'Studio Slate & Cyan',
    description: 'Cool White deck tiles, Teal PETG HF bins + Silver Gray TPU clips',
    studTileColorId: 'pla-cool-white',
    railColorId: 'pla-charcoal',
    boxRigidColorId: 'petg-teal',
    boxTpuColorId: 'tpu-silver-gray',
    shelfPartColorId: 'pla-black',
    boxRigidMaterial: 'PETG_HF',
    platePaletteHex: ['#8C9099', '#5EBDDB', '#485259', '#D9DFE5'],
  },
  {
    id: 'primary-playroom',
    name: 'Playroom Primary',
    description: 'Azure Blue tiles, Red PLA bins + Bright Blue TPU clips',
    studTileColorId: 'pla-azure-blue',
    railColorId: 'pla-black',
    boxRigidColorId: 'pla-red',
    boxTpuColorId: 'tpu-bright-blue',
    shelfPartColorId: 'pla-black',
    boxRigidMaterial: 'PLA_SNAPSPEED',
    platePaletteHex: ['#2D9E59', '#F4C032', '#E72F1D', '#0066D9'],
  },
  {
    id: 'earth-sage',
    name: 'Warm Earth & Sage',
    description: 'Cream deck tiles, Caramel Brown PLA rails, Green PETG HF bins + Brown TPU clips',
    studTileColorId: 'pla-cream',
    railColorId: 'pla-caramel-brown',
    boxRigidColorId: 'petg-green',
    boxTpuColorId: 'tpu-brown',
    shelfPartColorId: 'pla-caramel-brown',
    boxRigidMaterial: 'PETG_HF',
    platePaletteHex: ['#AFC33C', '#2D9E59', '#FFF5E0', '#94B7C9'],
  },
];
