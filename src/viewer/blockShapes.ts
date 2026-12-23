import { BlockState } from '../types/schematic';
import { TileId } from './textureAtlas';

export interface BoxPart {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  tileOverride?: TileId;
  tintedOverride?: boolean;
  colorOverride?: string;
}

export interface NeighborConnections {
  north: boolean;
  south: boolean;
  east: boolean;
  west: boolean;
}

export interface BlockShapeResult {
  isFullCube: boolean;
  parts: BoxPart[];
}

const FULL_CUBE_PART: BoxPart[] = [
  { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 },
];

export function isNonCubeBlockName(blockName: string): boolean {
  const s = blockName.replace(/^minecraft:/, '');
  if (
    s.endsWith('_stairs') ||
    s.endsWith('_slab') ||
    s.endsWith('_door') ||
    s.endsWith('_trapdoor') ||
    s.endsWith('_pane') ||
    s.endsWith('_fence') ||
    s.endsWith('_fence_gate') ||
    s.endsWith('_wall') ||
    s.endsWith('_bed') ||
    s.endsWith('_carpet') ||
    s.endsWith('_pressure_plate') ||
    s.endsWith('_button') ||
    s.includes('lantern') ||
    s.includes('torch') ||
    s.includes('campfire') ||
    s === 'iron_bars' ||
    s === 'chain' ||
    s === 'snow' ||
    s === 'flower_pot' ||
    s.startsWith('potted_')
  ) {
    return true;
  }
  return false;
}

function getStairParts(props: Record<string, string>): BoxPart[] {
  const facing = props.facing ?? 'north';
  const isTop = props.half === 'top';
  const shape = props.shape ?? 'straight';

  const baseMinY = isTop ? 0.5 : 0;
  const baseMaxY = isTop ? 1.0 : 0.5;
  const stepMinY = isTop ? 0 : 0.5;
  const stepMaxY = isTop ? 0.5 : 1.0;

  const parts: BoxPart[] = [
    { minX: 0, minY: baseMinY, minZ: 0, maxX: 1, maxY: baseMaxY, maxZ: 1 },
  ];

  // Primary high step
  let step: BoxPart;
  switch (facing) {
    case 'south':
      step = { minX: 0, minY: stepMinY, minZ: 0.5, maxX: 1, maxY: stepMaxY, maxZ: 1 };
      break;
    case 'east':
      step = { minX: 0.5, minY: stepMinY, minZ: 0, maxX: 1, maxY: stepMaxY, maxZ: 1 };
      break;
    case 'west':
      step = { minX: 0, minY: stepMinY, minZ: 0, maxX: 0.5, maxY: stepMaxY, maxZ: 1 };
      break;
    case 'north':
    default:
      step = { minX: 0, minY: stepMinY, minZ: 0, maxX: 1, maxY: stepMaxY, maxZ: 0.5 };
      break;
  }

  if (shape === 'straight') {
    parts.push(step);
    return parts;
  }

  // Outer / inner corner steps (quadrants)
  const qNW: BoxPart = { minX: 0, minY: stepMinY, minZ: 0, maxX: 0.5, maxY: stepMaxY, maxZ: 0.5 };
  const qNE: BoxPart = { minX: 0.5, minY: stepMinY, minZ: 0, maxX: 1, maxY: stepMaxY, maxZ: 0.5 };
  const qSW: BoxPart = { minX: 0, minY: stepMinY, minZ: 0.5, maxX: 0.5, maxY: stepMaxY, maxZ: 1 };
  const qSE: BoxPart = { minX: 0.5, minY: stepMinY, minZ: 0.5, maxX: 1, maxY: stepMaxY, maxZ: 1 };

  if (shape === 'outer_left') {
    if (facing === 'north') parts.push(qNW);
    else if (facing === 'south') parts.push(qSE);
    else if (facing === 'east') parts.push(qNE);
    else parts.push(qSW);
    return parts;
  }

  if (shape === 'outer_right') {
    if (facing === 'north') parts.push(qNE);
    else if (facing === 'south') parts.push(qSW);
    else if (facing === 'east') parts.push(qSE);
    else parts.push(qNW);
    return parts;
  }

  if (shape === 'inner_left') {
    parts.push(step);
    if (facing === 'north') parts.push(qSW);
    else if (facing === 'south') parts.push(qNE);
    else if (facing === 'east') parts.push(qNW);
    else parts.push(qSE);
    return parts;
  }

  if (shape === 'inner_right') {
    parts.push(step);
    if (facing === 'north') parts.push(qSE);
    else if (facing === 'south') parts.push(qNW);
    else if (facing === 'east') parts.push(qSW);
    else parts.push(qNE);
    return parts;
  }

  parts.push(step);
  return parts;
}

function getDoorParts(props: Record<string, string>): BoxPart[] {
  const t = 3 / 16;
  const facing = props.facing ?? 'north';
  const open = props.open === 'true';
  const hinge = props.hinge ?? 'left';

  // Determine which edge the door panel sits against
  let side = facing;
  if (open) {
    const cw: Record<string, string> = { north: 'east', east: 'south', south: 'west', west: 'north' };
    const ccw: Record<string, string> = { north: 'west', west: 'south', south: 'east', east: 'north' };
    side = hinge === 'left' ? cw[facing] ?? 'east' : ccw[facing] ?? 'west';
  }

  switch (side) {
    case 'north':
      return [{ minX: 0, minY: 0, minZ: 1 - t, maxX: 1, maxY: 1, maxZ: 1 }];
    case 'south':
      return [{ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: t }];
    case 'east':
      return [{ minX: 0, minY: 0, minZ: 0, maxX: t, maxY: 1, maxZ: 1 }];
    case 'west':
    default:
      return [{ minX: 1 - t, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 }];
  }
}

function getTrapdoorParts(props: Record<string, string>): BoxPart[] {
  const t = 3 / 16;
  if (props.open === 'true') {
    switch (props.facing ?? 'north') {
      case 'north':
        return [{ minX: 0, minY: 0, minZ: 1 - t, maxX: 1, maxY: 1, maxZ: 1 }];
      case 'south':
        return [{ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: t }];
      case 'east':
        return [{ minX: 0, minY: 0, minZ: 0, maxX: t, maxY: 1, maxZ: 1 }];
      case 'west':
      default:
        return [{ minX: 1 - t, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 }];
    }
  }
  if (props.half === 'top') {
    return [{ minX: 0, minY: 1 - t, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 }];
  }
  return [{ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: t, maxZ: 1 }];
}

function resolveConnections(
  props: Record<string, string>,
  neighbors: NeighborConnections,
): NeighborConnections {
  const hasExplicit =
    'north' in props || 'south' in props || 'east' in props || 'west' in props;
  if (hasExplicit) {
    return {
      north: props.north === 'true' || props.north === 'low' || props.north === 'tall',
      south: props.south === 'true' || props.south === 'low' || props.south === 'tall',
      east: props.east === 'true' || props.east === 'low' || props.east === 'tall',
      west: props.west === 'true' || props.west === 'low' || props.west === 'tall',
    };
  }
  return neighbors;
}

export function getBlockShape(
  state: BlockState,
  neighbors: NeighborConnections,
): BlockShapeResult {
  const s = state.name.replace(/^minecraft:/, '');
  const props = state.properties;

  // Double slabs are full cubes
  if (s.endsWith('_slab')) {
    if (props.type === 'double') {
      return { isFullCube: true, parts: FULL_CUBE_PART };
    }
    if (props.type === 'top') {
      return {
        isFullCube: false,
        parts: [{ minX: 0, minY: 0.5, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 }],
      };
    }
    return {
      isFullCube: false,
      parts: [{ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 0.5, maxZ: 1 }],
    };
  }

  if (s.endsWith('_stairs')) {
    return { isFullCube: false, parts: getStairParts(props) };
  }

  if (s.endsWith('_door')) {
    return { isFullCube: false, parts: getDoorParts(props) };
  }

  if (s.endsWith('_trapdoor')) {
    return { isFullCube: false, parts: getTrapdoorParts(props) };
  }

  // Glass panes & Iron bars
  if (s.endsWith('_pane') || s === 'iron_bars') {
    const conn = resolveConnections(props, neighbors);
    const lo = 7 / 16;
    const hi = 9 / 16;
    const parts: BoxPart[] = [{ minX: lo, minY: 0, minZ: lo, maxX: hi, maxY: 1, maxZ: hi }];
    if (conn.north) parts.push({ minX: lo, minY: 0, minZ: 0, maxX: hi, maxY: 1, maxZ: lo });
    if (conn.south) parts.push({ minX: lo, minY: 0, minZ: hi, maxX: hi, maxY: 1, maxZ: 1 });
    if (conn.west) parts.push({ minX: 0, minY: 0, minZ: lo, maxX: lo, maxY: 1, maxZ: hi });
    if (conn.east) parts.push({ minX: hi, minY: 0, minZ: lo, maxX: 1, maxY: 1, maxZ: hi });
    return { isFullCube: false, parts };
  }

  // Fences
  if (s.endsWith('_fence')) {
    const conn = resolveConnections(props, neighbors);
    const parts: BoxPart[] = [
      { minX: 6 / 16, minY: 0, minZ: 6 / 16, maxX: 10 / 16, maxY: 1, maxZ: 10 / 16 },
    ];
    const addRails = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      parts.push({ minX, minY: 6 / 16, minZ, maxX, maxY: 9 / 16, maxZ });
      parts.push({ minX, minY: 12 / 16, minZ, maxX, maxY: 15 / 16, maxZ });
    };
    if (conn.north) addRails(7 / 16, 9 / 16, 0, 6 / 16);
    if (conn.south) addRails(7 / 16, 9 / 16, 10 / 16, 1);
    if (conn.west) addRails(0, 6 / 16, 7 / 16, 9 / 16);
    if (conn.east) addRails(10 / 16, 1, 7 / 16, 9 / 16);
    return { isFullCube: false, parts };
  }

  // Fence gate
  if (s.endsWith('_fence_gate')) {
    const facing = props.facing ?? 'north';
    const isEW = facing === 'east' || facing === 'west';
    if (isEW) {
      return {
        isFullCube: false,
        parts: [{ minX: 7 / 16, minY: 5 / 16, minZ: 0, maxX: 9 / 16, maxY: 15 / 16, maxZ: 1 }],
      };
    }
    return {
      isFullCube: false,
      parts: [{ minX: 0, minY: 5 / 16, minZ: 7 / 16, maxX: 1, maxY: 15 / 16, maxZ: 9 / 16 }],
    };
  }

  // Walls (cobblestone wall, stone brick wall, etc.)
  if (s.endsWith('_wall')) {
    const conn = resolveConnections(props, neighbors);
    const parts: BoxPart[] = [
      { minX: 4 / 16, minY: 0, minZ: 4 / 16, maxX: 12 / 16, maxY: 1, maxZ: 12 / 16 },
    ];
    if (conn.north) parts.push({ minX: 5 / 16, minY: 0, minZ: 0, maxX: 11 / 16, maxY: 14 / 16, maxZ: 4 / 16 });
    if (conn.south) parts.push({ minX: 5 / 16, minY: 0, minZ: 12 / 16, maxX: 11 / 16, maxY: 14 / 16, maxZ: 1 });
    if (conn.west) parts.push({ minX: 0, minY: 0, minZ: 5 / 16, maxX: 4 / 16, maxY: 14 / 16, maxZ: 11 / 16 });
    if (conn.east) parts.push({ minX: 12 / 16, minY: 0, minZ: 5 / 16, maxX: 1, maxY: 14 / 16, maxZ: 11 / 16 });
    return { isFullCube: false, parts };
  }

  // Lantern & Soul Lantern
  if (s.includes('lantern') && s !== 'sea_lantern' && s !== 'jack_o_lantern') {
    const hanging = props.hanging === 'true';
    const baseY = hanging ? 1 / 16 : 0;
    const parts: BoxPart[] = [
      // Glowing body
      { minX: 5 / 16, minY: baseY, minZ: 5 / 16, maxX: 11 / 16, maxY: baseY + 7 / 16, maxZ: 11 / 16 },
      // Iron top cap
      {
        minX: 6 / 16,
        minY: baseY + 7 / 16,
        minZ: 6 / 16,
        maxX: 10 / 16,
        maxY: baseY + 9 / 16,
        maxZ: 10 / 16,
        tileOverride: 'iron_metal',
        tintedOverride: true,
        colorOverride: '#3a3f4a',
      },
    ];
    if (hanging) {
      parts.push({
        minX: 7 / 16,
        minY: baseY + 9 / 16,
        minZ: 7 / 16,
        maxX: 9 / 16,
        maxY: 1,
        maxZ: 9 / 16,
        tileOverride: 'iron_metal',
        tintedOverride: true,
        colorOverride: '#3a3f4a',
      });
    }
    return { isFullCube: false, parts };
  }

  // Torch & Wall Torch
  if (s.includes('torch')) {
    if (s.includes('wall_torch')) {
      const f = props.facing ?? 'north';
      const x0 = f === 'east' ? 0 : f === 'west' ? 12 / 16 : 7 / 16;
      const z0 = f === 'south' ? 0 : f === 'north' ? 12 / 16 : 7 / 16;
      return {
        isFullCube: false,
        parts: [{ minX: x0, minY: 3 / 16, minZ: z0, maxX: x0 + 2 / 16, maxY: 13 / 16, maxZ: z0 + 2 / 16 }],
      };
    }
    return {
      isFullCube: false,
      parts: [{ minX: 7 / 16, minY: 0, minZ: 7 / 16, maxX: 9 / 16, maxY: 10 / 16, maxZ: 9 / 16 }],
    };
  }

  // Campfire (crossed logs + glowing ember center)
  if (s.includes('campfire')) {
    return {
      isFullCube: false,
      parts: [
        {
          minX: 0,
          minY: 0,
          minZ: 2 / 16,
          maxX: 1,
          maxY: 4 / 16,
          maxZ: 5 / 16,
          tileOverride: 'log_side',
          tintedOverride: true,
          colorOverride: '#5c4028',
        },
        {
          minX: 0,
          minY: 0,
          minZ: 11 / 16,
          maxX: 1,
          maxY: 4 / 16,
          maxZ: 14 / 16,
          tileOverride: 'log_side',
          tintedOverride: true,
          colorOverride: '#5c4028',
        },
        {
          minX: 2 / 16,
          minY: 2 / 16,
          minZ: 0,
          maxX: 5 / 16,
          maxY: 6 / 16,
          maxZ: 1,
          tileOverride: 'log_side',
          tintedOverride: true,
          colorOverride: '#4d3420',
        },
        {
          minX: 11 / 16,
          minY: 2 / 16,
          minZ: 0,
          maxX: 14 / 16,
          maxY: 6 / 16,
          maxZ: 1,
          tileOverride: 'log_side',
          tintedOverride: true,
          colorOverride: '#4d3420',
        },
        {
          minX: 4 / 16,
          minY: 2 / 16,
          minZ: 4 / 16,
          maxX: 12 / 16,
          maxY: 7 / 16,
          maxZ: 12 / 16,
          tileOverride: 'campfire',
          tintedOverride: false,
        },
      ],
    };
  }

  // Bed
  if (s.endsWith('_bed')) {
    return {
      isFullCube: false,
      parts: [
        { minX: 0, minY: 3 / 16, minZ: 0, maxX: 1, maxY: 9 / 16, maxZ: 1 },
        {
          minX: 0,
          minY: 0,
          minZ: 0,
          maxX: 3 / 16,
          maxY: 3 / 16,
          maxZ: 3 / 16,
          tileOverride: 'planks',
          tintedOverride: true,
          colorOverride: '#8a683a',
        },
        {
          minX: 13 / 16,
          minY: 0,
          minZ: 0,
          maxX: 1,
          maxY: 3 / 16,
          maxZ: 3 / 16,
          tileOverride: 'planks',
          tintedOverride: true,
          colorOverride: '#8a683a',
        },
        {
          minX: 0,
          minY: 0,
          minZ: 13 / 16,
          maxX: 3 / 16,
          maxY: 3 / 16,
          maxZ: 1,
          tileOverride: 'planks',
          tintedOverride: true,
          colorOverride: '#8a683a',
        },
        {
          minX: 13 / 16,
          minY: 0,
          minZ: 13 / 16,
          maxX: 1,
          maxY: 3 / 16,
          maxZ: 1,
          tileOverride: 'planks',
          tintedOverride: true,
          colorOverride: '#8a683a',
        },
      ],
    };
  }

  // Carpet / Pressure plate / Snow layer
  if (s.endsWith('_carpet') || s.endsWith('_pressure_plate') || s === 'snow') {
    const h = s === 'snow' ? (Number(props.layers ?? 1) * 2) / 16 : 1 / 16;
    return {
      isFullCube: false,
      parts: [{ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: Math.min(1, h), maxZ: 1 }],
    };
  }

  // Button
  if (s.endsWith('_button')) {
    return {
      isFullCube: false,
      parts: [{ minX: 5 / 16, minY: 0, minZ: 6 / 16, maxX: 11 / 16, maxY: 2 / 16, maxZ: 10 / 16 }],
    };
  }

  // Chain
  if (s === 'chain') {
    const axis = props.axis ?? 'y';
    if (axis === 'x') {
      return {
        isFullCube: false,
        parts: [{ minX: 0, minY: 6.5 / 16, minZ: 6.5 / 16, maxX: 1, maxY: 9.5 / 16, maxZ: 9.5 / 16 }],
      };
    }
    if (axis === 'z') {
      return {
        isFullCube: false,
        parts: [{ minX: 6.5 / 16, minY: 6.5 / 16, minZ: 0, maxX: 9.5 / 16, maxY: 9.5 / 16, maxZ: 1 }],
      };
    }
    return {
      isFullCube: false,
      parts: [{ minX: 6.5 / 16, minY: 0, minZ: 6.5 / 16, maxX: 9.5 / 16, maxY: 1, maxZ: 9.5 / 16 }],
    };
  }

  // Flower pot
  if (s === 'flower_pot' || s.startsWith('potted_')) {
    return {
      isFullCube: false,
      parts: [{ minX: 5 / 16, minY: 0, minZ: 5 / 16, maxX: 11 / 16, maxY: 6 / 16, maxZ: 11 / 16 }],
    };
  }

  return { isFullCube: true, parts: FULL_CUBE_PART };
}
