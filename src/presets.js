function ellipsePoints(rx, ry, steps = 32) {
  const points = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    points.push([Math.cos(t) * rx, Math.sin(t) * ry]);
  }
  return points;
}

function filletedRectPoints(width, height, radius, steps = 6) {
  const w = width * 0.5;
  const h = height * 0.5;
  const r = Math.min(radius, w, h);
  const points = [];
  const corners = [
    { cx: w - r, cy: -h + r, start: -Math.PI / 2, end: 0 },
    { cx: w - r, cy: h - r, start: 0, end: Math.PI / 2 },
    { cx: -w + r, cy: h - r, start: Math.PI / 2, end: Math.PI },
    { cx: -w + r, cy: -h + r, start: Math.PI, end: Math.PI * 1.5 }
  ];
  corners.forEach((corner) => {
    for (let i = 0; i <= steps; i += 1) {
      const t = corner.start + (i / steps) * (corner.end - corner.start);
      points.push([corner.cx + Math.cos(t) * r, corner.cy + Math.sin(t) * r]);
    }
  });
  return points;
}

function amebaPoints(radius, wobble = 0.22, steps = 18) {
  const points = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const r =
      radius * (1 + wobble * Math.sin(t * 2) + wobble * 0.6 * Math.cos(t * 3));
    points.push([Math.cos(t) * r, Math.sin(t) * r]);
  }
  return points;
}

function filletedTrianglePoints(size, radius, steps = 6) {
  const height = size * Math.sqrt(3) * 0.5;
  const points = [
    [0, height * 0.6],
    [-size * 0.5, -height * 0.4],
    [size * 0.5, -height * 0.4]
  ];
  const smoothPoints = [];
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[(i + points.length - 1) % points.length];
    const curr = points[i];
    const next = points[(i + 1) % points.length];
    const v1 = [prev[0] - curr[0], prev[1] - curr[1]];
    const v2 = [next[0] - curr[0], next[1] - curr[1]];
    const len1 = Math.hypot(v1[0], v1[1]) || 1;
    const len2 = Math.hypot(v2[0], v2[1]) || 1;
    const n1 = [v1[0] / len1, v1[1] / len1];
    const n2 = [v2[0] / len2, v2[1] / len2];
    const angle = Math.acos(
      Math.min(1, Math.max(-1, n1[0] * n2[0] + n1[1] * n2[1]))
    );
    const tangent = radius / Math.tan(angle / 2);
    const p1 = [curr[0] + n1[0] * tangent, curr[1] + n1[1] * tangent];
    const p2 = [curr[0] + n2[0] * tangent, curr[1] + n2[1] * tangent];
    const bisector = [n1[0] + n2[0], n1[1] + n2[1]];
    const bisectorLen = Math.hypot(bisector[0], bisector[1]) || 1;
    const centerDist = radius / Math.sin(angle / 2);
    const center = [
      curr[0] + (bisector[0] / bisectorLen) * centerDist,
      curr[1] + (bisector[1] / bisectorLen) * centerDist
    ];
    const startAngle = Math.atan2(p1[1] - center[1], p1[0] - center[0]);
    const endAngle = Math.atan2(p2[1] - center[1], p2[0] - center[0]);
    let delta = endAngle - startAngle;
    if (delta <= -Math.PI) {
      delta += Math.PI * 2;
    } else if (delta > Math.PI) {
      delta -= Math.PI * 2;
    }
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const angleStep = startAngle + delta * t;
      smoothPoints.push([
        center[0] + Math.cos(angleStep) * radius,
        center[1] + Math.sin(angleStep) * radius
      ]);
    }
  }
  return smoothPoints;
}

export const SITE_PRESETS = [
  {
    id: 'ellipse',
    label: 'Ellipse',
    polygon: ellipsePoints(20, 14)
  },
  {
    id: 'filleted-rectangle',
    label: 'Filleted Rectangle',
    polygon: filletedRectPoints(34, 22, 5)
  },
  {
    id: 'filleted-triangle',
    label: 'Filleted Triangle',
    polygon: filletedTrianglePoints(34, 4)
  },
  {
    id: 'ameba-curvilinear',
    label: 'Ameba Curvilinear',
    polygon: amebaPoints(18)
  }
];
