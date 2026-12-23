// Lantern Kart — 奶蛙成都夜赛. A complete 3-lap kart race against five
// rivals on a neon Chengdu street circuit: grid start with gantry lamps,
// lantern pickups that light a boost flame, cones and walls that slow you
// down, lap/position/time HUD with a minimap, touch and keyboard driving,
// and synthesized engine, countdown and pickup sounds. Fully offline.
(function () {
  const params = new URLSearchParams(location.search);
  const SHOT = params.get('shot');
  const AUTO = params.get('auto') === '1';
  const TIME_SCALE = Math.min(24, Math.max(1, parseFloat(params.get('ts') || '1') || 1));
  const LAPS = 3;
  const Track = LK.Track;

  // ---------- renderer / scene ----------
  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1026);
  scene.fog = new THREE.Fog(0x111736, 90, 340);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);

  scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x2a2138, 1.05));
  const moon = new THREE.DirectionalLight(0xdfe8ff, 1.9);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -55; moon.shadow.camera.right = 55;
  moon.shadow.camera.top = 55; moon.shadow.camera.bottom = -55;
  moon.shadow.camera.near = 1; moon.shadow.camera.far = 220;
  moon.shadow.bias = -0.0006;
  moon.shadow.radius = 4;
  scene.add(moon);
  scene.add(moon.target);
  const warm = new THREE.PointLight(0xffb066, 60, 60, 1.8);
  scene.add(warm);

  const trackParts = Track.build(scene);
  const scenery = LK.Scenery.build(scene);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- audio (all synthesized) ----------
  const AudioBox = {
    ctx: null, engineOsc: null, engineGain: null, engineFilter: null,
    start() {
      if (this.ctx) { this.ctx.resume(); return; }
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        const sub = this.ctx.createOscillator();
        sub.type = 'square';
        this.engineFilter = this.ctx.createBiquadFilter();
        this.engineFilter.type = 'lowpass';
        this.engineFilter.frequency.value = 700;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineOsc.connect(this.engineFilter);
        sub.connect(this.engineFilter);
        this.engineFilter.connect(this.engineGain).connect(this.ctx.destination);
        this.engineOsc.start(); sub.start();
        this.sub = sub;
      } catch (e) { this.ctx = null; }
    },
    engine(speedRatio, boosting, on) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const f = 55 + speedRatio * 210 + (boosting ? 35 : 0);
      this.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
      this.sub.frequency.setTargetAtTime(f * 0.5 + 2, t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.1);
      this.engineGain.gain.setTargetAtTime(on ? 0.05 + speedRatio * 0.05 : 0, t, 0.12);
    },
    tone(freq, dur, type, vol, delay) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    beep(final) { this.tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.12); },
    chime() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.15, i * 0.07)); },
    thud() { this.tone(72, 0.22, 'sine', 0.3); this.tone(48, 0.3, 'triangle', 0.22); },
    jingle() { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.16, i * 0.13)); },
  };

  // ---------- particles ----------
  const P_MAX = 500;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(P_MAX * 3);
  const pCol = new Float32Array(P_MAX * 3);
  const particles = [];
  for (let i = 0; i < P_MAX; i++) { particles.push({ life: 0 }); pPos[i * 3 + 1] = -50; }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.32, vertexColors: true, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  points.frustumCulled = false;
  scene.add(points);
  let pCursor = 0;
  const tmpColor = new THREE.Color();
  function spawnParticle(pos, vel, color, life) {
    const p = particles[pCursor];
    pCursor = (pCursor + 1) % P_MAX;
    p.life = life; p.maxLife = life;
    p.x = pos.x; p.y = pos.y; p.z = pos.z;
    p.vx = vel.x; p.vy = vel.y; p.vz = vel.z;
    tmpColor.set(color);
    const i = particles.indexOf(p);
    pCol[i * 3] = tmpColor.r; pCol[i * 3 + 1] = tmpColor.g; pCol[i * 3 + 2] = tmpColor.b;
  }
  function updateParticles(dt) {
    particles.forEach((p, i) => {
      if (p.life <= 0) return;
      p.life -= dt;
      if (p.life <= 0) { pPos[i * 3 + 1] = -50; return; }
      p.vy -= 3.2 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05) p.y = 0.05;
      pPos[i * 3] = p.x; pPos[i * 3 + 1] = p.y; pPos[i * 3 + 2] = p.z;
    });
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
  }
  function burst(pos, color, count, speed, up) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      spawnParticle(pos, new THREE.Vector3(
        Math.cos(a) * speed * Math.random(), (up || 2) * Math.random(),
        Math.sin(a) * speed * Math.random()), color, 0.45 + Math.random() * 0.5);
    }
  }

  // ---------- racers ----------
  const RIVALS = [
    { name: '阿橘', kind: 'cat', kart: 0xf28c28, suit: 0x2456a8, skill: 29.9 },
    { name: '圆圆', kind: 'panda', kart: 0x2a9d8f, suit: 0xc9332b, skill: 29.4 },
    { name: '雪球', kind: 'rabbit', kart: 0x9b5de5, suit: 0xf2f2f2, skill: 29.0 },
    { name: '大熊', kind: 'bear', kart: 0x3a6ea5, suit: 0x8a5a3b, skill: 28.5 },
    { name: '火火', kind: 'fox', kart: 0xe9c46a, suit: 0x1d3557, skill: 28.0 },
  ];
  const racers = [];
  function makeRacer(name, mesh, isPlayer, skill) {
    scene.add(mesh);
    const r = {
      name, mesh, isPlayer, skill: skill || 0,
      pos: new THREE.Vector3(), heading: 0, vel: new THREE.Vector3(),
      speed: 0, progress: 0, rawS: 0, lat: 0, hint: -1,
      lap: 1, boost: 0, finished: false, finishTime: 0,
      steerVis: 0, wheelSpin: 0, wobble: Math.random() * 10, aiBoost: 4 + Math.random() * 8,
    };
    racers.push(r);
    return r;
  }
  const player = makeRacer('奶蛙', LK.buildKart(0xd7263d, LK.buildHero()), true);
  RIVALS.forEach(rv => makeRacer(rv.name, LK.buildKart(rv.kart, LK.buildRival(rv.kind, rv.suit)), false, rv.skill));
  // Grid order: two rivals ahead, one beside the player, two behind.
  const gridOrder = [racers[1], racers[2], racers[3], player, racers[4], racers[5]];

  function placeOnGrid() {
    gridOrder.forEach((r, i) => {
      const slot = Track.gridSlot(i);
      const f = Track.frameAt(slot.s);
      r.pos.copy(Track.pointAt(slot.s, slot.lat, 0));
      r.heading = Math.atan2(f.tan.x, f.tan.z);
      r.vel.set(0, 0, 0);
      r.speed = 0;
      r.progress = slot.s;
      r.rawS = Track.wrapS(slot.s);
      r.lat = slot.lat;
      r.hint = f.index;
      r.lap = 1;
      r.boost = 0;
      r.finished = false;
      r.finishTime = 0;
      syncMesh(r, 0);
    });
  }

  function syncMesh(r, dt) {
    r.mesh.position.copy(r.pos);
    r.mesh.rotation.y = r.heading;
    r.wheelSpin += (r.speed * dt) / 0.34;
    r.mesh.userData.wheels.forEach(w => {
      w.spin.rotation.x = r.wheelSpin;
      if (w.front) w.pivot.rotation.y = r.steerVis * 0.42;
    });
    r.mesh.userData.steerWheel.rotation.z = -r.steerVis * 0.9;
    const flame = r.mesh.userData.flame, core = r.mesh.userData.flameCore;
    const on = r.boost > 0;
    flame.visible = core.visible = on;
    if (on) {
      const flick = 0.85 + Math.random() * 0.45;
      flame.scale.set(flick, flick * (0.9 + Math.random() * 0.3), flick);
      core.scale.set(flick, flick, flick);
    }
    // Driver lean into steering, gentle bob at speed.
    const driver = r.mesh.userData.driver;
    driver.rotation.z = -r.steerVis * 0.14;
    driver.position.y = Math.abs(Math.sin(performance.now() * 0.02 + r.wobble)) * 0.02 * Math.min(1, Math.abs(r.speed) / 20);
  }

  // ---------- input ----------
  const keys = {};
  const touch = { left: false, right: false, gas: false, brake: false };
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyR' && state === 'race') resetPlayerToTrack();
    if ((e.code === 'Space' || e.code === 'Enter') && state === 'menu') startCountdown();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  function bindTouch(id, prop) {
    const el = document.getElementById(id);
    const on = e => { e.preventDefault(); touch[prop] = true; el.classList.add('on'); };
    const off = e => { e.preventDefault(); touch[prop] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }
  bindTouch('btn-left', 'left'); bindTouch('btn-right', 'right');
  bindTouch('btn-gas', 'gas'); bindTouch('btn-brake', 'brake');
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

  function readInput() {
    if (AUTO) return autopilot();
    return {
      steer: ((keys.ArrowLeft || keys.KeyA || touch.left) ? 1 : 0) +
             ((keys.ArrowRight || keys.KeyD || touch.right) ? -1 : 0),
      gas: !!(keys.ArrowUp || keys.KeyW || touch.gas),
      brake: !!(keys.ArrowDown || keys.KeyS || touch.brake),
    };
  }
  function autopilot() {
    const ahead = Track.pointAt(player.progress + 16, Math.max(-3, Math.min(3, -player.lat * 0.4)), 0);
    const want = Math.atan2(ahead.x - player.pos.x, ahead.z - player.pos.z);
    let diff = want - player.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return { steer: Math.max(-1, Math.min(1, diff * 2.2)), gas: Math.abs(diff) < 1.15, brake: Math.abs(diff) > 1.3 };
  }

  // ---------- game state ----------
  let state = 'menu'; // menu | countdown | race | finished
  let countdownT = 0, raceTime = 0, lapStart = 0, bestLap = 0, lastLapShown = 1;
  let shake = 0, msgTimer = 0, scrapeCooldown = 0;
  const el = id => document.getElementById(id);
  const hud = el('hud'), menu = el('menu'), finishEl = el('finish');

  function fmtTime(t) {
    if (!t || t < 0) return '--:--.-';
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  function showMsg(text, dur) {
    el('center-msg').textContent = text;
    msgTimer = dur || 2.2;
  }

  function startCountdown() {
    AudioBox.start();
    placeOnGrid();
    scenery.pickups.forEach(p => { p.taken = false; p.mesh.visible = true; p.glow.visible = true; });
    scenery.cones.forEach(c => { c.hit = 0; c.group.rotation.set(0, 0, 0); });
    state = 'countdown';
    countdownT = 0;
    raceTime = 0; lapStart = 0; bestLap = 0; lastLapShown = 1;
    menu.classList.add('hidden');
    finishEl.classList.add('hidden');
    hud.classList.remove('hidden');
    if (isTouchDevice || AUTO) el('touch').classList.remove('hidden');
    el('countdown').classList.remove('hidden');
    setLamps(0);
    showMsg('', 0);
  }

  function setLamps(n, green) {
    trackParts.startLamps.forEach((mat, i) => {
      if (green) { mat.emissive.set(0x22dd55); mat.color.set(0x0d3316); }
      else if (i < n) { mat.emissive.set(0xff2222); mat.color.set(0x551111); }
      else { mat.emissive.set(0x000000); mat.color.set(0x2a0d0d); }
    });
  }

  function resetPlayerToTrack() {
    const near = Track.nearest(player.pos, player.hint);
    const f = Track.frameAt(near.s);
    player.pos.copy(Track.pointAt(near.s, 0, 0));
    player.heading = Math.atan2(f.tan.x, f.tan.z);
    player.vel.copy(f.tan).multiplyScalar(7);
    player.speed = 7;
    player.lat = 0;
  }

  function ranking() {
    return [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  function finishRace() {
    state = 'finished';
    racers.forEach(r => {
      if (!r.finished) {
        const remain = Math.max(0, LAPS * Track.length - r.progress);
        r.finishTime = raceTime + remain / Math.max(14, (r.skill || 27) * 0.9);
        r.finished = true;
      }
    });
    const order = ranking();
    const place = order.indexOf(player) + 1;
    el('finish-title').textContent =
      place === 1 ? '冠军!奶蛙赢了!' : '第 ' + place + ' 名完赛';
    el('finish-time').textContent =
      '总时间 ' + fmtTime(player.finishTime) + ' · 最快单圈 ' + fmtTime(bestLap);
    el('finish-table').innerHTML = order.map((r, i) =>
      '<tr class="' + (r.isPlayer ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' +
      r.name + '</td><td>' + fmtTime(r.finishTime) + '</td></tr>').join('');
    finishEl.classList.remove('hidden');
    el('touch').classList.add('hidden');
    AudioBox.jingle();
    burst(player.pos.clone().setY(2), 0xffd75e, 60, 5, 6);
    burst(player.pos.clone().setY(2), 0xff7847, 40, 4, 5);
  }

  // ---------- physics ----------
  function curvatureAt(s) {
    const a = Track.frameAt(s).tan, b = Track.frameAt(s + 22).tan;
    return Math.acos(Math.max(-1, Math.min(1, a.dot(b))));
  }

  function updatePlayer(dt) {
    const input = readInput();
    const boosting = player.boost > 0;
    if (boosting) player.boost -= dt;
    const maxSpeed = boosting ? 43 : 31.5;
    const fwd = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
    const speedFwd = player.vel.dot(fwd);

    // Steering bites harder with speed, eases off at a crawl.
    const steerAuthority = Math.min(1, Math.abs(speedFwd) / 9) * (speedFwd < -0.5 ? -1 : 1);
    player.heading += input.steer * 1.85 * steerAuthority * dt *
      (1 - Math.min(0.45, Math.abs(speedFwd) / 90));
    player.steerVis += (input.steer - player.steerVis) * Math.min(1, dt * 10);

    if (input.gas) player.vel.addScaledVector(fwd, (boosting ? 26 : 17) * dt);
    if (input.brake) {
      if (speedFwd > 1) player.vel.addScaledVector(fwd, -30 * dt);
      else player.vel.addScaledVector(fwd, -11 * dt); // reverse
    }
    if (boosting) player.vel.addScaledVector(fwd, 15 * dt);

    // Grip: velocity is pulled toward the heading, leaving a drift angle
    // in fast corners; drag caps the top speed.
    const grip = boosting ? 5.2 : 6.4;
    const along = fwd.clone().multiplyScalar(player.vel.dot(fwd));
    const side = player.vel.clone().sub(along);
    player.vel.sub(side.multiplyScalar(Math.min(1, grip * dt)));
    const dragK = input.gas || boosting ? 0.32 : 0.85;
    player.vel.multiplyScalar(Math.max(0, 1 - dragK * dt * (Math.abs(speedFwd) / maxSpeed)));
    if (player.vel.length() > maxSpeed) player.vel.setLength(maxSpeed);
    if (speedFwd < -9) player.vel.setLength(9);

    player.pos.addScaledVector(player.vel, dt);
    player.speed = player.vel.dot(fwd);

    // Track-relative state, walls, progress.
    const near = Track.nearest(player.pos, player.hint);
    player.hint = near.index;
    let dS = near.s - player.rawS;
    if (dS > Track.length / 2) dS -= Track.length;
    if (dS < -Track.length / 2) dS += Track.length;
    player.progress += dS;
    player.rawS = Track.wrapS(near.s);
    player.lat = near.lat;

    const latLimit = Track.halfWidth + 0.42;
    if (Math.abs(near.lat) > latLimit) {
      const excess = Math.abs(near.lat) - latLimit;
      player.pos.addScaledVector(near.right, -Math.sign(near.lat) * excess);
      const outVel = player.vel.dot(near.right);
      if (Math.sign(outVel) === Math.sign(near.lat)) {
        player.vel.addScaledVector(near.right, -outVel * 1.25);
      }
      player.vel.multiplyScalar(Math.max(0, 1 - 2.4 * dt)); // scraping the wall
      if (Math.abs(player.speed) > 6 && scrapeCooldown <= 0) {
        scrapeCooldown = 0.16;
        shake = Math.max(shake, 0.14);
        burst(player.pos.clone().setY(0.5), 0xffc978, 7, 2.4, 2.2);
        AudioBox.thud();
      }
    }

    // Cones.
    scenery.cones.forEach(c => {
      if (c.hit > 0) { c.hit -= dt; return; }
      if (player.pos.distanceTo(c.pos) < 0.95 && Math.abs(player.speed) > 3) {
        c.hit = 6;
        c.group.rotation.x = -1.25;
        player.vel.multiplyScalar(0.55);
        shake = Math.max(shake, 0.3);
        burst(c.pos.clone().setY(0.6), 0xe86a1e, 12, 3, 3.4);
        AudioBox.thud();
        showMsg('撞到路锥!', 1.1);
      }
    });
    // Rivals are solid.
    racers.forEach(r => {
      if (r.isPlayer) return;
      const d = player.pos.distanceTo(r.pos);
      if (d < 1.75 && d > 0.001) {
        const push = player.pos.clone().sub(r.pos).setY(0).normalize();
        player.pos.addScaledVector(push, (1.75 - d) * 0.7);
        player.vel.multiplyScalar(0.82);
        player.vel.addScaledVector(push, 2.2);
        shake = Math.max(shake, 0.22);
        AudioBox.thud();
      }
    });
    // Lantern pickups light the boost flame.
    scenery.pickups.forEach(p => {
      if (p.taken) return;
      if (player.pos.distanceTo(p.pos) < 1.9) {
        p.taken = true;
        p.respawn = 14;
        p.mesh.visible = false;
        p.glow.visible = false;
        player.boost = 2.4;
        burst(p.pos.clone(), 0xffb347, 26, 3.4, 3.6);
        AudioBox.chime();
        showMsg('吃到灯笼,喷火加速!', 1.4);
      }
    });
    if (boosting) {
      const rear = player.pos.clone().addScaledVector(fwd, -1.7).setY(0.45);
      spawnParticle(rear, fwd.clone().multiplyScalar(-7).setY(1.2), 0xff9040, 0.4);
      spawnParticle(rear, fwd.clone().multiplyScalar(-5).setY(0.6), 0xffd75e, 0.32);
    }

    // Lap bookkeeping.
    const lapNow = Math.min(LAPS, Math.max(1, Math.floor(player.progress / Track.length) + 1));
    if (lapNow > lastLapShown && player.progress < LAPS * Track.length) {
      const lapTime = raceTime - lapStart;
      if (!bestLap || lapTime < bestLap) bestLap = lapTime;
      lapStart = raceTime;
      lastLapShown = lapNow;
      showMsg(lapNow === LAPS ? '最后一圈!' : '第 ' + lapNow + ' 圈 · 上圈 ' + fmtTime(lapTime), 2.4);
      AudioBox.tone(1046, 0.3, 'triangle', 0.14);
    }
    player.lap = lapNow;
    if (player.progress >= LAPS * Track.length && !player.finished) {
      player.finished = true;
      player.finishTime = raceTime;
      const lapTime = raceTime - lapStart;
      if (!bestLap || lapTime < bestLap) bestLap = lapTime;
      finishRace();
    }
  }

  function updateRival(r, dt) {
    if (r.boost > 0) r.boost -= dt;
    r.aiBoost -= dt;
    if (r.aiBoost <= 0) { r.boost = 1.6; r.aiBoost = 7 + Math.random() * 9; }
    const curve = curvatureAt(r.progress + 6);
    let target = r.skill * (1 - Math.min(0.42, curve * 0.62));
    // Gentle rubber-banding keeps the pack honest but beatable.
    const gap = player.progress - r.progress;
    if (gap > 70) target += 1.5;
    else if (gap < -70) target -= 1.1;
    if (r.boost > 0) target += 6;
    r.speed += Math.max(-22 * dt, Math.min(13 * dt, (target - r.speed) * dt * 1.6));
    r.progress += r.speed * dt;
    // Racing line: swing wide before a bend, kiss the inside at the apex.
    const ahead = Track.frameAt(r.progress + 26);
    const here = Track.frameAt(r.progress);
    const bend = (ahead.tan.x * here.tan.z - ahead.tan.z * here.tan.x);
    const lineLat = Math.max(-4.4, Math.min(4.4, bend * 26)) +
      Math.sin(raceTime * 0.5 + r.wobble) * 0.8;
    r.lat += (lineLat - r.lat) * Math.min(1, dt * 1.7);
    const f = Track.frameAt(r.progress);
    r.pos.copy(Track.pointAt(r.progress, r.lat, 0));
    r.heading = Math.atan2(f.tan.x, f.tan.z) + (lineLat - r.lat) * 0.012;
    r.steerVis = Math.max(-1, Math.min(1, bend * 3.2));
    r.lap = Math.min(LAPS, Math.max(1, Math.floor(r.progress / Track.length) + 1));
    if (r.progress >= LAPS * Track.length && !r.finished) {
      r.finished = true;
      r.finishTime = raceTime;
    }
    if (r.boost > 0 && Math.random() < 0.6) {
      const fwd = new THREE.Vector3(Math.sin(r.heading), 0, Math.cos(r.heading));
      spawnParticle(r.pos.clone().addScaledVector(fwd, -1.7).setY(0.45),
        fwd.multiplyScalar(-6).setY(1), 0xff9040, 0.35);
    }
  }

  // ---------- HUD ----------
  const minimap = el('minimap').getContext('2d');
  const mapPts = Track.samples.filter((_, i) => i % 6 === 0).map(s => s.pos);
  const mapBounds = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };
  mapPts.forEach(p => {
    mapBounds.minX = Math.min(mapBounds.minX, p.x); mapBounds.maxX = Math.max(mapBounds.maxX, p.x);
    mapBounds.minZ = Math.min(mapBounds.minZ, p.z); mapBounds.maxZ = Math.max(mapBounds.maxZ, p.z);
  });
  function drawMinimap() {
    const w = 150, h = 118, pad = 10;
    const sx = (w - pad * 2) / (mapBounds.maxX - mapBounds.minX);
    const sz = (h - pad * 2) / (mapBounds.maxZ - mapBounds.minZ);
    const sc = Math.min(sx, sz);
    const px = p => pad + (p.x - mapBounds.minX) * sc;
    const pz = p => pad + (p.z - mapBounds.minZ) * sc;
    minimap.clearRect(0, 0, w, h);
    minimap.beginPath();
    mapPts.forEach((p, i) => i === 0 ? minimap.moveTo(px(p), pz(p)) : minimap.lineTo(px(p), pz(p)));
    minimap.closePath();
    minimap.strokeStyle = 'rgba(255,255,255,0.85)';
    minimap.lineWidth = 3.4;
    minimap.stroke();
    racers.forEach(r => {
      minimap.beginPath();
      minimap.arc(px(r.pos), pz(r.pos), r.isPlayer ? 4.4 : 3.2, 0, Math.PI * 2);
      minimap.fillStyle = r.isPlayer ? '#ffd75e' : '#ff8a7a';
      minimap.fill();
      if (r.isPlayer) { minimap.strokeStyle = '#fff'; minimap.lineWidth = 1.6; minimap.stroke(); }
    });
  }

  let hudTimer = 0;
  function updateHud(dt) {
    hudTimer -= dt;
    el('speed-num').textContent = Math.round(Math.abs(player.speed) * 3.6);
    const boostWrap = el('boost-bar-wrap');
    if (player.boost > 0) {
      boostWrap.classList.remove('hidden');
      el('boost-bar').style.width = Math.min(100, player.boost / 2.4 * 100) + '%';
    } else boostWrap.classList.add('hidden');
    if (msgTimer > 0) {
      msgTimer -= dt;
      if (msgTimer <= 0) el('center-msg').textContent = '';
    }
    if (hudTimer > 0) return;
    hudTimer = 0.12;
    el('hud-lap').textContent = '第 ' + player.lap + ' / ' + LAPS + ' 圈';
    el('hud-time').textContent = fmtTime(raceTime);
    el('hud-best').textContent = bestLap ? '最快单圈 ' + fmtTime(bestLap) : '';
    const order = ranking();
    const place = order.indexOf(player) + 1;
    el('hud-pos').textContent = '第 ' + place + ' 名';
    const aheadRacer = order[place - 2];
    el('hud-gap').textContent = aheadRacer && state === 'race'
      ? '距前车 ' + Math.max(0, aheadRacer.progress - player.progress).toFixed(0) + ' 米'
      : (place === 1 && state === 'race' ? '领跑中!' : '');
    drawMinimap();
  }

  // ---------- camera ----------
  const camPos = new THREE.Vector3(0, 6, 0);
  const camLook = new THREE.Vector3();
  let menuAngle = 0;
  function updateCamera(dt, t) {
    let wantPos, wantLook, fov = 62;
    if (state === 'menu') {
      menuAngle += dt * 0.16;
      const c = player.pos;
      const base = player.heading + Math.sin(menuAngle) * 0.75;
      wantPos = new THREE.Vector3(
        c.x + Math.sin(base) * 8.2, 2.9, c.z + Math.cos(base) * 8.2);
      wantLook = c.clone().setY(1.35);
      fov = 55;
    } else if (SHOT === 'finish') {
      wantPos = Track.pointAt(-30, -17, 6.4);
      wantLook = player.pos.clone().setY(1.2);
      fov = 58;
    } else {
      const fwd = new THREE.Vector3(Math.sin(player.heading), 0, Math.cos(player.heading));
      const back = state === 'countdown' ? 11.5 : 9.6;
      const height = state === 'countdown' ? 5.4 : 4.7;
      wantPos = player.pos.clone().addScaledVector(fwd, -back).setY(height);
      wantLook = player.pos.clone().addScaledVector(fwd, 8).setY(1.15);
      if (player.boost > 0) fov = 70;
    }
    const k = SHOT ? 1 : Math.min(1, dt * (state === 'menu' ? 2.2 : 5.2));
    camPos.lerp(wantPos, k);
    camLook.lerp(wantLook, SHOT ? 1 : Math.min(1, dt * 7));
    camera.position.copy(camPos);
    if (shake > 0.002) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake * 0.7;
      shake *= Math.max(0, 1 - dt * 7);
    }
    camera.lookAt(camLook);
    if (Math.abs(camera.fov - fov) > 0.1) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
    }
    // Moonlight shadow box and warm street glow follow the player.
    moon.position.copy(player.pos).add(new THREE.Vector3(-46, 78, -30));
    moon.target.position.copy(player.pos);
    warm.position.copy(player.pos).add(new THREE.Vector3(0, 9, 0));
  }

  // ---------- staged screenshot scenes (real renders of the game) ----------
  function setupShot() {
    if (SHOT === 'cover') {
      state = 'menu';
      menuAngle = 0.75;
      return;
    }
    startCountdown();
    if (SHOT === 'grid') {
      countdownT = 1.35;
      setLamps(2);
      el('countdown').textContent = '2';
      return;
    }
    state = 'race';
    el('countdown').classList.add('hidden');
    setLamps(5, true);
    if (SHOT === 'race') {
      raceTime = 96.4; bestLap = 44.8;
      const spots = [
        [player, 24, -1.6, 34], [racers[1], 38, 2.4, 29], [racers[2], 33, -3.2, 28.6],
        [racers[3], 14, 3.1, 28], [racers[4], 9, -3.4, 27.4], [racers[5], 4, 1.8, 27],
      ];
      spots.forEach(([r, s, lat, sp]) => {
        r.progress = Track.length + s;
        r.lat = lat;
        r.speed = sp;
        r.lap = 2;
        r.pos.copy(Track.pointAt(s, lat, 0));
        const f = Track.frameAt(s);
        r.heading = Math.atan2(f.tan.x, f.tan.z);
        r.rawS = Track.wrapS(s);
        r.hint = f.index;
        syncMesh(r, 0);
      });
      player.boost = 2.0;
      lastLapShown = 2;
      showMsg('吃到灯笼,喷火加速!', 99);
    } else if (SHOT === 'finish') {
      raceTime = 138.2; bestLap = 43.9;
      const spots = [
        [player, -3, 0, 30], [racers[1], -17, 2.6, 28.8], [racers[2], -24, -2.8, 28.2],
        [racers[3], -33, 1.4, 27.6], [racers[4], -42, -1.6, 27], [racers[5], -52, 2.2, 26.5],
      ];
      spots.forEach(([r, s, lat, sp]) => {
        r.progress = LAPS * Track.length + s;
        r.lat = lat;
        r.speed = sp;
        r.lap = LAPS;
        r.pos.copy(Track.pointAt(s, lat, 0));
        const f = Track.frameAt(s);
        r.heading = Math.atan2(f.tan.x, f.tan.z);
        syncMesh(r, 0);
      });
      player.finished = true;
      player.finishTime = raceTime;
      finishRace();
    }
  }

  // ---------- main loop ----------
  el('btn-start').addEventListener('click', startCountdown);
  el('btn-again').addEventListener('click', startCountdown);
  placeOnGrid();
  if (SHOT) setupShot();
  else if (AUTO) startCountdown();

  let last = performance.now();
  let frameAcc = 0, frameCount = 0;
  function animate(now) {
    requestAnimationFrame(animate);
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    // Adaptive quality: step the pixel ratio down before dropping frames.
    frameAcc += dt; frameCount++;
    if (frameCount >= 90) {
      if (frameAcc / frameCount > 0.026 && pixelRatio > 1) {
        pixelRatio = Math.max(1, pixelRatio - 0.35);
        renderer.setPixelRatio(pixelRatio);
        resize();
      }
      frameAcc = 0; frameCount = 0;
    }

    if (!SHOT) {
      const steps = Math.max(1, Math.round(TIME_SCALE));
      for (let i = 0; i < steps; i++) step(dt);
    } else {
      racers.forEach(r => syncMesh(r, dt));
      updateParticles(dt);
    }

    // Ambient life: pickups bob and spin, beacon pulses, fountain lantern sways.
    scenery.pickups.forEach(p => {
      if (p.taken) {
        p.respawn -= dt;
        if (p.respawn <= 0 && state === 'race') {
          p.taken = false; p.mesh.visible = true; p.glow.visible = true;
        }
        return;
      }
      p.mesh.position.y = 1.25 + Math.sin(t * 2.4 + p.phase) * 0.18;
      p.mesh.rotation.y += dt * 1.8;
      p.glow.position.y = p.mesh.position.y;
    });
    scenery.beacon.material.emissiveIntensity = 1.6 + Math.sin(t * 3.2) * 1.5;
    scenery.fountainLamp.rotation.y += dt * 0.4;

    updateCamera(dt, t);
    if (state !== 'menu') updateHud(dt);
    AudioBox.engine(Math.min(1, Math.abs(player.speed) / 34), player.boost > 0,
      state === 'race' || state === 'countdown');
    renderer.render(scene, camera);
  }

  function step(dt) {
    if (scrapeCooldown > 0) scrapeCooldown -= dt;
    if (state === 'countdown') {
      const before = Math.floor(countdownT);
      countdownT += dt;
      const shown = 3 - Math.floor(countdownT);
      if (countdownT < 3) {
        el('countdown').textContent = String(shown);
        if (Math.floor(countdownT) !== before) {
          setLamps(Math.floor(countdownT) + 1);
          AudioBox.beep(false);
        }
        if (countdownT - dt <= 0) { setLamps(1); AudioBox.beep(false); }
      } else if (state === 'countdown') {
        state = 'race';
        raceTime = 0; lapStart = 0;
        el('countdown').textContent = '出发!';
        setLamps(5, true);
        AudioBox.beep(true);
        setTimeout(() => el('countdown').classList.add('hidden'), 750);
      }
      racers.forEach(r => syncMesh(r, dt));
    } else if (state === 'race') {
      raceTime += dt;
      updatePlayer(dt);
      racers.forEach(r => { if (!r.isPlayer) updateRival(r, dt); });
      racers.forEach(r => syncMesh(r, dt));
      updateParticles(dt);
    } else {
      racers.forEach(r => syncMesh(r, dt));
      updateParticles(dt);
      if (state === 'finished') {
        // Winner rolls to a gentle stop under the gantry.
        player.vel.multiplyScalar(Math.max(0, 1 - dt * 0.9));
        player.pos.addScaledVector(player.vel, dt);
        player.speed = player.vel.length();
      }
    }
  }

  requestAnimationFrame(animate);

  // Small read-only hook so automated checks can confirm a full race runs.
  window.__LK = {
    state: () => state,
    progress: () => player.progress,
    lap: () => player.lap,
    place: () => ranking().indexOf(player) + 1,
    trackLength: Track.length,
    racers: () => racers.map(r => ({ name: r.name, progress: r.progress, finished: r.finished })),
  };
})();
