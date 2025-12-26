import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import rhino3dm from 'rhino3dm/rhino3dm.module.js';
import ClipperLib from 'clipper-lib';
import * as XLSX from 'xlsx';
import { SITE_PRESETS } from './presets.js';
import { COUNTRIES } from './countries.js';
import { resolveStandard } from './standards.js';
import './style.css';

const viewport3d = document.getElementById('viewport3d');
const reportPanel = document.getElementById('reportPanel');
const quickStats = document.getElementById('quickStats');
const standardPill = document.getElementById('standardPill');
const standardNote = document.getElementById('standardNote');

const inputElements = {
  location: document.getElementById('location'),
  sitePreset: document.getElementById('sitePreset'),
  siteWidth: document.getElementById('siteWidth'),
  siteDepth: document.getElementById('siteDepth'),
  setback: document.getElementById('setback'),
  farCap: document.getElementById('farCap'),
  gfaTarget: document.getElementById('gfaTarget'),
  totalHeight: document.getElementById('totalHeight'),
  podiumArea: document.getElementById('podiumArea'),
  podiumFloors: document.getElementById('podiumFloors'),
  podiumRotation: document.getElementById('podiumRotation'),
  podiumColor: document.getElementById('podiumColor'),
  officeArea: document.getElementById('officeArea'),
  officeFloors: document.getElementById('officeFloors'),
  officeRotation: document.getElementById('officeRotation'),
  officeColor: document.getElementById('officeColor'),
  retailArea: document.getElementById('retailArea'),
  retailFloors: document.getElementById('retailFloors'),
  retailRotation: document.getElementById('retailRotation'),
  retailColor: document.getElementById('retailColor'),
  residenceArea: document.getElementById('residenceArea'),
  residenceFloors: document.getElementById('residenceFloors'),
  residenceRotation: document.getElementById('residenceRotation'),
  residenceColor: document.getElementById('residenceColor'),
  reportName: document.getElementById('reportName'),
  includeFloorBreakdown: document.getElementById('includeFloorBreakdown')
};

const FLOOR_HEIGHTS = {
  podium: 4.5,
  office: 4.0,
  retail: 4.2,
  residence: 3.3
};

const defaults = {
  location: 'United Arab Emirates',
  sitePreset: SITE_PRESETS[0].id,
  siteWidth: 120,
  siteDepth: 90,
  setback: 4,
  farCap: 8,
  gfaTarget: 120000,
  totalHeight: 240,
  podiumArea: 2800,
  podiumFloors: 6,
  podiumRotation: 0,
  podiumColor: '#ffcf9c',
  officeArea: 2200,
  officeFloors: 28,
  officeRotation: 0,
  officeColor: '#ffb1b1',
  retailArea: 2000,
  retailFloors: 4,
  retailRotation: 0,
  retailColor: '#fff1a6',
  residenceArea: 1800,
  residenceFloors: 32,
  residenceRotation: 0,
  residenceColor: '#bdd9ff',
  reportName: 'Dubai Tower Study',
  includeFloorBreakdown: true
};

const state = { ...defaults };

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1500);
camera.position.set(40, 36, 40);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(1, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
viewport3d.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
keyLight.position.set(30, 40, 20);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffffff, 0.35);
fillLight.position.set(-20, 15, -30);
scene.add(fillLight);

const grid = new THREE.GridHelper(140, 28, 0x333333, 0x1c1c1c);
grid.position.y = 0;
scene.add(grid);

const massingGroup = new THREE.Group();
scene.add(massingGroup);

const siteGroup = new THREE.Group();
scene.add(siteGroup);

const contextGroup = new THREE.Group();
scene.add(contextGroup);

const CLIPPER_SCALE = 1000;

function toClipperPath(points) {
  return points.map(([x, y]) => ({
    X: Math.round(x * CLIPPER_SCALE),
    Y: Math.round(y * CLIPPER_SCALE)
  }));
}

function fromClipperPath(path) {
  return path.map((point) => [point.X / CLIPPER_SCALE, point.Y / CLIPPER_SCALE]);
}

function offsetPolygon(points, delta) {
  const offset = new ClipperLib.ClipperOffset();
  const path = toClipperPath(points);
  offset.AddPath(path, ClipperLib.JoinType.jtRound, ClipperLib.EndType.etClosedPolygon);
  const solution = new ClipperLib.Paths();
  offset.Execute(solution, delta * CLIPPER_SCALE);
  if (!solution.length) {
    return null;
  }
  return fromClipperPath(solution[0]);
}

function polygonArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

function polygonCentroid(points) {
  let cx = 0;
  let cy = 0;
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  area *= 0.5;
  const factor = area === 0 ? 0 : 1 / (6 * area);
  return [cx * factor, cy * factor];
}

function polygonBounds(points) {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys)
  };
}

function scalePolygon(points, scale, center) {
  return points.map(([x, y]) => [
    center[0] + (x - center[0]) * scale,
    center[1] + (y - center[1]) * scale
  ]);
}

function scalePolygonToArea(points, targetArea) {
  const area = polygonArea(points);
  if (area <= 0) {
    return points;
  }
  const scale = Math.sqrt(targetArea / area);
  const center = polygonCentroid(points);
  return scalePolygon(points, Math.min(scale, 1), center);
}

function fitPolygonToBounds(points, bounds, padding = 0.9) {
  const current = polygonBounds(points);
  const width = current.maxX - current.minX || 1;
  const height = current.maxY - current.minY || 1;
  const maxWidth = (bounds.maxX - bounds.minX) * padding;
  const maxHeight = (bounds.maxY - bounds.minY) * padding;
  const scale = Math.min(maxWidth / width, maxHeight / height, 1);
  return scalePolygon(points, scale, polygonCentroid(points));
}

function translatePolygon(points, dx, dy) {
  return points.map(([x, y]) => [x + dx, y + dy]);
}

function createRectanglePolygon(width, depth) {
  const w = width * 0.5;
  const d = depth * 0.5;
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d]
  ];
}

function createShape(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], index) => {
    if (index === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  });
  shape.closePath();
  return shape;
}

function createSlabGeometry(points, thickness) {
  const shape = createShape(points);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    steps: 1
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, thickness / 2, 0);
  return geometry;
}

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    child.geometry?.dispose();
  }
}

function buildContext(siteWidth, siteDepth) {
  const seed = Math.round(siteWidth * 10 + siteDepth);
  let value = seed % 2147483647;
  const random = () => {
    value = (value * 48271) % 2147483647;
    return value / 2147483647;
  };

  const contextMaterial = new THREE.MeshStandardMaterial({
    color: 0x1c1d22,
    roughness: 0.9,
    metalness: 0
  });

  const spacingX = siteWidth * 0.75;
  const spacingZ = siteDepth * 0.75;
  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const width = 6 + random() * 10;
    const depth = 6 + random() * 10;
    const height = 8 + random() * 30;
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const mesh = new THREE.Mesh(geometry, contextMaterial);
    const x = (random() - 0.5) * spacingX * 2;
    const z = (random() - 0.5) * spacingZ * 2;
    const offsetX = Math.sign(x) * (siteWidth * 0.6 + random() * 20);
    const offsetZ = Math.sign(z) * (siteDepth * 0.6 + random() * 20);
    mesh.position.set(x + offsetX, height * 0.5, z + offsetZ);
    contextGroup.add(mesh);
  }
}


function formatNumber(value) {
  return Math.round(value).toLocaleString('en-US');
}

function getProgramBlocks(effectiveFloors) {
  return [
    {
      key: 'podium',
      label: 'Podium',
      area: state.podiumArea,
      floors: effectiveFloors.podium,
      rotation: state.podiumRotation,
      color: state.podiumColor,
      floorHeight: FLOOR_HEIGHTS.podium
    },
    {
      key: 'retail',
      label: 'Retail',
      area: state.retailArea,
      floors: effectiveFloors.retail,
      rotation: state.retailRotation,
      color: state.retailColor,
      floorHeight: FLOOR_HEIGHTS.retail
    },
    {
      key: 'office',
      label: 'Office',
      area: state.officeArea,
      floors: effectiveFloors.office,
      rotation: state.officeRotation,
      color: state.officeColor,
      floorHeight: FLOOR_HEIGHTS.office
    },
    {
      key: 'residence',
      label: 'Residence',
      area: state.residenceArea,
      floors: effectiveFloors.residence,
      rotation: state.residenceRotation,
      color: state.residenceColor,
      floorHeight: FLOOR_HEIGHTS.residence
    }
  ];
}

function resolveFloorsByHeight() {
  const floors = {
    podium: state.podiumFloors,
    retail: state.retailFloors,
    office: state.officeFloors,
    residence: state.residenceFloors
  };

  const heights = {
    podium: floors.podium * FLOOR_HEIGHTS.podium,
    retail: floors.retail * FLOOR_HEIGHTS.retail,
    office: floors.office * FLOOR_HEIGHTS.office,
    residence: floors.residence * FLOOR_HEIGHTS.residence
  };

  let total = heights.podium + heights.retail + heights.office + heights.residence;
  if (total <= state.totalHeight) {
    return floors;
  }

  const order = ['residence', 'office', 'retail', 'podium'];
  while (total > state.totalHeight) {
    const target = order.find((key) => floors[key] > 0);
    if (!target) {
      break;
    }
    floors[target] -= 1;
    total -= FLOOR_HEIGHTS[target];
  }

  return floors;
}

function computeMetrics(buildablePolygon, effectiveFloors) {
  const siteArea = polygonArea(buildablePolygon.site);
  const buildableArea = polygonArea(buildablePolygon.buildable);
  const blocks = getProgramBlocks(effectiveFloors);
  const totalHeightUsed = blocks.reduce(
    (sum, block) => sum + block.floors * block.floorHeight,
    0
  );
  const gfaUsed = blocks.reduce((sum, block) => sum + block.area * block.floors, 0);
  const farUsed = siteArea > 0 ? gfaUsed / siteArea : 0;

  return {
    siteArea,
    buildableArea,
    totalHeightUsed,
    gfaUsed,
    farUsed,
    blocks
  };
}

function buildMassing() {
  const preset = SITE_PRESETS.find((item) => item.id === state.sitePreset) || SITE_PRESETS[0];
  const sitePolygon = createRectanglePolygon(state.siteWidth, state.siteDepth);
  const buildable = offsetPolygon(sitePolygon, -state.setback) || sitePolygon;
  const buildableArea = polygonArea(buildable);
  const buildableBounds = polygonBounds(buildable);
  const buildableCenter = polygonCentroid(buildable);

  const effectiveFloors = resolveFloorsByHeight();
  const metrics = computeMetrics(
    {
      site: sitePolygon,
      buildable
    },
    effectiveFloors
  );

  clearGroup(massingGroup);
  clearGroup(siteGroup);
  clearGroup(contextGroup);

  const siteMaterial = new THREE.MeshStandardMaterial({
    color: 0x121318,
    roughness: 0.9,
    metalness: 0
  });
  const siteShape = createShape(sitePolygon);
  const siteGeometry = new THREE.ExtrudeGeometry(siteShape, {
    depth: 0.2,
    bevelEnabled: false
  });
  siteGeometry.rotateX(-Math.PI / 2);
  const siteMesh = new THREE.Mesh(siteGeometry, siteMaterial);
  siteMesh.position.y = -0.1;
  siteGroup.add(siteMesh);

  let currentHeight = 0;
  const exportMeshes = [];
  metrics.blocks.forEach((block) => {
    if (block.floors <= 0) {
      return;
    }
    const targetArea = Math.min(block.area, buildableArea);
    let footprint = scalePolygonToArea(preset.polygon, targetArea);
    footprint = fitPolygonToBounds(footprint, buildableBounds, 0.92);
    const footprintCenter = polygonCentroid(footprint);
    footprint = translatePolygon(
      footprint,
      buildableCenter[0] - footprintCenter[0],
      buildableCenter[1] - footprintCenter[1]
    );
    const thickness = Math.max(0.18, block.floorHeight * 0.18);
    const geometry = createSlabGeometry(footprint, thickness);
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(block.color),
      metalness: 0,
      roughness: 0.6
    });

    const mesh = new THREE.InstancedMesh(geometry, material, block.floors);
    const rotationRad = THREE.MathUtils.degToRad(block.rotation);
    const tempMatrix = new THREE.Matrix4();
    const rotationMatrix = new THREE.Matrix4().makeRotationY(rotationRad);

    for (let i = 0; i < block.floors; i += 1) {
      const positionMatrix = new THREE.Matrix4().makeTranslation(
        0,
        currentHeight + i * block.floorHeight,
        0
      );
      tempMatrix.multiplyMatrices(positionMatrix, rotationMatrix);
      mesh.setMatrixAt(i, tempMatrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    massingGroup.add(mesh);
    exportMeshes.push({ mesh, label: block.label, color: block.color });

    currentHeight += block.floors * block.floorHeight;
  });

  buildContext(state.siteWidth, state.siteDepth);
  updatePanels(metrics, effectiveFloors);
  return { metrics, exportMeshes, effectiveFloors };
}

function updatePanels(metrics, effectiveFloors) {
  standardNote.textContent = `Setback ${state.setback}m | Height ${state.totalHeight}m | FAR ${state.farCap}`;
  reportPanel.innerHTML = `
    <strong>Metrics</strong><br />
    Site area: ${formatNumber(metrics.siteArea)} sqm<br />
    Buildable area: ${formatNumber(metrics.buildableArea)} sqm<br />
    GFA used: ${formatNumber(metrics.gfaUsed)} sqm (target ${formatNumber(state.gfaTarget)})<br />
    FAR used: ${metrics.farUsed.toFixed(2)} (cap ${state.farCap})<br />
    Height used: ${formatNumber(metrics.totalHeightUsed)} m (limit ${formatNumber(state.totalHeight)} m)<br />
    Floors used: ${effectiveFloors.podium + effectiveFloors.retail + effectiveFloors.office + effectiveFloors.residence}
  `;

  quickStats.innerHTML = `
    <div>GFA ${formatNumber(metrics.gfaUsed)} sqm</div>
    <div>Height ${formatNumber(metrics.totalHeightUsed)} m</div>
    <div>FAR ${metrics.farUsed.toFixed(2)}</div>
  `;
}

function updateStandard() {
  const standard = resolveStandard(state.location);
  state.setback = standard.setback;
  state.totalHeight = standard.totalHeight;
  setInputs(state);
  standardPill.textContent = `Standard: ${state.location}`;
  standardNote.textContent = `Setback ${standard.setback}m | Height ${standard.totalHeight}m | FAR ${state.farCap}`;
}

function setInputs(values) {
  Object.entries(values).forEach(([key, value]) => {
    const element = inputElements[key];
    if (!element) {
      return;
    }
    if (element.type === 'checkbox') {
      element.checked = Boolean(value);
    } else {
      element.value = value;
    }
  });
  syncSliderPairs();
}

const sliderPairs = {};
function bindSliderPairs() {
  document.querySelectorAll('input[data-key]').forEach((input) => {
    const key = input.dataset.key;
    if (!sliderPairs[key]) {
      sliderPairs[key] = { range: null, number: null };
    }
    if (input.type === 'range') {
      sliderPairs[key].range = input;
    } else if (input.type === 'number') {
      sliderPairs[key].number = input;
    }
  });

  Object.entries(sliderPairs).forEach(([key, pair]) => {
    if (!pair.range || !pair.number) {
      return;
    }
    const sync = (value) => {
      pair.range.value = value;
      pair.number.value = value;
      state[key] = Number(value);
    };
    pair.range.addEventListener('input', (event) => {
      sync(event.target.value);
      buildMassing();
    });
    pair.number.addEventListener('input', (event) => {
      sync(event.target.value);
      buildMassing();
    });
  });
}

function syncSliderPairs() {
  Object.entries(sliderPairs).forEach(([key, pair]) => {
    if (!pair.range || !pair.number) {
      return;
    }
    const value = state[key];
    pair.range.value = value;
    pair.number.value = value;
  });
}

function bindInputs() {
  Object.entries(inputElements).forEach(([key, element]) => {
    if (element.dataset.key) {
      return;
    }
    element.addEventListener('input', () => {
      if (element.type === 'checkbox') {
        state[key] = element.checked;
      } else {
        state[key] = element.value;
      }
      if (key === 'location') {
        updateStandard();
      }
      buildMassing();
    });
  });
}

function exportExcel(outputs) {
  const workbook = XLSX.utils.book_new();
  const summarySheet = XLSX.utils.json_to_sheet([
    {
      location: state.location,
      sitePreset: SITE_PRESETS.find((item) => item.id === state.sitePreset)?.label || '',
      siteWidth: state.siteWidth,
      siteDepth: state.siteDepth,
      setback: state.setback,
      farCap: state.farCap,
      gfaTarget: state.gfaTarget,
      gfaUsed: outputs.metrics.gfaUsed,
      heightLimit: state.totalHeight,
      heightUsed: outputs.metrics.totalHeightUsed
    }
  ]);
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  const programRows = outputs.metrics.blocks.map((block) => ({
    program: block.label,
    area: block.area,
    floors: block.floors,
    rotation: block.rotation,
    floorHeight: block.floorHeight,
    color: block.color
  }));
  const programSheet = XLSX.utils.json_to_sheet(programRows);
  XLSX.utils.book_append_sheet(workbook, programSheet, 'Programs');

  const siteSheet = XLSX.utils.json_to_sheet([
    {
      siteArea: outputs.metrics.siteArea,
      buildableArea: outputs.metrics.buildableArea,
      farUsed: outputs.metrics.farUsed
    }
  ]);
  XLSX.utils.book_append_sheet(workbook, siteSheet, 'Site');

  if (state.includeFloorBreakdown) {
    const floorRows = [];
    let elevation = 0;
    outputs.metrics.blocks.forEach((block) => {
      for (let i = 0; i < block.floors; i += 1) {
        floorRows.push({
          program: block.label,
          floorIndex: i + 1,
          elevation: Number((elevation + i * block.floorHeight).toFixed(2)),
          floorHeight: block.floorHeight
        });
      }
      elevation += block.floors * block.floorHeight;
    });
    const floorsSheet = XLSX.utils.json_to_sheet(floorRows);
    XLSX.utils.book_append_sheet(workbook, floorsSheet, 'Floors');
  }

  const filename = `${state.reportName || 'massing-report'}.xlsx`;
  XLSX.writeFile(workbook, filename);
}

function exportObj(exportMeshes) {
  const exporter = new OBJExporter();
  const exportGroup = new THREE.Group();

  exportMeshes.forEach(({ mesh }) => {
    if (!mesh.isInstancedMesh) {
      exportGroup.add(mesh.clone());
      return;
    }
    const tempMatrix = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, tempMatrix);
      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(tempMatrix);
      const slab = new THREE.Mesh(geometry, mesh.material);
      exportGroup.add(slab);
    }
  });

  exportGroup.rotation.x = -Math.PI / 2;
  exportGroup.updateMatrixWorld(true);

  const data = exporter.parse(exportGroup);
  const blob = new Blob([data], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'massing.obj';
  link.click();
  URL.revokeObjectURL(url);
}

async function export3dm(exportMeshes) {
  const rhino = await rhino3dm();
  const file = new rhino.File3dm();
  const layerIndexByName = {};
  const zUpMatrix = new THREE.Matrix4().makeRotationX(-Math.PI / 2);

  const getLayerIndex = (name, color) => {
    if (layerIndexByName[name] !== undefined) {
      return layerIndexByName[name];
    }
    const layer = new rhino.Layer();
    layer.name = name;
    layer.color = new rhino.Color(color.r * 255, color.g * 255, color.b * 255);
    const index = file.layers().add(layer);
    layerIndexByName[name] = index;
    return index;
  };

  const addMeshObject = (mesh, label, color, matrix) => {
    const geometry = mesh.geometry.clone();
    if (matrix) {
      geometry.applyMatrix4(matrix);
    } else {
      geometry.applyMatrix4(mesh.matrixWorld);
    }
    geometry.applyMatrix4(zUpMatrix);
    const rhinoMesh = new rhino.Mesh();
    const positions = geometry.attributes.position.array;
    for (let i = 0; i < positions.length; i += 3) {
      rhinoMesh.vertices().add(positions[i], positions[i + 1], positions[i + 2]);
    }
    const index = geometry.index ? geometry.index.array : null;
    if (index) {
      for (let i = 0; i < index.length; i += 3) {
        rhinoMesh.faces().addFace(index[i], index[i + 1], index[i + 2]);
      }
    } else {
      for (let i = 0; i < positions.length / 3; i += 3) {
        rhinoMesh.faces().addFace(i, i + 1, i + 2);
      }
    }
    rhinoMesh.normals().computeNormals();

    const attributes = new rhino.ObjectAttributes();
    attributes.layerIndex = getLayerIndex(label, color);
    attributes.objectColor = new rhino.Color(color.r * 255, color.g * 255, color.b * 255);
    attributes.colorSource = rhino.ObjectColorSource.ColorFromObject;

    file.objects().add(rhinoMesh, attributes);
  };

  const tempMatrix = new THREE.Matrix4();
  exportMeshes.forEach(({ mesh, label, color }) => {
    const rgb = new THREE.Color(color);
    if (!mesh.isInstancedMesh) {
      addMeshObject(mesh, label, rgb);
      return;
    }
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, tempMatrix);
      addMeshObject(mesh, label, rgb, tempMatrix);
    }
  });

  const bytes = file.toByteArray();
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'massing.3dm';
  link.click();
  URL.revokeObjectURL(url);
}

function quickGenerate() {
  const sitePolygon = createRectanglePolygon(state.siteWidth, state.siteDepth);
  const buildable = offsetPolygon(sitePolygon, -state.setback) || sitePolygon;
  const buildableArea = polygonArea(buildable);

  state.podiumArea = Math.round(buildableArea * 0.7);
  state.retailArea = Math.round(buildableArea * 0.55);
  state.officeArea = Math.round(buildableArea * 0.5);
  state.residenceArea = Math.round(buildableArea * 0.45);

  const height = state.totalHeight;
  const podiumHeight = height * 0.2;
  const retailHeight = height * 0.12;
  const officeHeight = height * 0.38;
  const residenceHeight = height * 0.3;

  state.podiumFloors = Math.max(1, Math.floor(podiumHeight / FLOOR_HEIGHTS.podium));
  state.retailFloors = Math.max(1, Math.floor(retailHeight / FLOOR_HEIGHTS.retail));
  state.officeFloors = Math.max(1, Math.floor(officeHeight / FLOOR_HEIGHTS.office));
  state.residenceFloors = Math.max(
    1,
    Math.floor(residenceHeight / FLOOR_HEIGHTS.residence)
  );

  setInputs(state);
  buildMassing();
}

function resize() {
  const { clientWidth, clientHeight } = viewport3d;
  if (!clientWidth || !clientHeight) {
    return;
  }
  camera.aspect = clientWidth / clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(clientWidth, clientHeight);
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

function bindTabs() {
  const tabs = document.querySelectorAll('.tab');
  const contents = document.querySelectorAll('.tab-content');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((item) => item.classList.remove('is-active'));
      contents.forEach((content) => content.classList.remove('is-active'));
      tab.classList.add('is-active');
      document.querySelector(`.tab-content[data-tab="${tab.dataset.tab}"]`)?.classList.add('is-active');
    });
  });
}

function populateSelects() {
  COUNTRIES.forEach((country) => {
    const option = document.createElement('option');
    option.value = country;
    option.textContent = country;
    inputElements.location.appendChild(option);
  });

  SITE_PRESETS.forEach((preset) => {
    const option = document.createElement('option');
    option.value = preset.id;
    option.textContent = preset.label;
    inputElements.sitePreset.appendChild(option);
  });
}

populateSelects();
bindSliderPairs();
bindInputs();
bindTabs();
setInputs(defaults);
updateStandard();
buildMassing();
resize();
animate();

document.getElementById('resetDefaults').addEventListener('click', () => {
  Object.assign(state, defaults);
  setInputs(state);
  updateStandard();
  buildMassing();
});

document.getElementById('quickGenerate').addEventListener('click', quickGenerate);

document.getElementById('exportExcel').addEventListener('click', () => {
  const outputs = buildMassing();
  exportExcel({ metrics: outputs.metrics });
});

document.getElementById('exportObj').addEventListener('click', () => {
  const outputs = buildMassing();
  exportObj(outputs.exportMeshes);
});

document.getElementById('export3dm').addEventListener('click', async () => {
  const outputs = buildMassing();
  await export3dm(outputs.exportMeshes);
});

window.addEventListener('resize', resize);
