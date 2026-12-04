import * as THREE from "three";
import type { SceneObject, SceneSpec } from "@/lib/lesson";
import { compile } from "@/lib/expr";

export type BuiltScene = {
  group: THREE.Group;
  cameraPos: [number, number, number];
  target: [number, number, number];
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
};

const ELEMENT_COLORS: Record<string, string> = {
  H: "#e8f0ff",
  C: "#6b7280",
  N: "#3b82f6",
  O: "#ef4444",
  S: "#eab308",
  P: "#f97316",
  F: "#22c55e",
  Cl: "#22c55e",
  Na: "#a855f7",
  K: "#a855f7",
  Ca: "#f59e0b",
  Fe: "#b45309",
  Mg: "#10b981",
  Zn: "#94a3b8",
};

const ELEMENT_RADII: Record<string, number> = {
  H: 0.3,
  C: 0.52,
  N: 0.5,
  O: 0.48,
  S: 0.62,
  P: 0.6,
  F: 0.42,
  Cl: 0.55,
  default: 0.5,
};

function material(color: string, opts: { opacity?: number; wireframe?: boolean; emissive?: number } = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.52,
    metalness: 0.08,
    transparent: (opts.opacity ?? 1) < 1,
    opacity: opts.opacity ?? 1,
    wireframe: opts.wireframe ?? false,
  });
  if (opts.emissive) {
    mat.emissive = new THREE.Color(color);
    mat.emissiveIntensity = opts.emissive;
  }
  return mat;
}

function makeLabel(text: string, position: THREE.Vector3, color = "#f4efe3", scale = 1): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const font = "600 44px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const measure = canvas.getContext("2d");
  let width = 320;
  if (measure) {
    measure.font = font;
    width = Math.max(180, Math.ceil(measure.measureText(text).width) + 48);
  }
  canvas.width = width;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(7, 16, 14, 0.72)";
    const r = 22;
    ctx.beginPath();
    ctx.moveTo(r, 8);
    ctx.lineTo(canvas.width - r, 8);
    ctx.quadraticCurveTo(canvas.width - 8, 8, canvas.width - 8, r);
    ctx.lineTo(canvas.width - 8, 88 - r);
    ctx.quadraticCurveTo(canvas.width - 8, 88, canvas.width - r, 88);
    ctx.lineTo(r, 88);
    ctx.quadraticCurveTo(8, 88, 8, 88 - r);
    ctx.lineTo(8, r);
    ctx.quadraticCurveTo(8, 8, r, 8);
    ctx.closePath();
    ctx.fill();
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, canvas.width / 2, 50);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }),
  );
  const aspect = canvas.width / canvas.height;
  const height = 0.7 * scale;
  sprite.scale.set(Math.min(5, height * aspect), height, 1);
  sprite.position.copy(position);
  sprite.renderOrder = 20;
  return sprite;
}

function addBond(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  color: string,
  radius = 0.055,
) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 1e-5) return;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10), material(color, { opacity: 0.9 }));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(mesh);
}

function addArrow(
  parent: THREE.Object3D,
  from: [number, number, number],
  to: [number, number, number],
  color: string,
  label?: string,
  scale = 1,
) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const dir = end.clone().sub(start);
  const len = dir.length();
  if (len < 1e-5) return;
  const unit = dir.clone().normalize();
  const shaftLen = Math.max(0.02, len * 0.82);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035 * scale, 0.035 * scale, shaftLen, 10),
    material(color, { emissive: 0.25 }),
  );
  shaft.position.copy(start).add(unit.clone().multiplyScalar(shaftLen / 2));
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), unit);
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.12 * scale, Math.max(0.18, len * 0.18), 14),
    material(color, { emissive: 0.3 }),
  );
  head.position.copy(start).add(unit.clone().multiplyScalar(len - Math.max(0.09, len * 0.09)));
  head.quaternion.copy(shaft.quaternion);
  parent.add(shaft, head);
  if (label) {
    parent.add(makeLabel(label, end.clone().add(new THREE.Vector3(0, 0.35 * scale, 0)), color, 0.7));
  }
}

function orbitRing(radius: number, color: string): THREE.Line {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.LineLoop(
    geo,
    new THREE.LineBasicMaterial({ color: new THREE.Color(color), transparent: true, opacity: 0.28 }),
  );
}

function addAxes(group: THREE.Group, size = 3) {
  const axes = new THREE.AxesHelper(size);
  const mats = Array.isArray(axes.material) ? axes.material : [axes.material];
  for (const m of mats) {
    m.transparent = true;
    m.opacity = 0.5;
  }
  group.add(axes);
}

function addGrid(group: THREE.Group, size = 16, divisions = 16, color = "#7f8f88") {
  const grid = new THREE.GridHelper(size, divisions, new THREE.Color(color), new THREE.Color(color));
  const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
  for (const m of mats) {
    m.transparent = true;
    m.opacity = 0.18;
  }
  group.add(grid);
}

function buildSolar(): { group: THREE.Group; update: (dt: number) => void } {
  const group = new THREE.Group();
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.15, 40, 28), material("#f5c26b", { emissive: 1.4 }));
  group.add(sun);
  group.add(makeLabel("Sun", new THREE.Vector3(0, 1.9, 0), "#f5c26b", 1.6));
  group.add(new THREE.PointLight(new THREE.Color("#ffd59a"), 70, 70, 1.8));

  const planets = [
    { name: "Mercury", dist: 2.0, color: "#b7a99a", speed: 0.95, size: 0.13, label: false },
    { name: "Venus", dist: 2.8, color: "#e9c48b", speed: 0.72, size: 0.19, label: false },
    { name: "Earth", dist: 3.8, color: "#5b9bd5", speed: 0.56, size: 0.21, label: true },
    { name: "Mars", dist: 4.8, color: "#c96a4b", speed: 0.45, size: 0.17, label: false },
    { name: "Jupiter", dist: 6.6, color: "#d9b38c", speed: 0.3, size: 0.5, label: true },
    { name: "Saturn", dist: 8.4, color: "#e6d3a3", speed: 0.23, size: 0.44, label: false },
    { name: "Uranus", dist: 10.2, color: "#9ad9d5", speed: 0.18, size: 0.31, label: false },
    { name: "Neptune", dist: 11.9, color: "#6d8fd6", speed: 0.14, size: 0.3, label: false },
  ];

  const pivots: THREE.Group[] = [];
  planets.forEach((p, i) => {
    group.add(orbitRing(p.dist, i % 2 === 0 ? "#8ab4ff" : "#8ce3c3"));
    const pivot = new THREE.Group();
    pivot.rotation.y = (i * 1.7) % (Math.PI * 2);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.size, 28, 20), material(p.color));
    mesh.position.set(p.dist, 0, 0);
    pivot.add(mesh);
    if (p.label) pivot.add(makeLabel(p.name, new THREE.Vector3(p.dist, p.size + 0.5, 0), p.color, 1.35));
    if (p.name === "Saturn") {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(p.size * 1.7, p.size * 0.16, 8, 64),
        material("#e6d3a3", { opacity: 0.65 }),
      );
      ring.rotation.x = Math.PI / 2.4;
      mesh.add(ring);
    }
    group.add(pivot);
    pivots.push(pivot);
  });

  return {
    group,
    update: (dt) => {
      pivots.forEach((pivot, i) => {
        pivot.rotation.y += planets[i].speed * dt * 0.55;
      });
      sun.rotation.y += dt * 0.08;
    },
  };
}

function buildAtom(): { group: THREE.Group; update: (dt: number, elapsed: number) => void } {
  const group = new THREE.Group();
  const nucleus = new THREE.Group();
  const protonMat = material("#ff8a7a", { emissive: 0.25 });
  const neutronMat = material("#e8e2d6", { emissive: 0.1 });
  const positions: [number, number, number][] = [
    [0.28, 0.1, 0.12],
    [-0.26, 0.18, -0.08],
    [0.05, -0.3, 0.2],
    [-0.12, 0.05, 0.32],
    [0.16, 0.3, -0.22],
    [-0.3, -0.15, -0.2],
    [0.32, -0.1, -0.28],
    [-0.05, -0.28, -0.3],
  ];
  positions.forEach((pos, i) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), i % 2 === 0 ? protonMat : neutronMat);
    mesh.position.set(...pos);
    nucleus.add(mesh);
  });
  group.add(nucleus);
  group.add(makeLabel("nucleus", new THREE.Vector3(0, 0.95, 0), "#ff8a7a", 0.72));

  const shellColors = ["#8ab4ff", "#8ce3c3", "#c4a7ff"];
  const pivots: THREE.Group[] = [];
  for (let s = 0; s < 3; s++) {
    const radius = 1.45 + s * 0.9;
    const tilt = new THREE.Group();
    tilt.rotation.x = 0.5 + s * 0.55;
    tilt.rotation.z = s * 0.7;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.008, 6, 120),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(shellColors[s]), transparent: true, opacity: 0.28 }),
    );
    ring.rotation.x = Math.PI / 2;
    tilt.add(ring);
    const pivot = new THREE.Group();
    const electrons = 2 + s;
    for (let e = 0; e < electrons; e++) {
      const angle = (e / electrons) * Math.PI * 2;
      const electron = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 16, 12),
        material(shellColors[s], { emissive: 0.9 }),
      );
      electron.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      pivot.add(electron);
    }
    tilt.add(pivot);
    group.add(tilt);
    pivots.push(pivot);
  }
  group.add(makeLabel("electron cloud", new THREE.Vector3(0, 3.7, 0), "#8ab4ff", 0.68));

  return {
    group,
    update: (dt, elapsed) => {
      pivots.forEach((pivot, i) => {
        pivot.rotation.y += dt * (0.6 + i * 0.25);
      });
      const pulse = 1 + Math.sin(elapsed * 1.6) * 0.035;
      nucleus.scale.setScalar(pulse);
    },
  };
}

function buildDna(): { group: THREE.Group; update: (dt: number) => void } {
  const group = new THREE.Group();
  const height = 5.2;
  const radius = 1.15;
  const turns = 2.6;
  const n = 54;
  const strandA: THREE.Vector3[] = [];
  const strandB: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const angle = t * Math.PI * 2 * turns;
    const y = t * height - height / 2;
    const pa = new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const pb = new THREE.Vector3(Math.cos(angle + Math.PI) * radius, y, Math.sin(angle + Math.PI) * radius);
    strandA.push(pa);
    strandB.push(pb);
    if (i % 2 === 0) {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 14, 10),
        material(i % 4 === 0 ? "#8ab4ff" : "#ff8a7a"),
      );
      bead.position.copy(pa);
      group.add(bead);
      const bead2 = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 14, 10),
        material(i % 4 === 0 ? "#ff8a7a" : "#8ab4ff"),
      );
      bead2.position.copy(pb);
      group.add(bead2);
    }
    if (i % 4 === 0) addBond(group, pa, pb, "#f5c26b", 0.035);
  }
  group.add(makeLabel("base pair", new THREE.Vector3(0, height / 2 + 0.5, 0), "#f5c26b", 0.7));
  group.add(makeLabel("backbone", new THREE.Vector3(radius + 0.6, 0.9, 0), "#8ab4ff", 0.62));

  return {
    group,
    update: (dt) => {
      group.rotation.y += dt * 0.22;
    },
  };
}

function buildSurface(spec: SceneSpec): { group: THREE.Group; update: () => void } {
  const group = new THREE.Group();
  const range = spec.range;
  const res = Math.max(10, Math.min(100, Math.round(spec.resolution)));
  let fn: (scope: Record<string, number>) => number;
  try {
    fn = compile(spec.fn || "sin(x) * cos(y)");
  } catch {
    fn = (s) => Math.sin(s.x) * Math.cos(s.y);
  }
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const low = new THREE.Color("#2b62b8");
  const mid = new THREE.Color("#8ce3c3");
  const high = new THREE.Color("#f5c26b");
  let maxY = -Infinity;
  let minY = Infinity;
  for (let iy = 0; iy <= res; iy++) {
    for (let ix = 0; ix <= res; ix++) {
      const x = (ix / res) * range * 2 - range;
      const y = (iy / res) * range * 2 - range;
      let z = 0;
      try {
        z = fn({ x, y });
      } catch {
        z = 0;
      }
      if (!Number.isFinite(z)) z = 0;
      z = Math.max(-range * 2, Math.min(range * 2, z));
      maxY = Math.max(maxY, z);
      minY = Math.min(minY, z);
      positions.push(x, z, y);
    }
  }
  const span = Math.max(0.001, maxY - minY);
  for (let i = 0; i < positions.length; i += 3) {
    const t = (positions[i + 1] - minY) / span;
    const c = t < 0.5 ? low.clone().lerp(mid, t * 2) : mid.clone().lerp(high, (t - 0.5) * 2);
    colors.push(c.r, c.g, c.b);
  }
  for (let iy = 0; iy < res; iy++) {
    for (let ix = 0; ix < res; ix++) {
      const a = iy * (res + 1) + ix;
      const b = a + 1;
      const c = a + res + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  group.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.55,
        metalness: 0.08,
        transparent: true,
        opacity: 0.96,
      }),
    ),
  );
  group.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#dff7ee"),
        wireframe: true,
        transparent: true,
        opacity: 0.09,
      }),
    ),
  );
  group.add(
    makeLabel(
      `z = ${spec.fn || "sin(x) cos(y)"}`.slice(0, 42),
      new THREE.Vector3(0, maxY + 0.8, -range),
      "#8ce3c3",
      0.62,
    ),
  );
  return { group, update: () => undefined };
}

function buildVectors(spec: SceneSpec): { group: THREE.Group; update: () => void } {
  const group = new THREE.Group();
  const vectors = spec.vectors.length
    ? spec.vectors
    : [
        { from: [0, 0, 0] as [number, number, number], to: [3, 1, 0] as [number, number, number], color: "#ff8a7a", label: "F1" },
        { from: [0, 0, 0] as [number, number, number], to: [1, 3, 1] as [number, number, number], color: "#8ab4ff", label: "F2" },
      ];
  for (const v of vectors) addArrow(group, v.from, v.to, v.color, v.label, 1.15);
  return { group, update: () => undefined };
}

function buildMolecule(spec: SceneSpec): { group: THREE.Group; update: () => void } {
  const group = new THREE.Group();
  const atoms = spec.molecule?.atoms.length
    ? spec.molecule.atoms
    : [
        { el: "O", pos: [0, 0, 0] as [number, number, number] },
        { el: "H", pos: [1.1, 0.7, 0] as [number, number, number] },
        { el: "H", pos: [-1.1, 0.7, 0] as [number, number, number] },
      ];
  const bonds = spec.molecule?.bonds.length
    ? spec.molecule.bonds
    : ([[0, 1], [0, 2]] as [number, number][]);
  const points = atoms.map((atom) => new THREE.Vector3(...atom.pos));
  atoms.forEach((atom, i) => {
    const color = ELEMENT_COLORS[atom.el] || "#8ce3c3";
    const radius = ELEMENT_RADII[atom.el] || ELEMENT_RADII.default;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 28, 20), material(color, { emissive: 0.08 }));
    mesh.position.copy(points[i]);
    group.add(mesh);
    if (atom.el !== "C" && atom.el !== "H") {
      group.add(makeLabel(atom.el, points[i].clone().add(new THREE.Vector3(0, radius + 0.28, 0)), color, 0.55));
    }
  });
  for (const [a, b] of bonds) {
    if (points[a] && points[b]) addBond(group, points[a], points[b], "#cbd5d1", 0.06);
  }
  return { group, update: () => undefined };
}

function buildCustomObject(obj: SceneObject): { object: THREE.Object3D; orbit?: THREE.Group } | null {
  const color = obj.color;
  const mat = material(color, { opacity: obj.opacity, wireframe: obj.wireframe, emissive: obj.emissive });
  let mesh: THREE.Object3D | null = null;
  switch (obj.type) {
    case "sphere":
      mesh = new THREE.Mesh(new THREE.SphereGeometry(obj.radius, 32, 24), mat);
      break;
    case "box":
      mesh = new THREE.Mesh(new THREE.BoxGeometry(obj.size[0], obj.size[1], obj.size[2]), mat);
      break;
    case "cylinder":
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(obj.radius, obj.radius, obj.height, 28), mat);
      break;
    case "cone":
      mesh = new THREE.Mesh(new THREE.ConeGeometry(obj.radius, obj.height, 28), mat);
      break;
    case "torus":
      mesh = new THREE.Mesh(new THREE.TorusGeometry(obj.radius, obj.tube, 18, 72), mat);
      break;
    case "plane": {
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(obj.size[0], obj.size[1]), mat);
      break;
    }
    case "ring":
      mesh = new THREE.Mesh(new THREE.TorusGeometry(obj.radius, obj.tube || 0.04, 10, 80), mat);
      mesh.rotation.x = Math.PI / 2;
      break;
    case "line": {
      if (obj.points.length < 2) return null;
      const geo = new THREE.BufferGeometry().setFromPoints(obj.points.map((p) => new THREE.Vector3(...p)));
      mesh = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(color) }));
      break;
    }
    case "arrow": {
      const group = new THREE.Group();
      addArrow(group, obj.from, obj.to, color, obj.label, 1);
      mesh = group;
      break;
    }
    case "label": {
      mesh = makeLabel(obj.label || "", new THREE.Vector3(0, 0, 0), color, 0.75);
      break;
    }
    default:
      mesh = new THREE.Mesh(new THREE.SphereGeometry(obj.radius, 24, 18), mat);
  }
  if (!mesh) return null;
  mesh.position.set(...obj.position);
  mesh.rotation.set(
    obj.type === "plane" ? obj.rotation[0] - Math.PI / 2 : obj.rotation[0],
    obj.rotation[1],
    obj.rotation[2],
  );
  mesh.scale.set(...obj.scale);
  if (obj.label && obj.type !== "label" && obj.type !== "arrow") {
    const y =
      obj.type === "sphere"
        ? obj.radius
        : obj.type === "torus" || obj.type === "ring"
          ? obj.radius + obj.tube
          : obj.type === "cylinder" || obj.type === "cone"
            ? obj.height / 2
            : obj.size[1] / 2;
    mesh.add(makeLabel(obj.label, new THREE.Vector3(0, y + 0.45, 0), color, 0.6));
  }
  if (obj.orbit) {
    const pivot = new THREE.Group();
    pivot.rotation.y = obj.orbit.phase;
    mesh.position.set(obj.orbit.radius, 0, 0);
    pivot.add(mesh);
    return { object: pivot, orbit: pivot };
  }
  return { object: mesh };
}

function buildCustom(spec: SceneSpec): { group: THREE.Group; update: (dt: number) => void } {
  const group = new THREE.Group();
  const orbits: { pivot: THREE.Group; speed: number; axis: "x" | "y" | "z" }[] = [];
  for (const obj of spec.objects) {
    const built = buildCustomObject(obj);
    if (!built) continue;
    group.add(built.object);
    if (built.orbit && obj.orbit) orbits.push({ pivot: built.orbit, speed: obj.orbit.speed, axis: obj.orbit.axis });
  }
  return {
    group,
    update: (dt) => {
      for (const o of orbits) {
        o.pivot.rotation[o.axis] += o.speed * dt;
      }
    },
  };
}

const DEFAULT_CAMERA: Record<string, [[number, number, number], [number, number, number]]> = {
  solar: [[0, 15, 27], [0, 0, 0]],
  atom: [[4.8, 4.2, 7.6], [0, 0, 0]],
  dna: [[6, 4, 9.5], [0, 0, 0]],
  surface: [[7, 6.5, 9.5], [0, 0, 0]],
  vectors: [[5, 4.5, 7], [0, 1, 0]],
  molecule: [[5, 3.8, 6.5], [0, 0, 0]],
  custom: [[8, 6, 10], [0, 1, 0]],
};

export function buildScene(spec: SceneSpec): BuiltScene {
  let built: { group: THREE.Group; update: (dt: number, elapsed: number) => void };
  switch (spec.preset) {
    case "solar":
      built = buildSolar() as { group: THREE.Group; update: (dt: number, elapsed: number) => void };
      break;
    case "atom":
      built = buildAtom();
      break;
    case "dna":
      built = buildDna() as { group: THREE.Group; update: (dt: number, elapsed: number) => void };
      break;
    case "surface":
      built = buildSurface(spec) as { group: THREE.Group; update: (dt: number, elapsed: number) => void };
      break;
    case "vectors":
      built = buildVectors(spec) as { group: THREE.Group; update: (dt: number, elapsed: number) => void };
      break;
    case "molecule":
      built = buildMolecule(spec) as { group: THREE.Group; update: (dt: number, elapsed: number) => void };
      break;
    default:
      built = buildCustom(spec);
  }
  const group = built.group;
  if (spec.grid) addGrid(group, 20, 20);
  if (spec.axes) addAxes(group, 3.2);

  const defaults = DEFAULT_CAMERA[spec.preset] ?? DEFAULT_CAMERA.custom;
  const cameraPos = spec.camera?.position ?? defaults[0];
  const target = spec.camera?.target ?? defaults[1];
  let spin = spec.animate === "spin";
  const pulse = spec.animate === "pulse";

  return {
    group,
    cameraPos,
    target,
    update: (dt, elapsed) => {
      built.update(dt, elapsed);
      if (spin) group.rotation.y += dt * 0.18;
      if (pulse) {
        const s = 1 + Math.sin(elapsed * 1.4) * 0.025;
        group.scale.setScalar(s);
      }
    },
    dispose: () => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineLoop) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && "map" in m && m.map) (m.map as THREE.Texture).dispose();
            m?.dispose();
          }
        }
        if (obj instanceof THREE.Sprite) {
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });
      spin = false;
    },
  };
}
