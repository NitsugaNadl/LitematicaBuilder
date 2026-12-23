import { BlockState, Schematic } from '../types/schematic';

/**
 * Generates a detailed 13x12x11 Medieval Minecraft Cottage schematic
 * so the user can test 3D navigation, layer slicing, ghost lower layers,
 * material stacks, block state inspection, and F3 offsets immediately.
 */
export function createDemoHouseSchematic(): Schematic {
  const size = { x: 13, y: 12, z: 11 };
  const volume = size.x * size.y * size.z;

  const palette: BlockState[] = [{ name: 'minecraft:air', properties: {} }];
  const paletteMap = new Map<string, number>([['minecraft:air', 0]]);

  const getIndex = (name: string, properties: Record<string, string> = {}): number => {
    const keys = Object.keys(properties).sort();
    const key =
      keys.length === 0 ? name : `${name}[${keys.map((k) => `${k}=${properties[k]}`).join(',')}]`;
    const found = paletteMap.get(key);
    if (found !== undefined) return found;
    const idx = palette.length;
    palette.push({ name, properties });
    paletteMap.set(key, idx);
    return idx;
  };

  const blocks = new Uint16Array(volume);
  const set = (
    x: number,
    y: number,
    z: number,
    name: string,
    properties: Record<string, string> = {},
  ) => {
    if (x < 0 || y < 0 || z < 0 || x >= size.x || y >= size.y || z >= size.z) return;
    blocks[(y * size.z + z) * size.x + x] = getIndex(name, properties);
  };

  // Y=0: Grass perimeter + Stone Brick foundation + front dirt path
  for (let x = 0; x < size.x; x++) {
    for (let z = 0; z < size.z; z++) {
      const inHouse = x >= 2 && x <= 10 && z >= 2 && z <= 8;
      if (inHouse) {
        const isBorder = x === 2 || x === 10 || z === 2 || z === 8;
        set(x, 0, z, isBorder ? 'minecraft:stone_bricks' : 'minecraft:spruce_planks');
      } else if (x === 6 && z > 8) {
        set(x, 0, z, 'minecraft:cobblestone');
      } else {
        set(x, 0, z, 'minecraft:grass_block');
      }
    }
  }

  // Y=1..4: Walls, Oak Log corner pillars, Glass windows, Front Door
  for (let y = 1; y <= 4; y++) {
    for (let x = 2; x <= 10; x++) {
      for (let z = 2; z <= 8; z++) {
        const isWallX = x === 2 || x === 10;
        const isWallZ = z === 2 || z === 8;
        if (!isWallX && !isWallZ) continue;

        const isCorner = isWallX && isWallZ;
        if (isCorner) {
          set(x, y, z, 'minecraft:oak_log', { axis: 'y' });
          continue;
        }

        // Front door at x=6, z=8, y=1..2
        if (z === 8 && x === 6 && (y === 1 || y === 2)) {
          set(x, y, z, 'minecraft:spruce_door', {
            facing: 'north',
            half: y === 1 ? 'lower' : 'upper',
            hinge: 'left',
            open: 'false',
          });
          continue;
        }

        // Windows at y=2..3
        const isFrontBackWindow = isWallZ && (x === 4 || x === 8) && (y === 2 || y === 3);
        const isSideWindow = isWallX && (z === 4 || z === 5 || z === 6) && (y === 2 || y === 3);
        if (isFrontBackWindow || isSideWindow) {
          set(x, y, z, 'minecraft:glass_pane', {
            north: isWallX ? 'true' : 'false',
            south: isWallX ? 'true' : 'false',
            east: isWallZ ? 'true' : 'false',
            west: isWallZ ? 'true' : 'false',
          });
          continue;
        }

        // Lower stone trim on Y=1, oak planks on Y=2..4
        if (y === 1) {
          set(x, y, z, 'minecraft:cobblestone');
        } else {
          set(x, y, z, 'minecraft:oak_planks');
        }
      }
    }
  }

  // Interior furniture on Y=1
  set(3, 1, 3, 'minecraft:crafting_table');
  set(4, 1, 3, 'minecraft:furnace', { facing: 'south' });
  set(5, 1, 3, 'minecraft:chest', { facing: 'south', type: 'single' });
  set(9, 1, 3, 'minecraft:bookshelf');
  set(9, 2, 3, 'minecraft:bookshelf');
  set(8, 1, 3, 'minecraft:red_bed', { facing: 'north', part: 'head' });
  set(8, 1, 4, 'minecraft:red_bed', { facing: 'north', part: 'foot' });
  set(9, 1, 4, 'minecraft:barrel', { facing: 'up' });

  // Porch lanterns (front door opens cleanly onto the cobblestone path at Y=0)
  set(5, 3, 9, 'minecraft:lantern', { hanging: 'true' });
  set(7, 3, 9, 'minecraft:lantern', { hanging: 'true' });

  // Horizontal Oak Log beams at Y=5
  for (let x = 2; x <= 10; x++) {
    set(x, 5, 2, 'minecraft:oak_log', { axis: 'x' });
    set(x, 5, 8, 'minecraft:oak_log', { axis: 'x' });
  }
  for (let z = 3; z <= 7; z++) {
    set(2, 5, z, 'minecraft:oak_log', { axis: 'z' });
    set(10, 5, z, 'minecraft:oak_log', { axis: 'z' });
  }

  // Pitched Dark Oak Roof (Y=5..9) spanning Z=1..9, ridge along X=1..11
  for (let step = 0; step <= 4; step++) {
    const y = 5 + step;
    const zNorth = 1 + step;
    const zSouth = 9 - step;

    for (let x = 1; x <= 11; x++) {
      const isTrim = x === 1 || x === 11;
      const mat = isTrim ? 'minecraft:stone_brick_stairs' : 'minecraft:dark_oak_stairs';

      if (zNorth < zSouth) {
        set(x, y, zNorth, mat, { facing: 'south', half: 'bottom' });
        set(x, y, zSouth, mat, { facing: 'north', half: 'bottom' });
      } else if (zNorth === zSouth) {
        set(x, y, zNorth, isTrim ? 'minecraft:stone_brick_slab' : 'minecraft:dark_oak_slab', {
          type: 'bottom',
        });
      }
    }

    // Gable walls on X=2 and X=10 inside the roof triangle
    if (y >= 6) {
      for (let z = zNorth + 1; z <= zSouth - 1; z++) {
        const isAtticWindow = y === 7 && z === 5;
        set(2, y, z, isAtticWindow ? 'minecraft:glass_pane' : 'minecraft:white_wool');
        set(10, y, z, isAtticWindow ? 'minecraft:glass_pane' : 'minecraft:white_wool');
      }
    }
  }

  // Stone Brick Chimney on back-left (X=4, Z=3, Y=2..11)
  for (let y = 2; y <= 11; y++) {
    set(4, y, 3, y === 11 ? 'minecraft:campfire' : 'minecraft:bricks');
  }

  // Compute layer stats & material counts
  const layerBlockCounts = new Uint32Array(size.y);
  const totalMaterials = new Map<string, number>();
  const layerMaterials: Array<Map<string, number>> = Array.from({ length: size.y }, () => new Map());
  let totalBlocks = 0;

  for (let y = 0; y < size.y; y++) {
    const layerMap = layerMaterials[y];
    for (let z = 0; z < size.z; z++) {
      for (let x = 0; x < size.x; x++) {
        const idx = blocks[(y * size.z + z) * size.x + x];
        if (idx === 0) continue;
        const name = palette[idx].name;
        layerBlockCounts[y] += 1;
        totalBlocks += 1;
        totalMaterials.set(name, (totalMaterials.get(name) ?? 0) + 1);
        layerMap.set(name, (layerMap.get(name) ?? 0) + 1);
      }
    }
  }

  return {
    id: 'demo_medieval_cottage_v1',
    metadata: {
      name: 'Casa Medieval de Ejemplo',
      author: 'LitematicaBuilder',
      description: 'Cabaña de ejemplo para probar capas, modo fantasma, materiales y coordenadas F3.',
      version: 6,
      regionCount: 1,
      totalBlocks,
    },
    size,
    palette,
    blocks,
    layerBlockCounts,
    totalMaterials,
    layerMaterials,
  };
}
