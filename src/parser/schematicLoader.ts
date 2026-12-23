import { BlockState, Schematic } from '../types/schematic';
import { legacyIdToBlockState } from './legacyBlockIds';
import { parseLitematic } from './litematic';
import { NbtCompound, parseNbt } from './nbt';

const AIR_BLOCKS = new Set([
  'minecraft:air',
  'minecraft:cave_air',
  'minecraft:void_air',
  'minecraft:structure_void',
]);

const MAX_VOLUME = 25_000_000;

function serializeBlockState(state: BlockState): string {
  const keys = Object.keys(state.properties).sort();
  if (keys.length === 0) return state.name;
  return `${state.name}[${keys.map((k) => `${k}=${state.properties[k]}`).join(',')}]`;
}

/**
 * Parses a Sponge blockstate string like:
 * "minecraft:oak_stairs[facing=north,half=bottom,shape=straight]"
 */
function parseBlockStateString(raw: string): BlockState {
  const bracketIdx = raw.indexOf('[');
  if (bracketIdx === -1) {
    const name = raw.includes(':') ? raw : `minecraft:${raw}`;
    return { name, properties: {} };
  }
  const baseName = raw.slice(0, bracketIdx).trim();
  const name = baseName.includes(':') ? baseName : `minecraft:${baseName}`;
  const propsStr = raw.slice(bracketIdx + 1, raw.endsWith(']') ? raw.length - 1 : raw.length);
  const properties: Record<string, string> = {};
  if (propsStr.trim()) {
    for (const pair of propsStr.split(',')) {
      const eq = pair.indexOf('=');
      if (eq !== -1) {
        properties[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
      }
    }
  }
  return { name, properties };
}

function createSchematicBuilder(
  width: number,
  height: number,
  depth: number,
  meta: { name: string; author: string; description: string; version?: number; mcDataVersion?: number },
) {
  const volume = width * height * depth;
  if (volume <= 0) {
    throw new Error('La estructura tiene dimensiones vacías.');
  }
  if (volume > MAX_VOLUME) {
    throw new Error(
      `El volumen de la estructura (${width}×${height}×${depth}) supera el límite de 25 millones de voxels.`,
    );
  }

  const unifiedPalette: BlockState[] = [{ name: 'minecraft:air', properties: {} }];
  const paletteKeyToIndex = new Map<string, number>([['minecraft:air', 0]]);

  const getUnifiedIndex = (state: BlockState): number => {
    if (AIR_BLOCKS.has(state.name)) return 0;
    const key = serializeBlockState(state);
    const existing = paletteKeyToIndex.get(key);
    if (existing !== undefined) return existing;
    const idx = unifiedPalette.length;
    unifiedPalette.push(state);
    paletteKeyToIndex.set(key, idx);
    return idx;
  };

  const blocks = new Uint16Array(volume);
  const layerBlockCounts = new Uint32Array(height);
  const totalMaterials = new Map<string, number>();
  const layerMaterials: Array<Map<string, number>> = Array.from({ length: height }, () => new Map());
  let totalBlocks = 0;

  const setBlock = (x: number, y: number, z: number, unifiedIdx: number) => {
    if (unifiedIdx === 0) return;
    if (x < 0 || y < 0 || z < 0 || x >= width || y >= height || z >= depth) return;
    const flatIdx = (y * depth + z) * width + x;
    const prev = blocks[flatIdx];
    const layerMap = layerMaterials[y];
    if (prev !== 0) {
      const prevName = unifiedPalette[prev].name;
      totalMaterials.set(prevName, Math.max(0, (totalMaterials.get(prevName) ?? 1) - 1));
      layerMap.set(prevName, Math.max(0, (layerMap.get(prevName) ?? 1) - 1));
      layerBlockCounts[y] = Math.max(0, layerBlockCounts[y] - 1);
      totalBlocks = Math.max(0, totalBlocks - 1);
    }
    blocks[flatIdx] = unifiedIdx;
    const blockName = unifiedPalette[unifiedIdx].name;
    totalMaterials.set(blockName, (totalMaterials.get(blockName) ?? 0) + 1);
    layerMap.set(blockName, (layerMap.get(blockName) ?? 0) + 1);
    layerBlockCounts[y] += 1;
    totalBlocks += 1;
  };

  const finalize = (): Schematic => {
    const id = `${meta.name}_${width}x${height}x${depth}_${totalBlocks}`;
    return {
      id,
      metadata: {
        name: meta.name,
        author: meta.author,
        description: meta.description,
        version: meta.version,
        mcDataVersion: meta.mcDataVersion,
        regionCount: 1,
        totalBlocks,
      },
      size: { x: width, y: height, z: depth },
      palette: unifiedPalette,
      blocks,
      layerBlockCounts,
      totalMaterials,
      layerMaterials,
    };
  };

  return { getUnifiedIndex, setBlock, finalize };
}

/**
 * Decodes Sponge Schematic v2 & v3 (.schem)
 */
function parseSpongeSchem(root: NbtCompound, fileName: string): Schematic {
  const container =
    root.Schematic && typeof root.Schematic === 'object' && !Array.isArray(root.Schematic)
      ? (root.Schematic as NbtCompound)
      : root;

  const width = Number(container.Width ?? 0);
  const height = Number(container.Height ?? 0);
  const depth = Number(container.Length ?? 0);
  const version = typeof container.Version === 'number' ? container.Version : 2;
  const mcDataVersion =
    typeof container.DataVersion === 'number' ? container.DataVersion : undefined;

  const metaTag = (container.Metadata as NbtCompound | undefined) ?? {};
  const name =
    typeof metaTag.Name === 'string' && metaTag.Name.trim()
      ? metaTag.Name.trim()
      : fileName.replace(/\.schem$/i, '');
  const author =
    typeof metaTag.Author === 'string' && metaTag.Author.trim()
      ? metaTag.Author.trim()
      : 'WorldEdit / Sponge';
  const description =
    typeof metaTag.Description === 'string' ? metaTag.Description.trim() : 'Formato .schem';

  // Sponge v3 puts Palette & Data inside container.Blocks; v2 puts Palette & BlockData at top level
  const blocksCompound = container.Blocks as NbtCompound | undefined;
  const rawPalette = (
    blocksCompound && typeof blocksCompound === 'object' && 'Palette' in blocksCompound
      ? blocksCompound.Palette
      : container.Palette
  ) as NbtCompound | undefined;

  const rawData = (
    blocksCompound && typeof blocksCompound === 'object' && 'Data' in blocksCompound
      ? blocksCompound.Data
      : container.BlockData
  ) as Int8Array | undefined;

  if (!rawPalette || !(rawData instanceof Int8Array)) {
    throw new Error('El archivo .schem no contiene Palette o BlockData válidos.');
  }

  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author,
    description,
    version,
    mcDataVersion,
  });

  // Invert Sponge palette (stateString -> id) into array indexed by id
  const idToUnified = new Map<number, number>();
  for (const [stateStr, rawId] of Object.entries(rawPalette)) {
    const id = Number(rawId);
    const parsedState = parseBlockStateString(stateStr);
    idToUnified.set(id, builder.getUnifiedIndex(parsedState));
  }

  // Decode varint stream in Y-Z-X order
  const totalVoxels = width * height * depth;
  let byteOffset = 0;
  let voxelIdx = 0;
  const layerSize = width * depth;

  while (byteOffset < rawData.length && voxelIdx < totalVoxels) {
    let value = 0;
    let shift = 0;
    while (byteOffset < rawData.length) {
      const b = rawData[byteOffset++] & 0xff;
      value |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
      if (shift > 35) break;
    }

    const unifiedIdx = idToUnified.get(value) ?? 0;
    if (unifiedIdx !== 0) {
      const y = Math.floor(voxelIdx / layerSize);
      const rem = voxelIdx - y * layerSize;
      const z = Math.floor(rem / width);
      const x = rem - z * width;
      builder.setBlock(x, y, z, unifiedIdx);
    }
    voxelIdx++;
  }

  return builder.finalize();
}

/**
 * Decodes Legacy MCEdit / Alpha (.schematic)
 */
function parseLegacySchematic(root: NbtCompound, fileName: string): Schematic {
  const width = Number(root.Width ?? 0);
  const height = Number(root.Height ?? 0);
  const depth = Number(root.Length ?? 0);

  const blocksArr = root.Blocks;
  const dataArr = root.Data;
  const addBlocksArr = root.AddBlocks instanceof Int8Array ? root.AddBlocks : null;

  if (!(blocksArr instanceof Int8Array) || !(dataArr instanceof Int8Array)) {
    throw new Error('El archivo .schematic legacy no contiene arrays Blocks/Data válidos.');
  }

  const name = fileName.replace(/\.schematic$/i, '');
  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author: 'Legacy .schematic',
    description: 'Convertido automáticamente desde IDs clásicos de Minecraft',
  });

  const legacyCache = new Map<number, number>();
  const layerSize = width * depth;
  const totalVoxels = Math.min(width * height * depth, blocksArr.length);

  for (let i = 0; i < totalVoxels; i++) {
    let blockId = blocksArr[i] & 0xff;
    if (addBlocksArr) {
      const addIdx = i >> 1;
      if (addIdx < addBlocksArr.length) {
        const addByte = addBlocksArr[addIdx] & 0xff;
        const nibble = (i & 1) === 0 ? addByte & 0x0f : (addByte >> 4) & 0x0f;
        blockId |= nibble << 8;
      }
    }
    if (blockId === 0) continue;

    const meta = i < dataArr.length ? dataArr[i] & 0x0f : 0;
    const cacheKey = (blockId << 4) | meta;
    let unifiedIdx = legacyCache.get(cacheKey);
    if (unifiedIdx === undefined) {
      const state = legacyIdToBlockState(blockId, meta);
      unifiedIdx = builder.getUnifiedIndex(state);
      legacyCache.set(cacheKey, unifiedIdx);
    }

    if (unifiedIdx !== 0) {
      const y = Math.floor(i / layerSize);
      const rem = i - y * layerSize;
      const z = Math.floor(rem / width);
      const x = rem - z * width;
      builder.setBlock(x, y, z, unifiedIdx);
    }
  }

  return builder.finalize();
}

/**
 * Decodes Vanilla Minecraft Structure Block (.nbt)
 */
function parseStructureNbt(root: NbtCompound, fileName: string): Schematic {
  const sizeList = root.size as number[] | undefined;
  if (!Array.isArray(sizeList) || sizeList.length < 3) {
    throw new Error('El archivo .nbt de Structure Block no contiene un campo "size" válido.');
  }

  const width = Number(sizeList[0] ?? 0);
  const height = Number(sizeList[1] ?? 0);
  const depth = Number(sizeList[2] ?? 0);

  let rawPalette = root.palette as NbtCompound[] | undefined;
  if (!Array.isArray(rawPalette) && Array.isArray(root.palettes) && root.palettes.length > 0) {
    rawPalette = root.palettes[0] as NbtCompound[];
  }
  const rawBlocks = root.blocks as NbtCompound[] | undefined;

  if (!Array.isArray(rawPalette) || !Array.isArray(rawBlocks)) {
    throw new Error('El archivo .nbt no contiene "palette" o "blocks" de Structure Block.');
  }

  const name = fileName.replace(/\.nbt$/i, '');
  const builder = createSchematicBuilder(width, height, depth, {
    name,
    author: typeof root.author === 'string' && root.author.trim() ? root.author.trim() : 'Structure Block',
    description: 'Estructura vanilla .nbt',
    mcDataVersion: typeof root.DataVersion === 'number' ? root.DataVersion : undefined,
  });

  const localToUnified = rawPalette.map((entry) => {
    const blockName = typeof entry.Name === 'string' ? entry.Name : 'minecraft:air';
    const properties: Record<string, string> = {};
    const rawProps = entry.Properties as NbtCompound | undefined;
    if (rawProps && typeof rawProps === 'object') {
      for (const [k, v] of Object.entries(rawProps)) {
        properties[k] = String(v);
      }
    }
    return builder.getUnifiedIndex({ name: blockName, properties });
  });

  for (const blk of rawBlocks) {
    const pos = blk.pos as number[] | undefined;
    const stateIdx = Number(blk.state ?? -1);
    if (!Array.isArray(pos) || pos.length < 3) continue;
    if (stateIdx < 0 || stateIdx >= localToUnified.length) continue;
    const unifiedIdx = localToUnified[stateIdx];
    if (unifiedIdx === 0) continue;
    builder.setBlock(Number(pos[0]), Number(pos[1]), Number(pos[2]), unifiedIdx);
  }

  return builder.finalize();
}

/**
 * Universal schematic parser supporting:
 * - .litematic (Litematica)
 * - .schem (WorldEdit / Sponge Schematic v2 & v3)
 * - .schematic (Legacy MCEdit / Alpha)
 * - .nbt (Vanilla Minecraft Structure Block)
 */
export async function parseSchematicFile(
  buffer: ArrayBuffer,
  fileName: string,
): Promise<Schematic> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.litematic')) {
    return await parseLitematic(buffer, fileName);
  }

  const { root } = await parseNbt(buffer);

  // Auto-detect by NBT structure regardless of file extension
  if (root.Regions && typeof root.Regions === 'object') {
    return await parseLitematic(buffer, fileName);
  }

  if (
    root.Schematic ||
    'BlockData' in root ||
    (root.Blocks && typeof root.Blocks === 'object' && !(root.Blocks instanceof Int8Array))
  ) {
    return parseSpongeSchem(root, fileName);
  }

  if (Array.isArray(root.size) && Array.isArray(root.blocks)) {
    return parseStructureNbt(root, fileName);
  }

  if (root.Blocks instanceof Int8Array && root.Data instanceof Int8Array) {
    return parseLegacySchematic(root, fileName);
  }

  throw new Error(
    `Formato no reconocido para "${fileName}". Formatos soportados: .litematic, .schem, .schematic y .nbt (Structure Block).`,
  );
}
