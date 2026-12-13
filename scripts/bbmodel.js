import * as THREE from 'three';

/* ---------------------------------------------------------------------
   Загрузчик моделей Blockbench (.bbmodel, формат «Generic Model»).
   Поддерживает: кубы (cube), сетки (mesh), встроенные текстуры, UV, поворот элементов.
   Не поддерживает: анимации, иерархию групп (позиции берутся из элементов).
   Размеры в единицах Blockbench (16 = 1 блок) — масштабируй снаружи.
--------------------------------------------------------------------- */

// Углы граней куба в порядке: верх-лево, низ-лево, низ-право, верх-право (если смотреть на грань снаружи)
function cubeFaceCorners(f, t) {
  return {
    north: [[t[0], t[1], f[2]], [t[0], f[1], f[2]], [f[0], f[1], f[2]], [f[0], t[1], f[2]]],
    south: [[f[0], t[1], t[2]], [f[0], f[1], t[2]], [t[0], f[1], t[2]], [t[0], t[1], t[2]]],
    east:  [[t[0], t[1], t[2]], [t[0], f[1], t[2]], [t[0], f[1], f[2]], [t[0], t[1], f[2]]],
    west:  [[f[0], t[1], f[2]], [f[0], f[1], f[2]], [f[0], f[1], t[2]], [f[0], t[1], t[2]]],
    up:    [[f[0], t[1], f[2]], [f[0], t[1], t[2]], [t[0], t[1], t[2]], [t[0], t[1], f[2]]],
    down:  [[f[0], f[1], t[2]], [f[0], f[1], f[2]], [t[0], f[1], f[2]], [t[0], f[1], t[2]]],
  };
}
const CUBE_NORMALS = {
  north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0],
};

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

export async function loadBBModel(url, opts = {}) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Не найден файл модели: ' + url + ' (' + res.status + ')');
  const data = await res.json();
  return buildBBModel(data, opts);
}

export function buildBBModel(data, opts = {}) {
  const pixelArt = opts.pixelArt !== false;
  const glow = opts.glow ?? 0;
  const resW = data.resolution?.width || 16, resH = data.resolution?.height || 16;

  // Материалы по текстурам
  const mats = (data.textures || []).map((t) => {
    const tex = new THREE.TextureLoader().load(t.source || t.path);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (pixelArt) {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
    }
    const m = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.65, metalness: 0.25,
      emissive: glow > 0 ? 0xffffff : 0x000000, emissiveMap: glow > 0 ? tex : null, emissiveIntensity: glow,
    });
    m.userData.noFx = true;   // модель не трогаем bump-ом и т.п.
    return { mat: m, w: t.uv_width || resW, h: t.uv_height || resH };
  });
  const fallback = new THREE.MeshStandardMaterial({ color: 0x555555 });

  const root = new THREE.Group();
  root.name = data.name || 'bbmodel';

  for (const el of data.elements || []) {
    if (el.export === false || el.visibility === false) continue;
    const origin = el.origin || [0, 0, 0];
    const parts = new Map();   // индекс текстуры -> {pos, uv, nor}
    const bucket = (ti) => {
      if (!parts.has(ti)) parts.set(ti, { pos: [], uv: [], nor: [] });
      return parts.get(ti);
    };
    const tex = (ti) => mats[ti] || { w: resW, h: resH };

    // добавить грань из N вершин (3 или 4): pts — координаты относительно origin, uvs — в пикселях текстуры
    const addPoly = (ti, pts, uvs, normal) => {
      const bk = bucket(ti), tx = tex(ti);
      const idx = pts.length === 3 ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3]];
      for (const tri of idx) {
        let nx, ny, nz;
        if (normal) { [nx, ny, nz] = normal; } else {
          _a.set(...pts[tri[0]]); _b.set(...pts[tri[1]]); _c.set(...pts[tri[2]]);
          const n = _b.clone().sub(_a).cross(_c.clone().sub(_a)).normalize();
          nx = n.x; ny = n.y; nz = n.z;
        }
        for (const i of tri) {
          bk.pos.push(...pts[i]);
          bk.uv.push(uvs[i][0] / tx.w, 1 - uvs[i][1] / tx.h);
          bk.nor.push(nx, ny, nz);
        }
      }
    };

    if (el.type === 'cube') {
      const f = el.from, t = el.to;
      const inf = el.inflate || 0;
      const F = [f[0] - inf, f[1] - inf, f[2] - inf], T = [t[0] + inf, t[1] + inf, t[2] + inf];
      const corners = cubeFaceCorners(F, T);
      for (const [name, face] of Object.entries(el.faces || {})) {
        if (face.texture === null || face.texture === undefined || face.texture === false || !face.uv) continue;
        const [x1, y1, x2, y2] = face.uv;
        let uvs = [[x1, y1], [x1, y2], [x2, y2], [x2, y1]];   // верх-лево, низ-лево, низ-право, верх-право
        const k = ((face.rotation || 0) / 90) | 0;
        if (k) uvs = uvs.map((_, i) => uvs[(i + k) % 4]);
        const pts = corners[name].map((p) => [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]]);
        addPoly(face.texture, pts, uvs, CUBE_NORMALS[name]);
      }
    } else if (el.type === 'mesh') {
      for (const face of Object.values(el.faces || {})) {
        if (face.texture === null || face.texture === undefined || face.texture === false) continue;
        const keys = face.vertices;
        if (!keys || keys.length < 3 || keys.length > 4) continue;
        const pts = keys.map((k) => el.vertices[k]);
        const uvs = keys.map((k) => (face.uv && face.uv[k]) || [0, 0]);
        addPoly(face.texture, pts, uvs, null);
      }
    } else continue;

    for (const [ti, bk] of parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(bk.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(bk.uv, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(bk.nor, 3));
      const mesh = new THREE.Mesh(g, mats[ti] ? mats[ti].mat : fallback);
      mesh.position.set(origin[0], origin[1], origin[2]);
      const r = el.rotation || [0, 0, 0];
      mesh.rotation.order = 'ZYX';
      mesh.rotation.set(r[0] * Math.PI / 180, r[1] * Math.PI / 180, r[2] * Math.PI / 180);
      mesh.name = el.name || '';
      root.add(mesh);
    }
  }
  return root;
}
