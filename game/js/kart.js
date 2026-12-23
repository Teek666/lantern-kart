// Karts and their drivers, modelled from primitives. Local forward is +Z,
// so rotation.y = atan2(heading.x, heading.z) points a kart along its
// travel direction and the chase camera sees the driver's back: coat,
// cap and the back of the head, never a reversed face.
window.LK = window.LK || {};

(function () {
  const std = (color, rough, metal) => new THREE.MeshStandardMaterial({
    color, roughness: rough == null ? 0.6 : rough, metalness: metal || 0,
  });

  function box(w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  }
  function ball(r, mat, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat);
    m.position.set(x, y, z);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    m.castShadow = true;
    return m;
  }

  // The hero: yellow round face, big green round eyes with black pupils,
  // a thin smile, brown newsboy cap, white shirt, grey waistcoat and a
  // long brown herringbone coat with a tie. Built facing +Z; the menu
  // camera shows the face, the race camera shows the coat and cap back.
  function buildHero() {
    const g = new THREE.Group();
    const coatTex = LK.herringboneTexture();
    const coat = new THREE.MeshStandardMaterial({ map: coatTex, roughness: 0.92 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xffe14d, roughness: 0.55, emissive: 0xb8860b, emissiveIntensity: 0.85 });

    // Long coat body, wider at the hem, sitting into the seat.
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 0.95, 20), coat);
    torso.position.set(0, 0.92, -0.08);
    torso.castShadow = true;
    g.add(torso);
    // Coat skirt spilling over the seat sides.
    g.add(ball(0.5, coat, 0, 0.52, -0.12, 1.06, 0.55, 1.0));
    // Grey waistcoat front, white shirt V and a dark tie.
    const vest = box(0.44, 0.62, 0.1, std(0x5a5e6a, 0.85), 0, 1.02, 0.3);
    vest.rotation.x = -0.1; g.add(vest);
    const shirt = box(0.26, 0.4, 0.06, std(0xf7f4ec, 0.8), 0, 1.16, 0.36);
    shirt.rotation.x = -0.1; g.add(shirt);
    const tie = box(0.09, 0.42, 0.04, std(0x27324e, 0.7), 0, 1.08, 0.4);
    tie.rotation.x = -0.1; g.add(tie);
    [-0.13, 0.13].forEach(x => { // waistcoat buttons
      g.add(ball(0.028, std(0xd8c690, 0.35, 0.6), x, 0.92, 0.36));
    });
    // Coat lapels.
    [-1, 1].forEach(side => {
      const lapel = box(0.16, 0.52, 0.05, coat, side * 0.3, 1.12, 0.3);
      lapel.rotation.set(-0.12, side * 0.5, side * 0.18);
      g.add(lapel);
    });

    // Arms in coat sleeves reaching forward to the steering wheel.
    [-1, 1].forEach(side => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.72, 12), coat);
      arm.position.set(side * 0.42, 1.02, 0.28);
      arm.rotation.set(1.05, 0, side * -0.42);
      arm.castShadow = true;
      g.add(arm);
      g.add(ball(0.105, std(0x7a8c3f, 0.6), side * 0.27, 0.86, 0.58, 1, 0.8, 1.15)); // olive hand
    });

    // Head: round yellow face.
    const head = new THREE.Group();
    head.position.set(0, 1.66, 0.02);
    head.add(ball(0.42, skin, 0, 0, 0, 1.04, 0.94, 0.96));
    // Big green round eyes, black pupils, white glints.
    [-1, 1].forEach(side => {
      head.add(ball(0.145, new THREE.MeshStandardMaterial({ color: 0x2fae4e, roughness: 0.3, emissive: 0x0d5a22, emissiveIntensity: 0.55 }), side * 0.17, 0.1, 0.34, 1, 1, 0.55));
      head.add(ball(0.068, std(0x101014, 0.25), side * 0.17, 0.1, 0.415, 1, 1, 0.5));
      head.add(ball(0.026, new THREE.MeshBasicMaterial({ color: 0xffffff }), side * 0.135, 0.16, 0.45));
    });
    // Thin smile.
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.016, 8, 24, Math.PI * 0.85),
      std(0x6b4a1e, 0.6));
    smile.position.set(0, -0.1, 0.385);
    smile.rotation.z = Math.PI * 1.075;
    head.add(smile);
    // Brown newsboy cap: full crown, button, short front brim.
    const capMat = std(0x6d4a2f, 0.95);
    const crown = ball(0.45, capMat, 0, 0.24, -0.03, 1.05, 0.62, 1.02);
    head.add(crown);
    head.add(ball(0.06, capMat, 0, 0.5, -0.03));
    const brim = ball(0.3, capMat, 0, 0.2, 0.4, 1.05, 0.16, 0.85);
    head.add(brim);
    g.add(head);
    g.userData.head = head;
    return g;
  }

  // Rival drivers: simple animal racers in team colours.
  function buildRival(kind, suit) {
    const g = new THREE.Group();
    const fur = { cat: 0xf2a65a, panda: 0xf4f1ea, rabbit: 0xd9d4e8, bear: 0x8a5a3b, fox: 0xe06a2c }[kind];
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.9, 18), std(suit, 0.8));
    torso.position.set(0, 0.9, -0.08);
    torso.castShadow = true;
    g.add(torso);
    g.add(box(0.4, 0.5, 0.08, std(0xf7f4ec, 0.85), 0, 1.0, 0.3));
    [-1, 1].forEach(side => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.68, 12), std(suit, 0.8));
      arm.position.set(side * 0.4, 1.0, 0.28);
      arm.rotation.set(1.05, 0, side * -0.42);
      arm.castShadow = true;
      g.add(arm);
      g.add(ball(0.1, std(fur, 0.65), side * 0.27, 0.86, 0.58));
    });
    const head = new THREE.Group();
    head.position.set(0, 1.64, 0.02);
    head.add(ball(0.4, std(fur, 0.65), 0, 0, 0, 1.02, 0.95, 0.95));
    [-1, 1].forEach(side => {
      head.add(ball(0.075, std(0x14141a, 0.3), side * 0.15, 0.08, 0.36, 1, 1.25, 0.55));
    });
    if (kind === 'cat' || kind === 'fox') {
      [-1, 1].forEach(side => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 10), std(fur, 0.7));
        ear.position.set(side * 0.24, 0.42, 0);
        ear.rotation.z = side * -0.22;
        ear.castShadow = true;
        head.add(ear);
      });
      head.add(ball(0.16, std(0xfff2e2, 0.7), 0, -0.16, 0.3, 1.1, 0.7, 0.8)); // muzzle
    } else if (kind === 'panda') {
      [-1, 1].forEach(side => {
        head.add(ball(0.15, std(0x1c1c22, 0.7), side * 0.3, 0.34, 0));
        head.add(ball(0.11, std(0x1c1c22, 0.7), side * 0.16, 0.09, 0.33, 1, 1.3, 0.45));
      });
    } else if (kind === 'rabbit') {
      [-1, 1].forEach(side => {
        const ear = ball(0.11, std(fur, 0.7), side * 0.16, 0.62, -0.04, 0.75, 2.6, 0.5);
        ear.rotation.z = side * -0.14;
        head.add(ear);
        head.add(ball(0.055, std(0xf2a7c3, 0.7), side * 0.16, 0.62, 0.03, 0.6, 2.2, 0.3));
      });
    } else { // bear
      [-1, 1].forEach(side => head.add(ball(0.14, std(fur, 0.7), side * 0.29, 0.33, 0)));
      head.add(ball(0.17, std(0xe8c9a0, 0.7), 0, -0.15, 0.3, 1.05, 0.75, 0.8));
    }
    // Team cap worn backwards so rivals read from behind too.
    const cap = ball(0.42, std(suit, 0.85), 0, 0.22, -0.02, 1.02, 0.6, 1.0);
    head.add(cap);
    head.add(ball(0.27, std(suit, 0.85), 0, 0.18, -0.42, 1.0, 0.15, 0.8));
    g.add(head);
    g.userData.head = head;
    return g;
  }

  function buildKart(color, driver) {
    const g = new THREE.Group();
    const paint = std(color, 0.32, 0.25);
    const dark = std(0x1d1f28, 0.7);
    const chrome = std(0xc9d2e0, 0.25, 0.85);

    // Chassis floor and sculpted nose.
    g.add(box(1.34, 0.16, 2.5, dark, 0, 0.3, 0));
    const nose = ball(0.62, paint, 0, 0.42, 1.02, 1.02, 0.52, 1.35);
    g.add(nose);
    g.add(box(0.5, 0.1, 0.9, std(0xf7f4ec, 0.4), 0, 0.68, 0.95)); // racing stripe
    // Side pods.
    [-1, 1].forEach(side => {
      g.add(box(0.34, 0.34, 1.25, paint, side * 0.72, 0.42, -0.05));
      g.add(box(0.36, 0.1, 0.7, dark, side * 0.72, 0.64, -0.05));
    });
    // Seat with headrest.
    g.add(box(0.86, 0.18, 0.85, dark, 0, 0.44, -0.42));
    const back = box(0.86, 0.95, 0.16, dark, 0, 0.88, -0.86);
    back.rotation.x = 0.16; g.add(back);
    g.add(box(0.5, 0.34, 0.14, paint, 0, 1.42, -0.94));
    // Rear spoiler on two struts.
    [-0.42, 0.42].forEach(x => g.add(box(0.09, 0.5, 0.09, dark, x, 0.78, -1.24)));
    const wing = box(1.6, 0.08, 0.44, paint, 0, 1.06, -1.3);
    wing.rotation.x = -0.18; g.add(wing);
    [-0.82, 0.82].forEach(x => g.add(box(0.06, 0.34, 0.5, dark, x, 1.02, -1.3)));
    // Exhausts.
    [-0.3, 0.3].forEach(x => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.42, 12), chrome);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, 0.42, -1.32);
      pipe.castShadow = true;
      g.add(pipe);
    });
    // Steering column and wheel.
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 8), dark);
    column.position.set(0, 0.72, 0.42);
    column.rotation.x = 0.7;
    g.add(column);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 10, 24), dark);
    wheel.position.set(0, 0.88, 0.56);
    wheel.rotation.x = -0.45;
    wheel.castShadow = true;
    g.add(wheel);
    g.userData.steerWheel = wheel;
    // Headlights.
    const glowTex = LK.glowTexture();
    [-0.42, 0.42].forEach(x => {
      g.add(ball(0.09, new THREE.MeshStandardMaterial({
        color: 0xfff2c0, emissive: 0xffd98a, emissiveIntensity: 2.2, roughness: 0.3,
      }), x, 0.5, 1.52));
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, opacity: 0.75, depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      spr.scale.set(0.85, 0.85, 1);
      spr.position.set(x, 0.5, 1.62);
      g.add(spr);
    });
    // Tail light strip.
    g.add(box(0.9, 0.09, 0.05, new THREE.MeshStandardMaterial({
      color: 0x550000, emissive: 0xff2222, emissiveIntensity: 1.6,
    }), 0, 0.55, -1.28));

    // Wheels: front pair steers, all four spin.
    const tyreGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.3, 22);
    tyreGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.32, 14);
    hubGeo.rotateZ(Math.PI / 2);
    const wheels = [];
    [[-0.78, 0.92, true], [0.78, 0.92, true], [-0.82, -0.92, false], [0.82, -0.92, false]]
      .forEach(([x, z, front]) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, 0.34, z);
        const spin = new THREE.Group();
        const tyre = new THREE.Mesh(tyreGeo, std(0x14151b, 0.92));
        tyre.castShadow = true;
        spin.add(tyre);
        spin.add(new THREE.Mesh(hubGeo, chrome));
        pivot.add(spin);
        g.add(pivot);
        wheels.push({ pivot, spin, front });
      });
    g.userData.wheels = wheels;

    // Boost flame, hidden until a lantern is eaten.
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.7, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffa63d, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0.42, -2.15);
    flame.visible = false;
    g.add(flame);
    const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.15, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfff0b0, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    flameCore.rotation.x = -Math.PI / 2;
    flameCore.position.set(0, 0.42, -1.95);
    flameCore.visible = false;
    g.add(flameCore);
    g.userData.flame = flame;
    g.userData.flameCore = flameCore;

    g.add(driver);
    g.userData.driver = driver;
    return g;
  }

  LK.buildHero = buildHero;
  LK.buildRival = buildRival;
  LK.buildKart = buildKart;
})();
