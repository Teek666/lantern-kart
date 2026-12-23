// Procedural canvas textures: every surface in the game is painted here in
// code, so the entry ships no image assets and loads nothing from a network.
window.LK = window.LK || {};

LK.makeCanvas = function (w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

// Deterministic pseudo-random so the city looks the same on every load.
LK.rng = function (seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

LK.asphaltTexture = function () {
  const rnd = LK.rng(7101);
  const tex = LK.makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#2c2f3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const v = 34 + Math.floor(rnd() * 42);
      g.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 9) + ')';
      g.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
    // faint tyre-polished bands where karts run
    g.fillStyle = 'rgba(16,17,24,0.35)';
    g.fillRect(w * 0.24, 0, w * 0.13, h);
    g.fillRect(w * 0.63, 0, w * 0.13, h);
    // edge lines
    g.fillStyle = 'rgba(240,244,255,0.92)';
    g.fillRect(7, 0, 5, h);
    g.fillRect(w - 12, 0, 5, h);
    // centre dashes (one dash per tile, tile repeats along the track)
    g.fillStyle = 'rgba(255,214,110,0.95)';
    g.fillRect(w / 2 - 3, 18, 6, 92);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

LK.curbTexture = function () {
  const tex = LK.makeCanvas(128, 32, (g, w, h) => {
    g.fillStyle = '#e8e6df'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9332b';
    g.beginPath();
    g.moveTo(0, h); g.lineTo(w * 0.32, 0); g.lineTo(w * 0.82, 0); g.lineTo(w * 0.5, h);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, h - 5, w, 5);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

LK.sidewalkTexture = function () {
  const rnd = LK.rng(2210);
  const tex = LK.makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#4a4d5c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 62 + Math.floor(rnd() * 30);
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + (v + 10) + ')';
      g.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
    g.strokeStyle = 'rgba(20,21,30,0.65)'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo((w / 4) * i, 0); g.lineTo((w / 4) * i, h); g.stroke();
      g.beginPath(); g.moveTo(0, (h / 4) * i); g.lineTo(w, (h / 4) * i); g.stroke();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

// Advertising hoarding that lines the guard walls. Painted once, repeated
// along the wall; the wall geometry flips its U on one side so the words
// read correctly from inside the track on both sides (never mirrored).
LK.hoardingTexture = function () {
  const tex = LK.makeCanvas(1024, 128, (g, w, h) => {
    const panels = [
      ['#12235e', '#ffd75e', '成都夜赛', 'CHENGDU NIGHT GP'],
      ['#5e1224', '#ffe9b8', '灯笼卡丁', 'LANTERN KART'],
      ['#0d4a42', '#b8ffe9', '春熙路', 'CHUNXI ROAD'],
      ['#3c145e', '#ffd1f2', '奶蛙车队', 'NAIWA RACING'],
    ];
    const pw = w / panels.length;
    panels.forEach((p, i) => {
      const x = i * pw;
      const grad = g.createLinearGradient(x, 0, x, h);
      grad.addColorStop(0, p[0]); grad.addColorStop(1, '#0a0d22');
      g.fillStyle = grad; g.fillRect(x, 0, pw, h);
      g.fillStyle = p[1];
      g.font = '900 54px "PingFang SC","Microsoft YaHei",sans-serif';
      g.textAlign = 'center';
      g.fillText(p[2], x + pw / 2, 62);
      g.font = '700 21px Arial,sans-serif';
      g.globalAlpha = 0.85;
      g.fillText(p[3], x + pw / 2, 98);
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(x, 0, 3, h);
    });
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(0, 0, w, 6);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, h - 8, w, 8);
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
};

// A paper lantern: warm red-orange body, vertical ribs, gold caps and a
// big gold character in the middle. Wrapped around a squashed sphere.
LK.lanternTexture = function (ch) {
  return LK.makeCanvas(256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 18, w / 2, h / 2, 150);
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(0.55, '#f2622e');
    grad.addColorStop(1, '#c22e1c');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,18,8,0.55)'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const x = (w / 12) * i;
      g.beginPath(); g.moveTo(x, 0);
      g.quadraticCurveTo(x + 9, h / 2, x, h); g.stroke();
    }
    g.fillStyle = '#8a5a16'; g.fillRect(0, 0, w, 20); g.fillRect(0, h - 20, w, 20);
    g.fillStyle = '#ffd75e'; g.fillRect(0, 18, w, 5); g.fillRect(0, h - 23, w, 5);
    g.font = '900 104px "PingFang SC","Microsoft YaHei",serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(140,24,8,0.85)';
    g.fillText(ch, w / 2 + 3, h / 2 + 5);
    g.fillStyle = '#ffe9a8';
    g.fillText(ch, w / 2, h / 2);
  });
};

// Tower facade: dark glass with a grid of lit and dark windows.
LK.facadeTexture = function (seed, tint) {
  const rnd = LK.rng(seed);
  const tex = LK.makeCanvas(256, 384, (g, w, h) => {
    g.fillStyle = tint; g.fillRect(0, 0, w, h);
    const cols = 8, rows = 14, cw = w / cols, ch = h / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const lit = rnd();
        if (lit > 0.58) {
          const warm = rnd() > 0.35;
          g.fillStyle = warm ? 'rgba(255,196,110,' + (0.55 + rnd() * 0.45) + ')'
                             : 'rgba(170,220,255,' + (0.5 + rnd() * 0.5) + ')';
        } else {
          g.fillStyle = 'rgba(14,18,38,' + (0.5 + rnd() * 0.4) + ')';
        }
        g.fillRect(x * cw + 4, y * ch + 5, cw - 8, ch - 10);
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

// Ground-floor shopfront: glowing sign band over bright display windows.
LK.shopTexture = function (seed, sign, signColor) {
  const rnd = LK.rng(seed);
  return LK.makeCanvas(512, 160, (g, w, h) => {
    g.fillStyle = '#141830'; g.fillRect(0, 0, w, h);
    g.fillStyle = signColor; g.fillRect(0, 0, w, 52);
    g.fillStyle = '#ffffff';
    g.font = '900 36px "PingFang SC","Microsoft YaHei",sans-serif';
    g.textAlign = 'center';
    g.fillText(sign, w / 2, 39);
    for (let i = 0; i < 5; i++) {
      const x = 14 + i * 100;
      const grad = g.createLinearGradient(x, 62, x, h);
      grad.addColorStop(0, 'rgba(255,226,170,0.98)');
      grad.addColorStop(1, 'rgba(255,170,90,0.9)');
      g.fillStyle = grad; g.fillRect(x, 62, 86, h - 72);
      g.fillStyle = 'rgba(90,40,20,0.55)';
      for (let s = 0; s < 3; s++) g.fillRect(x + 6, 86 + s * 26 + rnd() * 6, 74, 5);
      g.fillStyle = 'rgba(40,30,60,0.8)';
      g.fillRect(x + 40, 62, 5, h - 72);
    }
  });
};

// Herringbone tweed for the hero's long coat.
LK.herringboneTexture = function () {
  const tex = LK.makeCanvas(128, 128, (g, w, h) => {
    g.fillStyle = '#6d4a2f'; g.fillRect(0, 0, w, h);
    g.lineWidth = 3;
    for (let y = 0; y < h; y += 16) {
      for (let x = -16; x < w + 16; x += 16) {
        g.strokeStyle = ((x + y) / 16) % 2 === 0 ? '#7d5738' : '#5d3e26';
        g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x + 8, y + 2); g.lineTo(x + 16, y + 14); g.stroke();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
};

LK.checkerTexture = function () {
  const tex = LK.makeCanvas(128, 128, (g, w, h) => {
    const n = 8, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? '#f4f4f4' : '#15151c';
      g.fillRect(x * s, y * s, s, s);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

LK.glowTexture = function () {
  return LK.makeCanvas(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255,240,200,1)');
    grad.addColorStop(0.35, 'rgba(255,190,90,0.55)');
    grad.addColorStop(1, 'rgba(255,150,50,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
};
