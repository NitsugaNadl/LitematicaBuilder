import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CameraPreset, HoveredBlock, Schematic, ViewMode } from '../types/schematic';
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
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const layerMeshesRef = useRef<LayerMeshEntry[]>([]);
  const structureGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);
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
  });
  stateRef.current = { schematic, viewMode, activeLayer, onHoverBlock, onSelectBlock };

  const applyCameraPreset = (preset: CameraPreset, sch: Schematic) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const cx = sch.size.x / 2;
    const cy = sch.size.y / 2;
    const cz = sch.size.z / 2;
    const radius = Math.max(sch.size.x, sch.size.y, sch.size.z, 8);
    const dist = radius * 1.65;

    controls.target.set(cx, cy, cz);

    switch (preset) {
      case 'iso':
        camera.position.set(cx + dist * 0.78, cy + dist * 0.65, cz + dist * 0.78);
        break;
      case 'north':
        camera.position.set(cx, cy + dist * 0.25, cz - dist * 1.15);
        break;
      case 'south':
        camera.position.set(cx, cy + dist * 0.25, cz + dist * 1.15);
        break;
      case 'east':
        camera.position.set(cx + dist * 1.15, cy + dist * 0.25, cz);
        break;
      case 'west':
        camera.position.set(cx - dist * 1.15, cy + dist * 0.25, cz);
        break;
      case 'top':
        camera.position.set(cx, cy + dist * 1.35, cz + 0.01);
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
    scene.background = new THREE.Color('#11141a');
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
      }),
      activeTranslucent: new THREE.MeshLambertMaterial({
        map: atlasTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
      ghostOpaque: new THREE.MeshLambertMaterial({
        map: atlasTex,
        vertexColors: true,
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

    const layerGeoms = buildLayerGeometries(schematic, useVanilla);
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
  }, [schematic, vanillaReadyVersion]);

  // 3. Update layer visibility, ghost opacity, highlight & grid height
  useEffect(() => {
    const materials = materialsRef.current;
    const group = structureGroupRef.current;
    if (!materials || !group) return;

    materials.ghostOpaque.opacity = ghostOpacity;
    materials.ghostTranslucent.opacity = Math.max(0.06, ghostOpacity * 0.6);

    const hasHighlight = Boolean(highlightedBlock);

    for (const entry of layerMeshesRef.current) {
      const y = entry.y;
      let visible = true;
      let isGhost = false;

      if (viewMode === 'full') {
        visible = true;
        isGhost = false;
      } else if (viewMode === 'upToY') {
        visible = y <= activeLayer;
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
        entry.translucentMesh.visible = visible;
        entry.translucentMesh.material = isGhost
          ? materials.ghostTranslucent
          : materials.activeTranslucent;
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
  }, [schematic, viewMode, activeLayer, ghostOpacity, showGrid, highlightedBlock, vanillaReadyVersion]);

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
