export interface Coord3 {
  x: number;
  y: number;
  z: number;
}

export interface BlockState {
  name: string;
  properties: Record<string, string>;
}

export interface SchematicMetadata {
  name: string;
  author: string;
  description: string;
  version?: number;
  mcDataVersion?: number;
  regionCount: number;
  totalBlocks: number;
}

export interface Schematic {
  id: string;
  metadata: SchematicMetadata;
  size: Coord3; // width (x), height (y), depth (z)
  palette: BlockState[]; // index 0 is always minecraft:air
  /**
   * Dense flat array of palette indices of length size.x * size.y * size.z.
   * Index = (y * size.z + z) * size.x + x
   */
  blocks: Uint16Array;
  /** Number of non-air blocks per Y layer */
  layerBlockCounts: Uint32Array;
  /** Material counts across the entire schematic: blockName -> count */
  totalMaterials: Map<string, number>;
  /** Material counts per Y layer: layerMaterials[y] = Map<blockName, count> */
  layerMaterials: Array<Map<string, number>>;
}

export type ViewMode = 'full' | 'upToY' | 'singleY' | 'topDown2D';

export type CameraPreset = 'iso' | 'north' | 'south' | 'east' | 'west' | 'top';

export interface HoveredBlock {
  x: number;
  y: number;
  z: number;
  state: BlockState;
}

export interface MaterialEntry {
  name: string;
  displayName: string;
  count: number;
  color: string;
  translucent: boolean;
}

export interface MeasurePoints {
  a: Coord3 | null;
  b: Coord3 | null;
}
