import * as THREE from 'three';
import { getBlockVisual } from '../data/blockColors';
import { Schematic } from '../types/schematic';

export interface LayerGeometrySet {
  y: number;
  opaque: THREE.BufferGeometry | null;
  translucent: THREE.BufferGeometry | null;
}

interface FaceDef {
  dir: [number, number, number];
  corners: [number, number, number][];
  shade: number;
}

const FACES: FaceDef[] = [
  // +Y (top)
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    shade: 1.0,
  },
  // -Y (bottom)
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    shade: 0.62,
  },
  // +X (east)
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    shade: 0.84,
  },
  // -X (west)
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    shade: 0.78,
  },
  // +Z (south)
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    shade: 0.9,
  },
  // -Z (north)
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    shade: 0.74,
  },
];

const FACE_UVS = [0, 0, 1, 0, 1, 1, 0, 1];

/**
 * Generates a subtle 16x16 pixel-art voxel texture with crisp borders
 * so every block in a wall or roof is easily distinguishable and countable.
 */
export function createVoxelTexture(): THREE.CanvasTexture {
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Subtle Minecraft-like pixel variation
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const isBorder = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      if (isBorder) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.fillRect(x, y, 1, 1);
      } else {
        const seed = (x * 37 + y * 91) % 17;
        if (seed < 4) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
          ctx.fillRect(x, y, 1, 1);
        } else if (seed > 13) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

class MeshAccumulator {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  uvs: number[] = [];
  indices: number[] = [];
  vertexCount = 0;

  pushFace(x: number, y: number, z: number, face: FaceDef, color: THREE.Color) {
    const base = this.vertexCount;
    const r = color.r * face.shade;
    const g = color.g * face.shade;
    const b = color.b * face.shade;

    for (let i = 0; i < 4; i++) {
      const [cx, cy, cz] = face.corners[i];
      this.positions.push(x + cx, y + cy, z + cz);
      this.normals.push(face.dir[0], face.dir[1], face.dir[2]);
      this.colors.push(r, g, b);
    }

    this.uvs.push(...FACE_UVS);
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

/**
 * Builds one opaque and one translucent BufferGeometry per Y layer.
 * Horizontal faces (X/Z) are culled against opaque neighbors in the same layer;
 * vertical faces (+Y/-Y) are kept so slicing at any Y always reveals solid floors/tops.
 */
export function buildLayerGeometries(schematic: Schematic): LayerGeometrySet[] {
  const { size, blocks, palette } = schematic;
  const { x: W, y: H, z: D } = size;

  // Precompute visual info per palette entry
  const paletteVisuals = palette.map((state) => {
    const v = getBlockVisual(state.name);
    return {
      color: new THREE.Color(v.color),
      translucent: Boolean(v.translucent),
    };
  });

  const isOpaqueAt = (x: number, y: number, z: number): boolean => {
    if (x < 0 || z < 0 || x >= W || z >= D) return false;
    const idx = blocks[(y * D + z) * W + x];
    if (idx === 0) return false;
    return !paletteVisuals[idx].translucent;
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

        const vis = paletteVisuals[idx];
        const acc = vis.translucent ? translucentAcc : opaqueAcc;

        for (const face of FACES) {
          const [dx, dy, dz] = face.dir;
          // Always keep +Y and -Y faces so slicing any Y layer is clean and solid
          if (dy === 0) {
            const nx = x + dx;
            const nz = z + dz;
            if (!vis.translucent && isOpaqueAt(nx, y, nz)) {
              continue;
            }
            if (vis.translucent) {
              // Cull translucent face against same block or opaque neighbor
              if (nx >= 0 && nz >= 0 && nx < W && nz < D) {
                const nIdx = blocks[(y * D + nz) * W + nx];
                if (nIdx !== 0 && (!paletteVisuals[nIdx].translucent || nIdx === idx)) {
                  continue;
                }
              }
            }
          }
          acc.pushFace(x, y, z, face, vis.color);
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

/**
 * Builds a slightly inflated wireframe-like highlight shell for all blocks
 * matching `targetBlockName` within the currently visible Y range.
 */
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

  const acc = new MeshAccumulator();
  const highlightColor = new THREE.Color('#38f2b8');
  const yStart = Math.max(0, minY);
  const yEnd = Math.min(H - 1, maxY);

  for (let y = yStart; y <= yEnd; y++) {
    for (let z = 0; z < D; z++) {
      const rowOffset = (y * D + z) * W;
      for (let x = 0; x < W; x++) {
        const idx = blocks[rowOffset + x];
        if (idx === 0 || !matchingPalette[idx]) continue;

        for (const face of FACES) {
          // Slight outward offset to prevent z-fighting
          const eps = 0.015;
          const [dx, dy, dz] = face.dir;
          const base = acc.vertexCount;
          for (let i = 0; i < 4; i++) {
            const [cx, cy, cz] = face.corners[i];
            acc.positions.push(x + cx + dx * eps, y + cy + dy * eps, z + cz + dz * eps);
            acc.normals.push(dx, dy, dz);
            acc.colors.push(highlightColor.r, highlightColor.g, highlightColor.b);
          }
          acc.uvs.push(...FACE_UVS);
          acc.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          acc.vertexCount += 4;
        }
      }
    }
  }

  return acc.build();
}
