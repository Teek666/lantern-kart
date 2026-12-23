// Chengdu at night around the circuit: neon towers with lit windows and
// glowing shopfronts, lantern strings across the road, street lamps, a
// grandstand on the start straight, a TV tower and fountain plaza in the
// infield, a giant panda climbing a tower by the start, far mountains,
// stars and a moon. Everything is modelled and painted in code.
window.LK = window.LK || {};

(function () {
  const std = (color, rough, extra) => new THREE.MeshStandardMaterial(
    Object.assign({ color, roughness: rough == null ? 0.85 : rough }, extra || {}));

  function clearOfTrack(pos, minDist) {
    return LK.Track.nearest(pos, -1).dist > minDist;
  }

  function buildBuildings(scene) {
    const rnd = LK.rng(90210);
    const facades = [
      LK.facadeTexture(11, '#232a4a'), LK.facadeTexture(23, '#2c2440'),
      LK.facadeTexture(37, '#1d3049'), LK.facadeTexture(41, '#33263a'),
      LK.facadeTexture(53, '#243447'),
    ];
    const shops = [
      ['火锅', '#c9332b'], ['茶馆', '#0d6e5a'], ['串串香', '#b85c14'],
      ['担担面', '#8a2a6e'], ['咖啡', '#2456a8'], ['书店', '#3a6e2a'],
      ['夜市', '#c22e6e'], ['糕点', '#a87a1c'],
    ].map((s, i) => LK.shopTexture(300 + i * 7, s[0], s[1]));
    const neon = [0xff5e8a, 0x3fd2ff, 0xffb347, 0x7dff9a, 0xc792ff, 0xff7847];
    const roofMat = std(0x141830, 1);

    let placed = 0;
    for (let s = 14; s < LK.Track.length; s += 21) {
      const side = (Math.floor(s / 21) % 2 === 0) ? 1 : -1;
      for (const sd of [side, -side]) {
        if (rnd() < 0.24) continue;
        const lat = sd * (19 + rnd() * 15);
        const pos = LK.Track.pointAt(s + rnd() * 8, lat, 0);
        const w = 13 + rnd() * 10, d = 13 + rnd() * 9, h = 17 + rnd() * 40;
        if (!clearOfTrack(pos, 13.5 + Math.max(w, d) * 0.66)) continue;
        const tex = facades[Math.floor(rnd() * facades.length)].clone();
        tex.needsUpdate = true;
        tex.repeat.set(Math.max(1, Math.round(w / 9)), Math.max(1, Math.round(h / 18)));
        const wall = new THREE.MeshStandardMaterial({
          map: tex, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5,
        });
        const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
          [wall, wall, roofMat, roofMat, wall, wall]);
        tower.position.set(pos.x, h / 2, pos.z);
        const face = LK.Track.pointAt(s, 0, 0);
        tower.rotation.y = Math.atan2(face.x - pos.x, face.z - pos.z);
        tower.castShadow = true;
        tower.receiveShadow = true;
        scene.add(tower);
        // Neon roofline.
        const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.32, d + 0.35),
          new THREE.MeshStandardMaterial({
            color: 0x111111, emissive: neon[Math.floor(rnd() * neon.length)], emissiveIntensity: 1.5,
          }));
        rim.position.set(pos.x, h + 0.1, pos.z);
        rim.rotation.y = tower.rotation.y;
        scene.add(rim);
        // Glowing shopfront at street level facing the track.
        if (Math.abs(lat) < 27) {
          const shopTex = shops[Math.floor(rnd() * shops.length)];
          const shop = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.92, 17), 4.6),
            new THREE.MeshStandardMaterial({
              map: shopTex, emissive: 0xffffff, emissiveMap: shopTex, emissiveIntensity: 0.85, roughness: 0.7,
            }));
          const sp = LK.Track.pointAt(s, sd * (Math.abs(lat) - d / 2 - 0.25), 2.3);
          shop.position.copy(sp);
          shop.lookAt(LK.Track.pointAt(s, 0, 2.3));
          scene.add(shop);
        }
        placed++;
      }
    }
    return placed;
  }

  function lanternMesh(r, ch) {
    const tex = LK.lanternTexture(ch);
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16),
      new THREE.MeshStandardMaterial({
        map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.75, roughness: 0.6,
      }));
    m.scale.y = 0.84;
    return m;
  }

  function buildLanternStrings(scene) {
    const poleMat = std(0x2c3049, 0.6, { metalness: 0.5 });
    const chars = ['福', '春', '喜', '乐'];
    let n = 0;
    for (let s = 34; s < LK.Track.length; s += 57, n++) {
      const f = LK.Track.frameAt(s);
      [-9.7, 9.7].forEach(lat => {
        const p = LK.Track.pointAt(s, lat, 0);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7.8, 8), poleMat);
        pole.position.set(p.x, 3.9, p.z);
        pole.castShadow = true;
        scene.add(pole);
      });
      const wirePts = [];
      for (let i = 0; i <= 16; i++) {
        const lat = -9.7 + (19.4 * i) / 16;
        const y = 7.75 - 1.15 * (1 - Math.pow(lat / 9.7, 2));
        wirePts.push(LK.Track.pointAt(s, lat, y));
      }
      const wire = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(wirePts),
        new THREE.LineBasicMaterial({ color: 0x0c0e1c }));
      scene.add(wire);
      for (let i = 0; i < 9; i++) {
        const lat = -8 + i * 2;
        const y = 7.75 - 1.15 * (1 - Math.pow(lat / 9.7, 2)) - 0.62;
        const lamp = lanternMesh(0.44, chars[(n + i) % chars.length]);
        lamp.position.copy(LK.Track.pointAt(s, lat, y));
        lamp.rotation.y = Math.atan2(f.tan.x, f.tan.z);
        scene.add(lamp);
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.4, 6),
          std(0xd8a83c, 0.8));
        tassel.position.copy(LK.Track.pointAt(s, lat, y - 0.55));
        scene.add(tassel);
      }
    }
  }

  function buildStreetLamps(scene) {
    const poleMat = std(0x333a55, 0.55, { metalness: 0.6 });
    const glowTex = LK.glowTexture();
    let i = 0;
    for (let s = 8; s < LK.Track.length; s += 34, i++) {
      const lat = (i % 2 === 0 ? 1 : -1) * 9.9;
      const p = LK.Track.pointAt(s, lat, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 6.4, 8), poleMat);
      pole.position.set(p.x, 3.2, p.z);
      pole.castShadow = true;
      scene.add(pole);
      const headPos = LK.Track.pointAt(s, lat * 0.86, 6.35);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.6, 6), poleMat);
      arm.position.copy(p.clone().lerp(headPos, 0.5)).setY(6.3);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = Math.atan2(headPos.x - p.x, headPos.z - p.z) + Math.PI / 2;
      scene.add(arm);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffc978, emissiveIntensity: 2.4 }));
      bulb.position.copy(headPos);
      scene.add(bulb);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, opacity: 0.5, depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      spr.scale.set(2.6, 2.6, 1);
      spr.position.copy(headPos);
      scene.add(spr);
    }
  }

  function buildGrandstand(scene) {
    const g = new THREE.Group();
    const crowdTex = LK.makeCanvas(512, 128, (ctx, w, h) => {
      const rnd = LK.rng(777);
      ctx.fillStyle = '#232a4e'; ctx.fillRect(0, 0, w, h);
      const cols = ['#ffd75e', '#ff8a7a', '#9ad1ff', '#b8ffb0', '#f2f2f2', '#ffb3d9'];
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
        ctx.beginPath();
        ctx.arc(rnd() * w, rnd() * h, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    for (let row = 0; row < 6; row++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(64, 1.5, 3.1),
        new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.95 }));
      tier.position.set(0, 1.6 + row * 1.55, row * 2.9);
      tier.castShadow = true;
      tier.receiveShadow = true;
      g.add(tier);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(68, 0.35, 20),
      std(0x8a2432, 0.6, { metalness: 0.3 }));
    roof.position.set(0, 13.4, 7.5);
    roof.rotation.x = 0.16;
    roof.castShadow = true;
    g.add(roof);
    [-31, -16, 0, 16, 31].forEach(x => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 13.4, 8),
        std(0x39415e, 0.5, { metalness: 0.6 }));
      post.position.set(x, 6.7, 15.5);
      g.add(post);
    });
    const bannerTex = LK.makeCanvas(1024, 80, (ctx, w, h) => {
      ctx.fillStyle = '#12235e'; ctx.fillRect(0, 0, w, h);
      ctx.font = '900 46px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffd75e';
      ctx.fillText('奶家人看台 · NAIWA GRANDSTAND', w / 2, 56);
    });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(56, 4.3),
      new THREE.MeshStandardMaterial({
        map: bannerTex, emissive: 0xffffff, emissiveMap: bannerTex, emissiveIntensity: 0.5,
      }));
    banner.position.set(0, 11.2, -0.6);
    banner.rotation.y = Math.PI;
    g.add(banner);
    // South of the start straight, facing the grid.
    const pos = LK.Track.pointAt(-4, 30, 0);
    g.position.copy(pos);
    const face = LK.Track.pointAt(-4, 0, 0);
    g.rotation.y = Math.atan2(face.x - pos.x, face.z - pos.z) + Math.PI;
    scene.add(g);
  }

  function buildTvTower(scene) {
    const g = new THREE.Group();
    const steel = std(0x4a5578, 0.45, { metalness: 0.7 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 3.4, 62, 10, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x4a5578, roughness: 0.5, metalness: 0.6, wireframe: true,
      }));
    shaft.position.y = 31;
    g.add(shaft);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.5, 62, 12), steel);
    core.position.y = 31;
    core.castShadow = true;
    g.add(core);
    [14, 30, 46].forEach(y => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4 - y * 0.036, 0.14, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x3fd2ff, emissiveIntensity: 1.4 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      g.add(ring);
    });
    const pod = new THREE.Mesh(new THREE.SphereGeometry(5.2, 24, 16),
      new THREE.MeshStandardMaterial({
        color: 0x2a3a66, roughness: 0.35, metalness: 0.4,
        emissive: 0xffb347, emissiveIntensity: 0.28,
      }));
    pod.scale.y = 0.62;
    pod.position.y = 66;
    pod.castShadow = true;
    g.add(pod);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.3, 20, 8), steel);
    mast.position.y = 79;
    g.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff3333, emissiveIntensity: 3 }));
    beacon.position.y = 89.4;
    g.add(beacon);
    g.position.set(-6, 0, -8);
    scene.add(g);
    return beacon;
  }

  function buildFountain(scene) {
    const g = new THREE.Group();
    const stone = std(0x565d78, 0.9);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(11, 12, 1.1, 36), stone);
    basin.position.y = 0.55;
    basin.castShadow = true;
    basin.receiveShadow = true;
    g.add(basin);
    const water = new THREE.Mesh(new THREE.CircleGeometry(10.4, 36),
      new THREE.MeshStandardMaterial({
        color: 0x1d5f8a, roughness: 0.15, metalness: 0.3,
        emissive: 0x2a9ad8, emissiveIntensity: 0.55,
      }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 1.12;
    g.add(water);
    const jetMat = new THREE.MeshBasicMaterial({
      color: 0xbfe6ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 5.4, 8), jetMat);
      jet.position.set(Math.cos(a) * 5.6, 3.4, Math.sin(a) * 5.6);
      jet.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      g.add(jet);
    }
    const centre = new THREE.Mesh(new THREE.ConeGeometry(0.7, 8.5, 10), jetMat);
    centre.position.y = 5.2;
    g.add(centre);
    const lamp = lanternMesh(1.7, '福');
    lamp.position.y = 11.6;
    g.add(lamp);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 10.4, 8), std(0x333a55, 0.6));
    pole.position.y = 5.6;
    g.add(pole);
    g.position.set(16, 0, 36);
    scene.add(g);
    return lamp;
  }

  // A giant panda climbing the corner of a tower beside the start straight,
  // Chengdu's most famous photo spot, modelled from ellipsoids.
  function buildPandaTower(scene) {
    const g = new THREE.Group();
    const tex = LK.facadeTexture(97, '#26304f');
    tex.repeat.set(2, 2);
    const wall = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45,
    });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(30, 38, 24),
      [wall, wall, std(0x141830, 1), std(0x141830, 1), wall, wall]);
    tower.position.y = 19;
    tower.castShadow = true;
    g.add(tower);
    const signTex = LK.makeCanvas(512, 96, (ctx, w, h) => {
      ctx.fillStyle = '#0d1430'; ctx.fillRect(0, 0, w, h);
      ctx.font = '900 52px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9a8';
      ctx.fillText('熊猫塔 · PANDA TOWER', w / 2, 64);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.5),
      new THREE.MeshStandardMaterial({
        map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.9,
      }));
    sign.position.set(0, 35.5, 12.15);
    g.add(sign);

    const white = std(0xf6f3ec, 0.75), black = std(0x1c1c22, 0.75);
    const panda = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(4.6, 24, 18), white);
    body.scale.set(1, 1.25, 0.72);
    body.castShadow = true;
    panda.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(3.1, 24, 18), white);
    head.position.set(0.6, 6.4, 0.6);
    head.castShadow = true;
    panda.add(head);
    [-1, 1].forEach(side => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10), black);
      ear.position.set(0.6 + side * 2.3, 8.9, 0.4);
      panda.add(ear);
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.78, 14, 10), black);
      patch.scale.set(0.85, 1.3, 0.45);
      patch.position.set(0.6 + side * 1.25, 6.7, 3.15);
      patch.rotation.z = side * -0.5;
      panda.add(patch);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), std(0xffffff, 0.4));
      eye.position.set(0.6 + side * 1.25, 6.85, 3.6);
      panda.add(eye);
      const arm = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), black);
      arm.scale.set(0.75, 1.9, 0.75);
      arm.position.set(side * 4.7, 3.4, 0.8);
      arm.rotation.z = side * 0.55;
      arm.castShadow = true;
      panda.add(arm);
      const leg = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12), black);
      leg.scale.set(0.85, 1.7, 0.85);
      leg.position.set(side * 3.6, -5.4, 0.7);
      leg.rotation.z = side * -0.35;
      panda.add(leg);
    });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), black);
    nose.scale.set(1.2, 0.75, 0.6);
    nose.position.set(0.6, 5.7, 3.55);
    panda.add(nose);
    panda.position.set(-9, 17, 13.6);
    panda.rotation.z = 0.1;
    g.add(panda);

    const pos = LK.Track.pointAt(30, -27, 0);
    g.position.copy(pos);
    const face = LK.Track.pointAt(30, 0, 0);
    g.rotation.y = Math.atan2(face.x - pos.x, face.z - pos.z);
    scene.add(g);
  }

  function buildSky(scene) {
    const rnd = LK.rng(4242);
    const starPos = [];
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2, e = 0.18 + rnd() * 1.25, r = 420;
      starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xcfe0ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85,
    })));
    const moon = new THREE.Mesh(new THREE.CircleGeometry(17, 32),
      new THREE.MeshBasicMaterial({ color: 0xf6efce, fog: false }));
    moon.position.set(-260, 215, -330);
    moon.lookAt(0, 0, 0);
    scene.add(moon);
    const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: LK.glowTexture(), transparent: true, opacity: 0.55, fog: false, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    moonGlow.scale.set(130, 130, 1);
    moonGlow.position.copy(moon.position);
    scene.add(moonGlow);
    // Far mountain ring.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rnd() * 0.14;
      const r = 275 + rnd() * 55, h = 42 + rnd() * 55;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(52 + rnd() * 42, h, 6),
        std(0x232c4e, 1, { flatShading: true }));
      peak.position.set(Math.cos(a) * r, h / 2 - 3, Math.sin(a) * r);
      peak.rotation.y = rnd() * Math.PI;
      scene.add(peak);
    }
  }

  function buildCones(scene) {
    const cones = [];
    const orange = std(0xe86a1e, 0.7), white = std(0xf4f4f4, 0.7);
    const spots = [128, 205, 262, 318, 392, 455, 512, 575, 640, 90];
    spots.forEach((s, i) => {
      const lat = (i % 2 === 0 ? 1 : -1) * 5.6;
      for (let k = 0; k < 2; k++) {
        const p = LK.Track.pointAt(s + k * 3.2, lat, 0);
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.55), orange);
        base.position.y = 0.035;
        g.add(base);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.78, 14), orange);
        cone.position.y = 0.45;
        cone.castShadow = true;
        g.add(cone);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.235, 0.2, 14), white);
        band.position.y = 0.48;
        g.add(band);
        g.position.copy(p);
        scene.add(g);
        cones.push({ pos: p, group: g, hit: 0 });
      }
    });
    return cones;
  }

  function buildPickups(scene) {
    const pickups = [];
    const glowTex = LK.glowTexture();
    const lats = [-3.4, 0, 3.4, 0, -3.4, 3.4];
    let i = 0;
    for (let s = 52; s < LK.Track.length; s += 47, i++) {
      const lat = lats[i % lats.length];
      const lamp = lanternMesh(0.58, '福');
      const p = LK.Track.pointAt(s, lat, 1.25);
      lamp.position.copy(p);
      scene.add(lamp);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, opacity: 0.8, depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      spr.scale.set(3.1, 3.1, 1);
      spr.position.copy(p);
      scene.add(spr);
      pickups.push({ mesh: lamp, glow: spr, s, lat, pos: p, taken: false, respawn: 0, phase: i * 1.7 });
    }
    return pickups;
  }

  LK.Scenery = {
    build(scene) {
      buildBuildings(scene);
      buildLanternStrings(scene);
      buildStreetLamps(scene);
      buildGrandstand(scene);
      const beacon = buildTvTower(scene);
      const fountainLamp = buildFountain(scene);
      buildPandaTower(scene);
      buildSky(scene);
      return {
        cones: buildCones(scene),
        pickups: buildPickups(scene),
        beacon, fountainLamp,
      };
    },
    lanternMesh,
  };
})();
