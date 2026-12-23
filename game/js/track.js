// The Chengdu night circuit: a closed spline sampled into a centreline,
// then road, kerbs, pavements and advertising guard walls are swept along
// it as ribbons. Layout: long start straight heading east, a fast south
// bend, the east straight, an S-bend, a northern hairpin, the back
// straight, and a flowing west side back to the start. Every bend keeps a
// radius of roughly twenty metres or more and the loop never touches
// itself, so the grid can form up facing the way the race runs.
window.LK = window.LK || {};

(function () {
  const CONTROL = [
    [-70, 85], [-20, 85], [35, 85], [78, 72], [102, 38], [104, -6],
    [86, -44], [54, -34], [30, -58], [36, -96], [2, -116], [-42, -108],
    [-80, -84], [-96, -42], [-84, 2], [-98, 44], [-88, 78],
  ];
  const N = 720;
  const HALF = 7; // half the road width, metres

  const curve = new THREE.CatmullRomCurve3(
    CONTROL.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'catmullrom', 0.5);
  const pts = curve.getSpacedPoints(N).slice(0, N);
  const length = curve.getLength();
  const seg = length / N;
  const samples = pts.map((p, i) => {
    const prev = pts[(i - 1 + N) % N], next = pts[(i + 1) % N];
    const tan = new THREE.Vector3().subVectors(next, prev).setY(0).normalize();
    const right = new THREE.Vector3(-tan.z, 0, tan.x);
    return { pos: p, tan, right, s: i * seg };
  });

  function wrapS(s) { return ((s % length) + length) % length; }

  function frameAt(s) {
    const w = wrapS(s);
    const f = w / seg, i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f);
    const a = samples[i], b = samples[j];
    return {
      pos: new THREE.Vector3().lerpVectors(a.pos, b.pos, t),
      tan: new THREE.Vector3().lerpVectors(a.tan, b.tan, t).normalize(),
      right: new THREE.Vector3().lerpVectors(a.right, b.right, t).normalize(),
      index: i,
    };
  }

  function pointAt(s, lat, y) {
    const f = frameAt(s);
    return f.pos.addScaledVector(f.right, lat || 0).setY(y || 0);
  }

  // Nearest centreline sample to a world position, searching a window
  // around a hint index first (karts move a few metres per frame).
  function nearest(pos, hint) {
    let best = -1, bestD = Infinity;
    const scan = (from, to) => {
      for (let k = from; k <= to; k++) {
        const i = ((k % N) + N) % N;
        const dx = pos.x - samples[i].pos.x, dz = pos.z - samples[i].pos.z;
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = i; }
      }
    };
    if (hint == null || hint < 0) scan(0, N - 1);
    else {
      scan(hint - 40, hint + 40);
      if (bestD > 30 * 30) { bestD = Infinity; scan(0, N - 1); }
    }
    const sm = samples[best];
    const rel = new THREE.Vector3().subVectors(pos, sm.pos).setY(0);
    return {
      index: best,
      s: sm.s + rel.dot(sm.tan),
      lat: rel.dot(sm.right),
      dist: Math.sqrt(bestD),
      tan: sm.tan, right: sm.right, centre: sm.pos,
    };
  }

  // Flat ribbon between two lateral offsets, swept the whole loop.
  function flatRibbon(latA, latB, y, vScale, material) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const sm = samples[i % N];
      const a = sm.pos.clone().addScaledVector(sm.right, latA);
      const b = sm.pos.clone().addScaledVector(sm.right, latB);
      pos.push(a.x, y, a.z, b.x, y, b.z);
      uv.push(0, (i * seg) / vScale, 1, (i * seg) / vScale);
      if (i < N) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  // Vertical guard wall. flipU mirrors the texture coordinate so the
  // advertising reads correctly from the track on this side; the winding
  // is chosen so the face normal points into the track.
  function guardWall(lat, height, flipU, material) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const sm = samples[i % N];
      const p = sm.pos.clone().addScaledVector(sm.right, lat);
      pos.push(p.x, 0, p.z, p.x, height, p.z);
      const u = (flipU ? -1 : 1) * (i * seg) / 26;
      uv.push(u, 0, u, 1);
      if (i < N) {
        const k = i * 2;
        if (lat > 0) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        else idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  function buildStartGantry(scene) {
    const group = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x39415e, roughness: 0.45, metalness: 0.7 });
    const f = frameAt(3);
    [-9.4, 9.4].forEach(lat => {
      const base = pointAt(3, lat, 0);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.6, 0.7), steel);
      pillar.position.set(base.x, 3.8, base.z);
      pillar.castShadow = true;
      group.add(pillar);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 1.7),
        new THREE.MeshStandardMaterial({ color: 0x22263c, roughness: 0.9 }));
      foot.position.set(base.x, 0.25, base.z);
      group.add(foot);
    });
    const beamLen = 20.4;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(beamLen, 0.55, 0.55), steel);
    const mid = pointAt(3, 0, 7.3);
    beam.position.copy(mid);
    beam.rotation.y = Math.atan2(f.right.x, f.right.z) - Math.PI / 2;
    beam.castShadow = true;
    group.add(beam);

    const bannerTex = LK.makeCanvas(1024, 112, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#7a1420'); grad.addColorStop(0.5, '#b81f2a'); grad.addColorStop(1, '#7a1420');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd75e'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
      g.font = '900 58px "PingFang SC","Microsoft YaHei",sans-serif';
      g.textAlign = 'center'; g.fillStyle = '#fff3d0';
      g.fillText('成都夜赛 · LANTERN KART', w / 2, 76);
    });
    [-0.34, 0.34].forEach(off => {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(17.5, 1.9),
        new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.6, emissive: 0x661111, emissiveMap: bannerTex, emissiveIntensity: 0.55 }));
      const p = pointAt(3, 0, 6.15).addScaledVector(f.tan, off);
      banner.position.copy(p);
      banner.lookAt(p.clone().addScaledVector(f.tan, off > 0 ? 1 : -1));
      group.add(banner);
    });

    // Five start lamps under the beam, lit one by one in the countdown.
    const lamps = [];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x2a0d0d, roughness: 0.4, emissive: 0x000000 });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 14), mat);
      lamp.position.copy(pointAt(1.6, -3.2 + i * 1.6, 4.55));
      group.add(lamp);
      lamps.push(mat);
    }
    scene.add(group);
    return lamps;
  }

  function build(scene) {
    // City ground far below the street furniture.
    const ground = new THREE.Mesh(new THREE.CircleGeometry(340, 48),
      new THREE.MeshStandardMaterial({ color: 0x1a2038, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.06, 0);
    ground.receiveShadow = true;
    scene.add(ground);

    const asphalt = LK.asphaltTexture();
    const road = flatRibbon(-HALF, HALF, 0, 9, new THREE.MeshStandardMaterial({
      map: asphalt, roughness: 0.94, emissive: 0xffffff, emissiveMap: asphalt, emissiveIntensity: 0.22,
    }));
    scene.add(road);

    const curbMat = new THREE.MeshStandardMaterial({ map: LK.curbTexture(), roughness: 0.85 });
    scene.add(flatRibbon(HALF, HALF + 1.15, 0.025, 4.4, curbMat));
    scene.add(flatRibbon(-HALF - 1.15, -HALF, 0.025, 4.4, curbMat));

    const walkMat = new THREE.MeshStandardMaterial({ map: LK.sidewalkTexture(), roughness: 1 });
    scene.add(flatRibbon(HALF + 1.15, HALF + 6.4, 0.015, 6, walkMat));
    scene.add(flatRibbon(-HALF - 6.4, -HALF - 1.15, 0.015, 6, walkMat));

    const hoarding = LK.hoardingTexture();
    const wallMat = new THREE.MeshStandardMaterial({
      map: hoarding, roughness: 0.55, emissive: 0xffffff,
      emissiveMap: hoarding, emissiveIntensity: 0.34,
    });
    scene.add(guardWall(HALF + 1.25, 1.06, true, wallMat));   // right wall: flip U
    scene.add(guardWall(-HALF - 1.25, 1.06, false, wallMat)); // left wall: as painted

    // Chequered start/finish line across the road at s = 0.
    const f0 = frameAt(0);
    const checker = LK.checkerTexture();
    checker.repeat.set(7, 1.6);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 3.1),
      new THREE.MeshStandardMaterial({ map: checker, roughness: 0.8 }));
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = Math.atan2(f0.tan.x, f0.tan.z) + Math.PI;
    line.position.copy(pointAt(0, 0, 0.035));
    line.receiveShadow = true;
    scene.add(line);

    // Painted grid slots behind the line, two abreast, three rows.
    const slotMat = new THREE.MeshBasicMaterial({ color: 0xf2f5ff, transparent: true, opacity: 0.75 });
    for (let row = 0; row < 3; row++) {
      [-3.3, 3.3].forEach((lat, col) => {
        const s = -7 - row * 7.5 - col * 0.6;
        const fr = frameAt(s);
        const slot = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.4), slotMat);
        slot.rotation.x = -Math.PI / 2;
        slot.rotation.z = Math.atan2(fr.tan.x, fr.tan.z) + Math.PI;
        slot.position.copy(pointAt(s, lat, 0.03));
        scene.add(slot);
        const inner = new THREE.Mesh(new THREE.PlaneGeometry(2.14, 4.04),
          new THREE.MeshBasicMaterial({ color: 0x2c2f3a }));
        inner.rotation.copy(slot.rotation);
        inner.position.copy(pointAt(s, lat, 0.04));
        scene.add(inner);
      });
    }

    return { startLamps: buildStartGantry(scene) };
  }

  LK.Track = {
    samples, length, seg, halfWidth: HALF, frameAt, pointAt, nearest, wrapS, build,
    gridSlot(i) { // i: 0..5, front row first
      const row = Math.floor(i / 2), col = i % 2;
      return { s: -7 - row * 7.5 - col * 0.6, lat: col === 0 ? -3.3 : 3.3 };
    },
  };
})();
