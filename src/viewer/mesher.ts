import * as THREE from 'three';
import { getBlockVisual } from '../data/blockColors';
import { Schematic } from '../types/schematic';
import { BoxPart, getBlockShape, isNonCubeBlockName } from './blockShapes';
import {
  BlockFaceMap,
  FaceTextureSpec,
  getBlockFaceMap,
  getTileUVRect,
  TileId,
} from './textureAtlas';
import {
  getVanillaBlockFaceMap,
  vanillaAtlas,
  VanillaBlockFaceMap,
} from './vanillaTextures';

export interface LayerGeometrySet {
  y: number;
  opaque: THREE.BufferGeometry | null;
  translucent: THREE.BufferGeometry | null;
}

type FaceKey = 'top' | 'bottom' | 'east' | 'west' | 'south' | 'north';

interface FaceDef {
  key: FaceKey;
  dir: [number, number, number];
  shade: number;
}

const FACES: FaceDef[] = [
  { key: 'top', dir: [0, 1, 0], shade: 1.0 },
  { key: 'bottom', dir: [0, -1, 0], shade: 0.62 },
  { key: 'east', dir: [1, 0, 0], shade: 0.84 },
  { key: 'west', dir: [-1, 0, 0], shade: 0.78 },
  { key: 'south', dir: [0, 0, 1], shade: 0.9 },
  { key: 'north', dir: [0, 0, -1], shade: 0.74 },
];

const WHITE = new THREE.Color('#ffffff');

interface UVRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const OVERRIDE_TO_VANILLA_KEY: Partial<Record<TileId, string>> = {
  iron_metal: 'iron_block@#4c525e',
  log_side: 'oak_log',
  planks: 'oak_planks',
  campfire: 'campfire_log_lit',
  cobblestone: 'cobblestone',
  dirt: 'dirt',
  leaves: 'oak_leaves@#6ab04c',
};

class MeshAccumulator {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  uvs: number[] = [];
  indices: number[] = [];
  vertexCount = 0;

  pushBoxFace(
    bx: number,
    by: number,
    bz: number,
    part: BoxPart,
    face: FaceDef,
    uvRect: UVRect,
    tintColor: THREE.Color,
  ) {
    const base = this.vertexCount;
    const { minX, minY, minZ, maxX, maxY, maxZ } = part;

    const r = tintColor.r * face.shade;
    const g = tintColor.g * face.shade;
    const b = tintColor.b * face.shade;

    const uSpan = uvRect.u1 - uvRect.u0;
    const vSpan = uvRect.v1 - uvRect.v0;

    let corners: [number, number, number][];
    let localUVs: [number, number][];

    switch (face.key) {
      case 'top':
        corners = [
          [minX, maxY, maxZ],
          [maxX, maxY, maxZ],
          [maxX, maxY, minZ],
          [minX, maxY, minZ],
        ];
        localUVs = [
          [minX, 1 - maxZ],
          [maxX, 1 - maxZ],
          [maxX, 1 - minZ],
          [minX, 1 - minZ],
        ];
        break;
      case 'bottom':
        corners = [
          [minX, minY, minZ],
          [maxX, minY, minZ],
          [maxX, minY, maxZ],
          [minX, minY, maxZ],
        ];
        localUVs = [
          [minX, 1 - minZ],
          [maxX, 1 - minZ],
          [maxX, 1 - maxZ],
          [minX, 1 - maxZ],
        ];
        break;
      case 'east':
        corners = [
          [maxX, minY, maxZ],
          [maxX, minY, minZ],
          [maxX, maxY, minZ],
          [maxX, maxY, maxZ],
        ];
        localUVs = [
          [1 - maxZ, minY],
          [1 - minZ, minY],
          [1 - minZ, maxY],
          [1 - maxZ, maxY],
        ];
        break;
      case 'west':
        corners = [
          [minX, minY, minZ],
          [minX, minY, maxZ],
          [minX, maxY, maxZ],
          [minX, maxY, minZ],
        ];
        localUVs = [
          [minZ, minY],
          [maxZ, minY],
          [maxZ, maxY],
          [minZ, maxY],
        ];
        break;
      case 'south':
        corners = [
          [minX, minY, maxZ],
          [maxX, minY, maxZ],
          [maxX, maxY, maxZ],
          [minX, maxY, maxZ],
        ];
        localUVs = [
          [minX, minY],
          [maxX, minY],
          [maxX, maxY],
          [minX, maxY],
        ];
        break;
      case 'north':
        corners = [
          [maxX, minY, minZ],
          [minX, minY, minZ],
          [minX, maxY, minZ],
          [maxX, maxY, minZ],
        ];
        localUVs = [
          [1 - maxX, minY],
          [1 - minX, minY],
          [1 - minX, maxY],
          [1 - maxX, maxY],
        ];
        break;
    }

    if (part.uvFull) {
      localUVs = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ];
    }

    for (let i = 0; i < 4; i++) {
      const [cx, cy, cz] = corners[i];
      const [lu, lv] = localUVs[i];
      this.positions.push(bx + cx, by + cy, bz + cz);
      this.normals.push(face.dir[0], face.dir[1], face.dir[2]);
      this.colors.push(r, g, b);
      this.uvs.push(uvRect.u0 + lu * uSpan, uvRect.v0 + lv * vSpan);
    }

    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    this.vertexCount += 4;
  }

  build(): THREE.BufferGeometry | null {
    if (this.vertexCount === 0) return null;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geom.setIndex(this.indices);
    geom.computeBoundingSphere();
    return geom;
  }
}

interface PaletteCacheEntry {
  color: THREE.Color;
  translucent: boolean;
  isFullOpaqueCube: boolean;
  proceduralMap: BlockFaceMap;
  vanillaMap: VanillaBlockFaceMap;
}

/**
 * Builds one opaque and one translucent BufferGeometry per Y layer.
 * When `useVanillaAtlas` is true, uses the dynamic official Minecraft PNG atlas;
 * otherwise uses the instant offline procedural atlas.
 */
export function buildLayerGeometries(
  schematic: Schematic,
  useVanillaAtlas = true,
  hiddenBlocks?: Set<string>,
): LayerGeometrySet[] {
  const { size, blocks, palette } = schematic;
  const { x: W, y: H, z: D } = size;

  const paletteCache: PaletteCacheEntry[] = palette.map((state, idx) => {
    const proceduralMap = getBlockFaceMap(state);
    const vanillaMap = getVanillaBlockFaceMap(state);
    if (idx === 0) {
      return {
        color: WHITE,
        translucent: false,
        isFullOpaqueCube: false,
        proceduralMap,
        vanillaMap,
      };
    }
    const v = getBlockVisual(state.name);
    const translucent = Boolean(v.translucent);
    const isLeaves = state.name.includes('leaves');
    const isDoubleSlab =
      state.name.endsWith('_slab') && state.properties.type === 'double';
    const isFullCube = isDoubleSlab || !isNonCubeBlockName(state.name);
    const isHidden = hiddenBlocks?.has(state.name) ?? false;
    return {
      color: new THREE.Color(v.color),
      translucent,
      // Leaves have cutout alpha holes so neighbors behind them must not be culled
      isFullOpaqueCube: !translucent && !isLeaves && !isHidden && isFullCube,
      proceduralMap,
      vanillaMap,
    };
  });

  const isFullOpaqueAt = (x: number, y: number, z: number): boolean => {
    if (x < 0 || z < 0 || x >= W || z >= D) return false;
    const idx = blocks[(y * D + z) * W + x];
    return idx !== 0 && paletteCache[idx].isFullOpaqueCube;
  };

  const hasConnectableAt = (x: number, y: number, z: number): boolean => {
    if (x < 0 || z < 0 || x >= W || z >= D) return false;
    return blocks[(y * D + z) * W + x] !== 0;
  };

  const layers: LayerGeometrySet[] = [];

  for (let y = 0; y < H; y++) {
    const opaqueAcc = new MeshAccumulator();
    const translucentAcc = new MeshAccumulator();

    for (let z = 0; z < D; z++) {
      const rowOffset = (y * D + z) * W;
      for (let x = 0; x < W; x++) {
        const idx = blocks[rowOffset + x];
        if (idx === 0) continue;

        const state = palette[idx];
        if (hiddenBlocks && hiddenBlocks.has(state.name)) continue;
        const entry = paletteCache[idx];
        const acc = entry.translucent ? translucentAcc : opaqueAcc;

        const neighbors = {
          north: hasConnectableAt(x, y, z - 1),
          south: hasConnectableAt(x, y, z + 1),
          east: hasConnectableAt(x + 1, y, z),
          west: hasConnectableAt(x - 1, y, z),
        };

        const shape = getBlockShape(state, neighbors);

        for (const part of shape.parts) {
          for (const face of FACES) {
            const [dx, dy, dz] = face.dir;

            if (shape.isFullCube && dy === 0) {
              const nx = x + dx;
              const nz = z + dz;
              if (!entry.translucent && isFullOpaqueAt(nx, y, nz)) {
                continue;
              }
              if (entry.translucent && nx >= 0 && nz >= 0 && nx < W && nz < D) {
                const nIdx = blocks[(y * D + nz) * W + nx];
                if (nIdx !== 0 && (paletteCache[nIdx].isFullOpaqueCube || nIdx === idx)) {
                  continue;
                }
              }
            }

            if (useVanillaAtlas) {
              const overrideKey =
                part.vanillaKeyOverride ??
                (part.tileOverride ? OVERRIDE_TO_VANILLA_KEY[part.tileOverride] : undefined);
              const atlasKey = overrideKey ?? entry.vanillaMap[face.key].atlasKey;
              const uvRect = vanillaAtlas.getUVRect(atlasKey);
              if (uvRect) {
                acc.pushBoxFace(x, y, z, part, face, uvRect, WHITE);
                continue;
              }
            }

            // Procedural fallback path
            let spec: FaceTextureSpec = entry.proceduralMap[face.key];
            if (part.tileOverride) {
              spec = {
                tile: part.tileOverride,
                tinted: part.tintedOverride ?? true,
                tintHex: part.colorOverride,
              };
            }
            const tint = spec.tinted
              ? spec.tintHex
                ? new THREE.Color(spec.tintHex)
                : entry.color
              : WHITE;
            acc.pushBoxFace(x, y, z, part, face, getTileUVRect(spec.tile), tint);
          }
        }
      }
    }

    layers.push({
      y,
      opaque: opaqueAcc.build(),
      translucent: translucentAcc.build(),
    });
  }

  return layers;
}

export function buildHighlightGeometry(
  schematic: Schematic,
  targetBlockName: string,
  minY: number,
  maxY: number,
): THREE.BufferGeometry | null {
  const { size, blocks, palette } = schematic;
  const { x: W, y: H, z: D } = size;

  const matchingPalette = new Uint8Array(palette.length);
  for (let i = 1; i < palette.length; i++) {
    if (palette[i].name === targetBlockName) matchingPalette[i] = 1;
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertexCount = 0;

  const yStart = Math.max(0, minY);
  const yEnd = Math.min(H - 1, maxY);
  const eps = 0.018;

  const fullCorners: Record<FaceKey, [number, number, number][]> = {
    top: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    bottom: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    east: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    west: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    south: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    north: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  };

  for (let y = yStart; y <= yEnd; y++) {
    for (let z = 0; z < D; z++) {
      const rowOffset = (y * D + z) * W;
      for (let x = 0; x < W; x++) {
        const idx = blocks[rowOffset + x];
        if (idx === 0 || !matchingPalette[idx]) continue;

        for (const face of FACES) {
          const [dx, dy, dz] = face.dir;
          const base = vertexCount;
          const corners = fullCorners[face.key];
          for (let i = 0; i < 4; i++) {
            const [cx, cy, cz] = corners[i];
            positions.push(x + cx + dx * eps, y + cy + dy * eps, z + cz + dz * eps);
            normals.push(dx, dy, dz);
          }
          indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          vertexCount += 4;
        }
      }
    }
  }

  if (vertexCount === 0) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}
