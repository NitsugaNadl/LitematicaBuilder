import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CameraPreset,
  Coord3,
  HoveredBlock,
  MeasurePoints,
  Schematic,
  ViewMode,
} from '../types/schematic';
import { buildHighlightGeometry, buildLayerGeometries } from './mesher';
import { getMinecraftAtlasTexture } from './textureAtlas';
import { vanillaAtlas } from './vanillaTextures';

interface Viewport3DProps {
  schematic: Schematic;
  viewMode: ViewMode;
  activeLayer: number;
  ghostOpacity: number;
  showGrid: boolean;
  highlightedBlock: string | null;
  cameraPresetRequest: { preset: CameraPreset; seq: number } | null;
  onHoverBlock: (block: HoveredBlock | null) => void;
  onSelectBlock: (block: HoveredBlock | null) => void;
  selectedBlock: HoveredBlock | null;
  vanillaReadyVersion: number;
  worldOffset: Coord3;
  completedLayers: Set<number>;
  checkedMaterials: Set<string>;
  hideCompleted: boolean;
  measureMode: boolean;
  measurePoints: MeasurePoints;
  onMeasureClick: (pos: Coord3) => void;
}

interface LayerMeshEntry {
  y: number;
  opaqueMesh: THREE.Mesh | null;
  translucentMesh: THREE.Mesh | null;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  schematic,
  viewMode,
  activeLayer,
  ghostOpacity,
  showGrid,
  highlightedBlock,
  cameraPresetRequest,
  onHoverBlock,
  onSelectBlock,
  selectedBlock,
  vanillaReadyVersion,
  worldOffset,
  completedLayers,
  checkedMaterials,
  hideCompleted,
  measureMode,
  measurePoints,
  onMeasureClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const layerMeshesRef = useRef<LayerMeshEntry[]>([]);
  const structureGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);
  const coordLabelsGroupRef = useRef<THREE.Group | null>(null);
  const measureGroupRef = useRef<THREE.Group | null>(null);
  const highlightMeshRef = useRef<THREE.Mesh | null>(null);
  const hoverBoxRef = useRef<THREE.LineSegments | null>(null);
  const selectBoxRef = useRef<THREE.LineSegments | null>(null);

  const materialsRef = useRef<{
    activeOpaque: THREE.MeshLambertMaterial;
    activeTranslucent: THREE.MeshLambertMaterial;
    ghostOpaque: THREE.MeshLambertMaterial;
    ghostTranslucent: THREE.MeshLambertMaterial;
    dimOpaque: THREE.MeshLambertMaterial;
    highlight: THREE.MeshBasicMaterial;
  } | null>(null);

  const stateRef = useRef({
    schematic,
    viewMode,
    activeLayer,
    onHoverBlock,
    onSelectBlock,
    measureMode,
    onMeasureClick,
  });
  stateRef.current = {
    schematic,
    viewMode,
    activeLayer,
    onHoverBlock,
    onSelectBlock,
    measureMode,
    onMeasureClick,
  };

  const applyCameraPreset = (preset: CameraPreset, sch: Schematic) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const cx = sch.size.x / 2;
    const cy = sch.size.y / 2;
    const cz = sch.size.z / 2;
    // Bounding-sphere framing so the entire build fits cleanly with comfortable margin
    const sphereRadius = Math.max(
      Math.hypot(sch.size.x, sch.size.y, sch.size.z) * 0.5,
      6,
    );
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const fitDist = (sphereRadius / Math.sin(fovRad / 2)) * 1.15;

    controls.target.set(cx, cy, cz);

    switch (preset) {
      case 'iso':
        camera.position.set(cx + fitDist * 0.65, cy + fitDist * 0.48, cz + fitDist * 0.65);
        break;
      case 'north':
        camera.position.set(cx, cy + fitDist * 0.22, cz - fitDist);
        break;
      case 'south':
        camera.position.set(cx, cy + fitDist * 0.22, cz + fitDist);
        break;
      case 'east':
        camera.position.set(cx + fitDist, cy + fitDist * 0.22, cz);
        break;
      case 'west':
        camera.position.set(cx - fitDist, cy + fitDist * 0.22, cz);
        break;
      case 'top':
        camera.position.set(cx, cy + fitDist * 1.1, cz + 0.01);
        break;
    }

    camera.lookAt(controls.target);
    controls.update();
  };

  // 1. Initialize Three.js scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0d111a');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      2000,
    );
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 600;
    controls.minDistance = 2;
    controlsRef.current = controls;

    // Crisp daylight lighting tuned for pixel-art block textures
    const hemiLight = new THREE.HemisphereLight('#f5f9ff', '#414b5e', 1.25);
    scene.add(hemiLight);

    const dirLight1 = new THREE.DirectionalLight('#ffffff', 0.85);
    dirLight1.position.set(60, 120, 80);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight('#c4dcff', 0.35);
    dirLight2.position.set(-70, 50, -60);
    scene.add(dirLight2);

    // Shared 16x16 Minecraft Texture Atlas
    const atlasTex = getMinecraftAtlasTexture();
    const materials = {
      activeOpaque: new THREE.MeshLambertMaterial({
        map: atlasTex,
        vertexColors: true,
        alphaTest: 0.4,
        side: THREE.DoubleSide,
      }),
      activeTranslucent: new THREE.MeshLambertMaterial({
        map: atlasTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }),
      ghostOpaque: new THREE.MeshLambertMaterial({
        map: atlasTex,
        vertexColors: true,
        alphaTest: 0.4,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
      ghostTranslucent: new THREE.MeshLambertMaterial({
        map: atlasTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
      dimOpaque: new THREE.MeshLambertMaterial({
        map: atlasTex,
        vertexColors: true,
        alphaTest: 0.4,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
      highlight: new THREE.MeshBasicMaterial({
        color: '#38f2b8',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    };
    materialsRef.current = materials;

    const structureGroup = new THREE.Group();
    scene.add(structureGroup);
    structureGroupRef.current = structureGroup;

    const gridGroup = new THREE.Group();
    scene.add(gridGroup);
    gridGroupRef.current = gridGroup;

    const coordLabelsGroup = new THREE.Group();
    scene.add(coordLabelsGroup);
    coordLabelsGroupRef.current = coordLabelsGroup;

    const measureGroup = new THREE.Group();
    scene.add(measureGroup);
    measureGroupRef.current = measureGroup;

    const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    const hoverBox = new THREE.LineSegments(
      boxEdges,
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }),
    );
    hoverBox.visible = false;
    scene.add(hoverBox);
    hoverBoxRef.current = hoverBox;

    const selectBox = new THREE.LineSegments(
      boxEdges,
      new THREE.LineBasicMaterial({ color: '#38f2b8', transparent: true, opacity: 1 }),
    );
    selectBox.visible = false;
    scene.add(selectBox);
    selectBoxRef.current = selectBox;

    // Raycasting for hover & click (works on thin panes/carpets/stairs too)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const pickVoxel = (clientX: number, clientY: number): HoveredBlock | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);

      const { schematic: sch, viewMode: mode, activeLayer: layerY } = stateRef.current;
      const targets: THREE.Object3D[] = [];
      for (const entry of layerMeshesRef.current) {
        const isInteractable =
          mode === 'full' ||
          (mode === 'singleY' && entry.y === layerY) ||
          (mode === 'topDown2D' && entry.y === layerY) ||
          (mode === 'upToY' && entry.y <= layerY);
        if (!isInteractable) continue;
        if (entry.opaqueMesh && entry.opaqueMesh.visible) targets.push(entry.opaqueMesh);
        if (entry.translucentMesh && entry.translucentMesh.visible) targets.push(entry.translucentMesh);
      }

      if (targets.length === 0) return null;
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length === 0) return null;

      const hit = hits[0];
      if (!hit.face) return null;

      // Tiny inset (-0.01) ensures thin panes, carpets, and torches resolve to their exact voxel
      const p = hit.point.clone().addScaledVector(hit.face.normal, -0.01);
      const vx = Math.floor(p.x);
      const vy = Math.floor(p.y);
      const vz = Math.floor(p.z);

      if (vx < 0 || vy < 0 || vz < 0 || vx >= sch.size.x || vy >= sch.size.y || vz >= sch.size.z) {
        return null;
      }

      const idx = sch.blocks[(vy * sch.size.z + vz) * sch.size.x + vx];
      if (idx === 0) return null;

      return {
        x: vx,
        y: vy,
        z: vz,
        state: sch.palette[idx],
      };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const hit = pickVoxel(e.clientX, e.clientY);
      stateRef.current.onHoverBlock(hit);
      if (hoverBoxRef.current) {
        if (hit) {
          hoverBoxRef.current.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
          hoverBoxRef.current.visible = true;
        } else {
          hoverBoxRef.current.visible = false;
        }
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 5) return;
      const hit = pickVoxel(e.clientX, e.clientY);
      if (stateRef.current.measureMode) {
        if (hit) {
          stateRef.current.onMeasureClick({ x: hit.x, y: hit.y, z: hit.z });
        }
        return;
      }
      stateRef.current.onSelectBlock(hit);
    };

    const handlePointerLeave = () => {
      stateRef.current.onHoverBlock(null);
      if (hoverBoxRef.current) hoverBoxRef.current.visible = false;
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      controls.dispose();
      Object.values(materials).forEach((m) => m.dispose());
      boxEdges.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      // Reset so React 19 StrictMode remount re-initializes grid and camera framing
      prevSchematicIdRef.current = null;
    };
  }, []);

  // 2. Rebuild layer meshes & grid whenever schematic or vanilla textures update
  const prevSchematicIdRef = useRef<string | null>(null);
  useEffect(() => {
    const group = structureGroupRef.current;
    const gridGroup = gridGroupRef.current;
    const materials = materialsRef.current;
    if (!group || !gridGroup || !materials) return;

    const useVanilla = vanillaReadyVersion > 0;
    const activeTex = useVanilla ? vanillaAtlas.getTexture() : getMinecraftAtlasTexture();
    materials.activeOpaque.map = activeTex;
    materials.activeTranslucent.map = activeTex;
    materials.ghostOpaque.map = activeTex;
    materials.ghostTranslucent.map = activeTex;
    materials.dimOpaque.map = activeTex;
    materials.activeOpaque.needsUpdate = true;
    materials.activeTranslucent.needsUpdate = true;
    materials.ghostOpaque.needsUpdate = true;
    materials.ghostTranslucent.needsUpdate = true;
    materials.dimOpaque.needsUpdate = true;

    for (const entry of layerMeshesRef.current) {
      if (entry.opaqueMesh) {
        entry.opaqueMesh.geometry.dispose();
        group.remove(entry.opaqueMesh);
      }
      if (entry.translucentMesh) {
        entry.translucentMesh.geometry.dispose();
        group.remove(entry.translucentMesh);
      }
    }
    layerMeshesRef.current = [];

    const hiddenBlocks = hideCompleted && checkedMaterials.size > 0 ? checkedMaterials : undefined;
    const layerGeoms = buildLayerGeometries(schematic, useVanilla, hiddenBlocks);
    for (const lg of layerGeoms) {
      let opaqueMesh: THREE.Mesh | null = null;
      let translucentMesh: THREE.Mesh | null = null;

      if (lg.opaque) {
        opaqueMesh = new THREE.Mesh(lg.opaque, materials.activeOpaque);
        group.add(opaqueMesh);
      }
      if (lg.translucent) {
        translucentMesh = new THREE.Mesh(lg.translucent, materials.activeTranslucent);
        translucentMesh.renderOrder = 2;
        group.add(translucentMesh);
      }
      layerMeshesRef.current.push({ y: lg.y, opaqueMesh, translucentMesh });
    }

    // Only reset grid & camera when switching to a different schematic (not on texture upgrade)
    if (prevSchematicIdRef.current !== schematic.id) {
      prevSchematicIdRef.current = schematic.id;

      while (gridGroup.children.length > 0) {
        gridGroup.remove(gridGroup.children[0]);
      }

      const { x: W, z: D } = schematic.size;
      const gridSize = Math.max(W, D, 16);
      const grid = new THREE.GridHelper(gridSize, gridSize, '#3b4a66', '#232a38');
      grid.position.set(W / 2, -0.01, D / 2);
      gridGroup.add(grid);

      const axisLen = Math.max(W, D) + 2;
      const xLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(axisLen, 0.02, 0),
        ]),
        new THREE.LineBasicMaterial({ color: '#ef4444' }),
      );
      const zLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(0, 0.02, axisLen),
        ]),
        new THREE.LineBasicMaterial({ color: '#3b82f6' }),
      );
      gridGroup.add(xLine, zLine);

      applyCameraPreset('iso', schematic);
    }
  }, [schematic, vanillaReadyVersion, hideCompleted, checkedMaterials]);

  // 3. Update layer visibility, ghost opacity, highlight & grid height
  useEffect(() => {
    const materials = materialsRef.current;
    const group = structureGroupRef.current;
    if (!materials || !group) return;

    materials.ghostOpaque.opacity = ghostOpacity;
    materials.ghostTranslucent.opacity = Math.min(0.12, Math.max(0.03, ghostOpacity * 0.35));

    const hasHighlight = Boolean(highlightedBlock);

    for (const entry of layerMeshesRef.current) {
      const y = entry.y;
      let visible = true;
      let isGhost = false;

      if (viewMode === 'full') {
        visible = !(hideCompleted && completedLayers.has(y));
        isGhost = false;
      } else if (viewMode === 'upToY') {
        visible = y <= activeLayer && !(hideCompleted && completedLayers.has(y) && y !== activeLayer);
        isGhost = y < activeLayer;
      } else if (viewMode === 'singleY' || viewMode === 'topDown2D') {
        visible = y === activeLayer;
        isGhost = false;
      }

      if (entry.opaqueMesh) {
        entry.opaqueMesh.visible = visible;
        if (hasHighlight && !isGhost) {
          entry.opaqueMesh.material = materials.dimOpaque;
        } else {
          entry.opaqueMesh.material = isGhost ? materials.ghostOpaque : materials.activeOpaque;
        }
      }
      if (entry.translucentMesh) {
        // Never show ghost glass panes from lower layers in upToY mode (keeps layer view crystal clear)
        const showTranslucent = visible && !isGhost;
        entry.translucentMesh.visible = showTranslucent;
        entry.translucentMesh.renderOrder = isGhost ? 1 : 2;
        entry.translucentMesh.material =
          hasHighlight && !isGhost ? materials.ghostTranslucent : materials.activeTranslucent;
      }
    }

    if (highlightMeshRef.current) {
      highlightMeshRef.current.geometry.dispose();
      group.remove(highlightMeshRef.current);
      highlightMeshRef.current = null;
    }

    if (highlightedBlock) {
      const minY = viewMode === 'singleY' || viewMode === 'topDown2D' ? activeLayer : 0;
      const maxY = viewMode === 'full' ? schematic.size.y - 1 : activeLayer;
      const geom = buildHighlightGeometry(schematic, highlightedBlock, minY, maxY);
      if (geom) {
        const mesh = new THREE.Mesh(geom, materials.highlight);
        mesh.renderOrder = 3;
        group.add(mesh);
        highlightMeshRef.current = mesh;
      }
    }

    if (gridGroupRef.current) {
      const gridY = viewMode === 'singleY' || viewMode === 'topDown2D' ? activeLayer : 0;
      gridGroupRef.current.position.y = gridY;
      gridGroupRef.current.visible = showGrid;
    }
  }, [
    schematic,
    viewMode,
    activeLayer,
    ghostOpacity,
    showGrid,
    highlightedBlock,
    vanillaReadyVersion,
    hideCompleted,
    completedLayers,
    checkedMaterials,
  ]);

  // 3b. Render crisp F3 coordinate labels around the 2D plan grid
  useEffect(() => {
    const labelGroup = coordLabelsGroupRef.current;
    if (!labelGroup) return;

    // Dispose old sprites
    while (labelGroup.children.length > 0) {
      const child = labelGroup.children[0] as THREE.Sprite;
      if (child.material instanceof THREE.SpriteMaterial) {
        child.material.map?.dispose();
        child.material.dispose();
      }
      labelGroup.remove(child);
    }

    if (viewMode !== 'topDown2D' || !showGrid) {
      labelGroup.visible = false;
      return;
    }

    labelGroup.visible = true;
    const { x: W, z: D } = schematic.size;
    const maxDim = Math.max(W, D);
    const step = maxDim <= 20 ? 2 : maxDim <= 48 ? 4 : 8;
    const yPos = activeLayer + 0.15;

    const makeTextSprite = (text: string, color: string, scale = 1.15) => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 48;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = 'rgba(13, 16, 22, 0.82)';
      ctx.fillRect(8, 6, 112, 36);
      ctx.strokeStyle = 'rgba(56, 242, 184, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(8, 6, 112, 36);
      ctx.font = 'bold 22px Consolas, monospace';
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 64, 25);

      const tex = new THREE.CanvasTexture(canvas);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(scale * 2.2, scale * 0.82, 1);
      sprite.renderOrder = 10;
      return sprite;
    };

    for (let x = 0; x < W; x += step) {
      const sp = makeTextSprite(`X:${x + worldOffset.x}`, '#f87171', 0.95);
      sp.position.set(x + 0.5, yPos, -1.1);
      labelGroup.add(sp);
    }
    for (let z = 0; z < D; z += step) {
      const sp = makeTextSprite(`Z:${z + worldOffset.z}`, '#60a5fa', 0.95);
      sp.position.set(-1.4, yPos, z + 0.5);
      labelGroup.add(sp);
    }

    // Compass markers on edges
    const northSp = makeTextSprite('N (-Z)', '#38f2b8', 1.1);
    northSp.position.set(W / 2, yPos, -2.5);
    labelGroup.add(northSp);

    const southSp = makeTextSprite('S (+Z)', '#94a3b8', 1.0);
    southSp.position.set(W / 2, yPos, D + 1.8);
    labelGroup.add(southSp);
  }, [schematic, viewMode, activeLayer, showGrid, worldOffset]);

  // 3c. Render 3D Ruler / Measurement markers & bounding box
  useEffect(() => {
    const mGroup = measureGroupRef.current;
    if (!mGroup) return;

    while (mGroup.children.length > 0) {
      const obj = mGroup.children[0] as THREE.LineSegments | THREE.Line;
      obj.geometry?.dispose();
      if (obj.material instanceof THREE.Material) obj.material.dispose();
      mGroup.remove(obj);
    }

    const { a, b } = measurePoints;
    if (!a) return;

    const addMarkerBox = (pt: Coord3, color: string) => {
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06));
      const box = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color, depthTest: false }),
      );
      box.position.set(pt.x + 0.5, pt.y + 0.5, pt.z + 0.5);
      box.renderOrder = 11;
      mGroup.add(box);
    };

    addMarkerBox(a, '#facc15');
    if (b) {
      addMarkerBox(b, '#38bdf8');

      // Direct line between centers
      const lineGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(a.x + 0.5, a.y + 0.5, a.z + 0.5),
        new THREE.Vector3(b.x + 0.5, b.y + 0.5, b.z + 0.5),
      ]);
      const line = new THREE.Line(
        lineGeom,
        new THREE.LineBasicMaterial({ color: '#facc15', depthTest: false }),
      );
      line.renderOrder = 12;
      mGroup.add(line);

      // Axis-aligned bounding box covering both endpoints
      const minX = Math.min(a.x, b.x);
      const minY = Math.min(a.y, b.y);
      const minZ = Math.min(a.z, b.z);
      const spanX = Math.abs(b.x - a.x) + 1;
      const spanY = Math.abs(b.y - a.y) + 1;
      const spanZ = Math.abs(b.z - a.z) + 1;

      const bboxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(spanX, spanY, spanZ));
      const bbox = new THREE.LineSegments(
        bboxEdges,
        new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 }),
      );
      bbox.position.set(minX + spanX / 2, minY + spanY / 2, minZ + spanZ / 2);
      bbox.renderOrder = 10;
      mGroup.add(bbox);
    }
  }, [measurePoints]);

  // 4. Auto-aim top-down camera when entering topDown2D mode
  useEffect(() => {
    if (viewMode === 'topDown2D') {
      applyCameraPreset('top', schematic);
    }
  }, [viewMode, schematic]);

  // 5. Handle explicit camera preset clicks
  useEffect(() => {
    if (!cameraPresetRequest) return;
    applyCameraPreset(cameraPresetRequest.preset, schematic);
  }, [cameraPresetRequest, schematic]);

  // 6. Update selected block wireframe box
  useEffect(() => {
    if (!selectBoxRef.current) return;
    if (selectedBlock) {
      selectBoxRef.current.position.set(
        selectedBlock.x + 0.5,
        selectedBlock.y + 0.5,
        selectedBlock.z + 0.5,
      );
      selectBoxRef.current.visible = true;
    } else {
      selectBoxRef.current.visible = false;
    }
  }, [selectedBlock]);

  return <div ref={containerRef} className="viewport-canvas" />;
};
