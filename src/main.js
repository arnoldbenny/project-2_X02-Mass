import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
  towerScale: document.getElementById('towerScale'),
  towerTwist: document.getElementById('towerTwist'),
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
  includeFloorBreakdown: document.getElementById('includeFloorBreakdown'),
  exportScale: document.getElementById('exportScale')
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
  totalHeight: 229,
  towerScale: 1.27,
  towerTwist: 339,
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
  includeFloorBreakdown: true,
  exportScale: 1000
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
    color: 0x8a8f98,
    roughness: 0.9,
    metalness: 0
  });

  const spacingX = siteWidth * 0.75;
  const spacingZ = siteDepth * 0.75;
  const count = 222;
  for (let i = 0; i < count; i += 1) {
    const width = 6 + random() * 10;
    const depth = 6 + random() * 10;
    const height = 8 + random() * 42;
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const mesh = new THREE.Mesh(geometry, contextMaterial);
    const angle = random() * Math.PI * 2;
    const radius =
      Math.max(siteWidth, siteDepth) * (0.6 + random() * 1.1) +
      random() * 10;
    const x = Math.cos(angle) * radius + (random() - 0.5) * spacingX * 0.2;
    const z = Math.sin(angle) * radius + (random() - 0.5) * spacingZ * 0.2;
    const offsetX = Math.sign(x) * (siteWidth * 0.3 + random() * 8);
    const offsetZ = Math.sign(z) * (siteDepth * 0.3 + random() * 8);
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
    color: 0x1f5f38,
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
  const totalFloors =
    effectiveFloors.podium +
    effectiveFloors.retail +
    effectiveFloors.office +
    effectiveFloors.residence;
  const totalHeight = metrics.totalHeightUsed || 1;
  const exportMeshes = [];
  let floorIndex = 0;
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
    material.name = block.label;

    const mesh = new THREE.InstancedMesh(geometry, material, block.floors);
    mesh.userData.label = block.label;
    const rotationRad = THREE.MathUtils.degToRad(block.rotation);
    const twistRad = THREE.MathUtils.degToRad(state.towerTwist);
    const tempMatrix = new THREE.Matrix4();
    const rotationMatrix = new THREE.Matrix4().makeRotationY(rotationRad);
    const scaleMatrix = new THREE.Matrix4().makeScale(state.towerScale, 1, state.towerScale);

    for (let i = 0; i < block.floors; i += 1) {
      const elevation = currentHeight + i * block.floorHeight;
      const t = totalFloors > 1 ? floorIndex / (totalFloors - 1) : 0;
      const twistMatrix = new THREE.Matrix4().makeRotationY(twistRad * t);
      const positionMatrix = new THREE.Matrix4().makeTranslation(0, elevation, 0);
      tempMatrix.identity();
      tempMatrix.multiply(positionMatrix);
      tempMatrix.multiply(twistMatrix);
      tempMatrix.multiply(rotationMatrix);
      tempMatrix.multiply(scaleMatrix);
      mesh.setMatrixAt(i, tempMatrix);
      floorIndex += 1;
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
  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['Field', 'Value'],
    ['Location', state.location],
    ['Building Shape', SITE_PRESETS.find((item) => item.id === state.sitePreset)?.label || ''],
    ['Site Width (m)', state.siteWidth],
    ['Site Depth (m)', state.siteDepth],
    ['Setback (m)', state.setback],
    ['FAR Cap', state.farCap],
    ['Target GFA (sqm)', state.gfaTarget],
    ['Total Height Limit (m)', state.totalHeight],
    ['Tower Scale', state.towerScale],
    ['Tower Twist (deg)', state.towerTwist],
    ['Podium Area (sqm)', state.podiumArea],
    ['Podium Floors', state.podiumFloors],
    ['Podium Rotation (deg)', state.podiumRotation],
    ['Podium Color', state.podiumColor],
    ['Office Area (sqm)', state.officeArea],
    ['Office Floors', state.officeFloors],
    ['Office Rotation (deg)', state.officeRotation],
    ['Office Color', state.officeColor],
    ['Retail Area (sqm)', state.retailArea],
    ['Retail Floors', state.retailFloors],
    ['Retail Rotation (deg)', state.retailRotation],
    ['Retail Color', state.retailColor],
    ['Residence Area (sqm)', state.residenceArea],
    ['Residence Floors', state.residenceFloors],
    ['Residence Rotation (deg)', state.residenceRotation],
    ['Residence Color', state.residenceColor],
    ['Include Floor Breakdown', state.includeFloorBreakdown ? 'Yes' : 'No']
  ]);
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Inputs');
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 32 }];

  const outputsSheet = XLSX.utils.aoa_to_sheet([
    ['Metric', 'Value'],
    ['Site Area (sqm)', outputs.metrics.siteArea],
    ['Buildable Area (sqm)', outputs.metrics.buildableArea],
    ['GFA Used (sqm)', outputs.metrics.gfaUsed],
    ['FAR Used', outputs.metrics.farUsed],
    ['Height Used (m)', outputs.metrics.totalHeightUsed]
  ]);
  XLSX.utils.book_append_sheet(workbook, outputsSheet, 'Outputs');
  outputsSheet['!cols'] = [{ wch: 28 }, { wch: 24 }];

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
  programSheet['!cols'] = [
    { wch: 16 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 }
  ];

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
    floorsSheet['!cols'] = [{ wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 12 }];
  }

  const filename = `${state.reportName || 'massing-report'}.xlsx`;
  workbook.Workbook = workbook.Workbook || {};
  workbook.Workbook.Sheets = [
    { name: 'Inputs', color: 'FF6F43' },
    { name: 'Outputs', color: '5DADE2' },
    { name: 'Programs', color: '58D68D' },
    { name: 'Floors', color: 'F5B041' }
  ];
  XLSX.writeFile(workbook, filename);
}

function exportObj() {
  scene.updateMatrixWorld(true);
  const zUpMatrix = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const scaleMatrix = new THREE.Matrix4().makeScale(
    state.exportScale,
    state.exportScale,
    state.exportScale
  );
  const mtlEntries = [];
  let objLines = ['mtllib massing.mtl'];
  let vertexOffset = 0;
  const mtlNames = new Set();

  const writeMesh = (mesh, name, color, matrixOverride) => {
    const geometry = mesh.geometry.clone();
    const worldMatrix = new THREE.Matrix4();
    if (matrixOverride) {
      worldMatrix.copy(matrixOverride);
    } else {
      worldMatrix.copy(mesh.matrixWorld);
    }
    geometry.applyMatrix4(worldMatrix);
    geometry.applyMatrix4(zUpMatrix);
    geometry.applyMatrix4(scaleMatrix);
    geometry.computeVertexNormals();

    const position = geometry.attributes.position.array;
    const normal = geometry.attributes.normal?.array || [];
    objLines.push(`o ${name}`);
    objLines.push(`usemtl ${name}`);

    for (let i = 0; i < position.length; i += 3) {
      objLines.push(`v ${position[i]} ${position[i + 1]} ${position[i + 2]}`);
    }
    const hasNormals = normal.length > 0;
    for (let i = 0; i < normal.length; i += 3) {
      objLines.push(`vn ${normal[i]} ${normal[i + 1]} ${normal[i + 2]}`);
    }

    const index = geometry.index ? geometry.index.array : null;
    const vertexCount = position.length / 3;
    if (index) {
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i] + 1 + vertexOffset;
        const b = index[i + 1] + 1 + vertexOffset;
        const c = index[i + 2] + 1 + vertexOffset;
        objLines.push(
          hasNormals ? `f ${a}//${a} ${b}//${b} ${c}//${c}` : `f ${a} ${b} ${c}`
        );
      }
    } else {
      for (let i = 0; i < vertexCount; i += 3) {
        const a = i + 1 + vertexOffset;
        const b = i + 2 + vertexOffset;
        const c = i + 3 + vertexOffset;
        objLines.push(
          hasNormals ? `f ${a}//${a} ${b}//${b} ${c}//${c}` : `f ${a} ${b} ${c}`
        );
      }
    }

    vertexOffset += vertexCount;
    if (!mtlNames.has(name)) {
      mtlNames.add(name);
      const rgb = new THREE.Color(color);
      mtlEntries.push(
        `newmtl ${name}\nKd ${rgb.r.toFixed(4)} ${rgb.g.toFixed(4)} ${rgb.b.toFixed(
          4
        )}\nKa 0 0 0\nKs 0 0 0\nNs 10\n`
      );
    }
  };

  const tempMatrix = new THREE.Matrix4();
  const exportFromInstanced = (mesh, name, color) => {
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, tempMatrix);
      const worldMatrix = new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, tempMatrix);
      writeMesh(mesh, name, color, worldMatrix);
    }
  };

  // Program masses
  massingGroup.children.forEach((mesh) => {
    const name = mesh.userData?.label || mesh.material?.name || 'Massing';
    const color = mesh.material?.color || new THREE.Color(0xffffff);
    const label = name;
    if (mesh.isInstancedMesh) {
      exportFromInstanced(mesh, label, color);
    } else {
      writeMesh(mesh, label, color);
    }
  });

  // Site
  siteGroup.children.forEach((mesh) => {
    if (mesh.isMesh) {
      writeMesh(mesh, 'Site', mesh.material?.color || new THREE.Color(0x1f5f38));
    }
  });

  // Context
  contextGroup.children.forEach((mesh, index) => {
    if (mesh.isMesh) {
      writeMesh(
        mesh,
        `Context_${index + 1}`,
        mesh.material?.color || new THREE.Color(0x8a8f98)
      );
    }
  });

  const objData = objLines.join('\n');
  const mtlData = mtlEntries.join('\n');

  const objBlob = new Blob([objData], { type: 'text/plain' });
  const objUrl = URL.createObjectURL(objBlob);
  const objLink = document.createElement('a');
  objLink.href = objUrl;
  objLink.download = 'massing.obj';
  objLink.click();
  URL.revokeObjectURL(objUrl);

  const mtlBlob = new Blob([mtlData], { type: 'text/plain' });
  const mtlUrl = URL.createObjectURL(mtlBlob);
  const mtlLink = document.createElement('a');
  mtlLink.href = mtlUrl;
  mtlLink.download = 'massing.mtl';
  mtlLink.click();
  URL.revokeObjectURL(mtlUrl);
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
  buildMassing();
  exportObj();
});

window.addEventListener('resize', resize);
