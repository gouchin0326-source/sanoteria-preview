// HEX AURA — 3D Math & Goldberg Polyhedron (FREQ=4 default: 150 Hexagons + 12 Pentagon Star Cores = 162)
// Pure deterministic math, zero external dependencies, runs identically in Browser and Node.js.
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HexMath = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const Quat = {
    identity() { return [0, 0, 0, 1]; },
    mul(a, b) {
      return [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
      ];
    },
    norm(q) {
      const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
      return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
    },
    fromAxisAngle(ax, ay, az, rad) {
      const h = rad * 0.5;
      const s = Math.sin(h);
      return [ax * s, ay * s, az * s, Math.cos(h)];
    },
    toMat3(q) {
      const x = q[0], y = q[1], z = q[2], w = q[3];
      const xx = x * x, yy = y * y, zz = z * z;
      const xy = x * y, xz = x * z, yz = y * z;
      const wx = w * x, wy = w * y, wz = w * z;
      return [
        1 - 2 * (yy + zz), 2 * (xy - wz),     2 * (xz + wy),
        2 * (xy + wz),     1 - 2 * (xx + zz), 2 * (yz - wx),
        2 * (xz - wy),     2 * (yz + wx),     1 - 2 * (xx + yy)
      ];
    },
    applyMat3(m, v) {
      return [
        m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
        m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
        m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
      ];
    },
    applyMat3T(m, v) {
      return [
        m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
        m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
        m[2] * v[0] + m[5] * v[1] + m[8] * v[2]
      ];
    }
  };

  function buildGoldbergSphere(freq) {
    const f = freq || 4;
    const phi = (1 + Math.sqrt(5)) / 2;
    const rawV = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
    ].map(function (v) {
      const l = Math.hypot(v[0], v[1], v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    });

    const faces = [
      [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
      [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
      [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
      [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]
    ];

    const vMap = new Map();
    const verts = [];
    function addVert(x, y, z) {
      const l = Math.hypot(x, y, z);
      const nx = x / l, ny = y / l, nz = z / l;
      const key = Math.round(nx * 1e4) + ',' + Math.round(ny * 1e4) + ',' + Math.round(nz * 1e4);
      if (vMap.has(key)) return vMap.get(key);
      const id = verts.length;
      verts.push([nx, ny, nz]);
      vMap.set(key, id);
      return id;
    }

    const tris = [];
    for (let fi = 0; fi < faces.length; fi++) {
      const A = rawV[faces[fi][0]], B = rawV[faces[fi][1]], C = rawV[faces[fi][2]];
      const grid = [];
      for (let i = 0; i <= f; i++) {
        grid[i] = [];
        for (let j = 0; j <= f - i; j++) {
          const k = f - i - j;
          grid[i][j] = addVert(
            (A[0] * k + B[0] * i + C[0] * j) / f,
            (A[1] * k + B[1] * i + C[1] * j) / f,
            (A[2] * k + B[2] * i + C[2] * j) / f
          );
        }
      }
      for (let i = 0; i < f; i++) {
        for (let j = 0; j < f - i; j++) {
          tris.push([grid[i][j], grid[i + 1][j], grid[i][j + 1]]);
          if (j < f - i - 1) {
            tris.push([grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]);
          }
        }
      }
    }

    const vTris = verts.map(function () { return []; });
    const adjSets = verts.map(function () { return new Set(); });
    const triCent = tris.map(function (t, ti) {
      const a = t[0], b = t[1], c = t[2];
      vTris[a].push(ti); vTris[b].push(ti); vTris[c].push(ti);
      adjSets[a].add(b); adjSets[a].add(c);
      adjSets[b].add(a); adjSets[b].add(c);
      adjSets[c].add(a); adjSets[c].add(b);
      const cx = verts[a][0] + verts[b][0] + verts[c][0];
      const cy = verts[a][1] + verts[b][1] + verts[c][1];
      const cz = verts[a][2] + verts[b][2] + verts[c][2];
      const l = Math.hypot(cx, cy, cz);
      return [cx / l, cy / l, cz / l];
    });

    function insetPt(n, p, factor) {
      const x = n[0] + (p[0] - n[0]) * factor;
      const y = n[1] + (p[1] - n[1]) * factor;
      const z = n[2] + (p[2] - n[2]) * factor;
      const l = Math.hypot(x, y, z);
      return [x / l, y / l, z / l];
    }

    const cells = verts.map(function (n, vi) {
      const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let ux = ref[1] * n[2] - ref[2] * n[1];
      let uy = ref[2] * n[0] - ref[0] * n[2];
      let uz = ref[0] * n[1] - ref[1] * n[0];
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      const wx = n[1] * uz - n[2] * uy;
      const wy = n[2] * ux - n[0] * uz;
      const wz = n[0] * uy - n[1] * ux;

      const sorted = vTris[vi].map(function (ti) {
        const p = triCent[ti];
        const dx = p[0] - n[0], dy = p[1] - n[1], dz = p[2] - n[2];
        const ang = Math.atan2(dx * wx + dy * wy + dz * wz, dx * ux + dy * uy + dz * uz);
        return { p: p, ang: ang };
      }).sort(function (a, b) { return a.ang - b.ang; }).map(function (o) { return o.p; });

      return {
        id: vi,
        n: n,
        u: [ux, uy, uz],
        w: [wx, wy, wz],
        outerPts: sorted.map(function (p) { return insetPt(n, p, 0.91); }),
        innerPts: sorted.map(function (p) { return insetPt(n, p, 0.48); }),
        adj: Array.from(adjSets[vi]),
        isPent: sorted.length === 5,
        antipodeId: -1
      };
    });

    for (let i = 0; i < cells.length; i++) {
      const ni = cells[i].n;
      let best = -1, minDot = 2;
      for (let j = 0; j < cells.length; j++) {
        const nj = cells[j].n;
        const dot = ni[0] * nj[0] + ni[1] * nj[1] + ni[2] * nj[2];
        if (dot < minDot) { minDot = dot; best = j; }
      }
      cells[i].antipodeId = best;
    }

    return cells;
  }

  return { Quat: Quat, buildGoldbergSphere: buildGoldbergSphere };
}));
