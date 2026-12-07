// Builds the repository thumbnail from the game's own sprites: the Final Version at the top of a
// circle of the seven sins, Dante and Vergil in the middle, the title on the right.
// With `npm run dev` running, open the game and in the console:
//   const t = await import('/dev/thumbnail.js');
//   await t.make({ server: 'http://localhost:8768' });                        // 1280x640 repo preview
//   await t.make({ server: 'http://localhost:8768', layout: 'frame', name: 'frame.png' }); // 1920x1280 video frame
// The image is POSTed to dev/trailer-server.mjs, which saves it in a `frames` folder next to its output.

// Everything is a whole multiple of the sprites' pixel size, so the pixel art stays crisp.
const LAYOUTS = {
  // GitHub's social preview size
  thumbnail: { W: 1280, H: 640, k: 1, cx: 420, cy: 322, textX: 806, tk: 1, embers: 70 },
  // the trailer's size (3:2): the same picture at exactly twice the scale, with a narrower title column
  frame: { W: 1920, H: 1280, k: 2, cx: 620, cy: 640, textX: 1210, tk: 1.32, embers: 150 },
};

// Final Version at the top, then the sins clockwise in the order of the game
const ORDER = [7, 0, 1, 2, 3, 4, 5, 6];
const GLOW = ['#c9b6ff', '#ff4d8d', '#9ccc3c', '#ffd166', '#9fb0cc', '#ff6a2b', '#4ade80', '#fff3b0'];

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export async function make(opts = {}) {
  const { W, H, k, cx, cy, textX, tk, embers } = LAYOUTS[opts.layout ?? 'thumbnail'];
  const R = 215 * k;
  const game = window.__game;
  const tex = (key) => game.textures.get(key).getSourceImage();
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;

  // --- the stone floor of the game, darkened and tinted blood-purple
  x.fillStyle = '#0b0f1a';
  x.fillRect(0, 0, W, H);
  const floor = tex('floor');
  const ts = 64 * k;
  x.globalAlpha = 0.6;
  for (let ty = 0; ty < H; ty += ts) for (let tx = 0; tx < W; tx += ts) x.drawImage(floor, tx, ty, ts, ts);
  x.globalAlpha = 1;
  x.fillStyle = 'rgba(46, 8, 40, 0.64)';
  x.fillRect(0, 0, W, H);

  // --- a warm glow behind the heroes, and a vignette around the edges
  let gr = x.createRadialGradient(cx, cy, 10 * k, cx, cy, 200 * k);
  gr.addColorStop(0, 'rgba(255, 150, 70, 0.6)');
  gr.addColorStop(0.55, 'rgba(210, 45, 70, 0.26)');
  gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, W, H);
  gr = x.createRadialGradient(W / 2, H / 2, H * 0.38, W / 2, H / 2, W * 0.66);
  gr.addColorStop(0, 'rgba(0, 0, 0, 0)');
  gr.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
  x.fillStyle = gr;
  x.fillRect(0, 0, W, H);

  // --- the circle the bosses stand on
  x.strokeStyle = 'rgba(255, 214, 150, 0.24)';
  x.lineWidth = 3 * k;
  x.setLineDash([10 * k, 10 * k]);
  x.beginPath();
  x.arc(cx, cy, R, 0, Math.PI * 2);
  x.stroke();
  x.setLineDash([]);

  // --- drifting embers
  const r = rng(11);
  const textTop = cy + (170 - 322) * tk;
  const textBottom = cy + (580 - 322) * tk;
  for (let i = 0; i < embers; i++) {
    const unit = 3 * k;
    const ex = Math.floor(r() * W);
    const ey = Math.floor(r() * H);
    const s = r() < 0.2 ? 2 * unit : unit;
    x.fillStyle = r() < 0.5 ? 'rgba(255, 150, 60, 0.75)' : 'rgba(255, 220, 140, 0.6)';
    if (ex > textX - 26 * k && ey > textTop && ey < textBottom) continue; // keep the title block clean
    x.fillRect(ex - (ex % unit), ey - (ey % unit), s, s);
  }

  // --- the eight bosses around the circle (sprite pixels are 3 px; these sizes keep them square)
  ORDER.forEach((id, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    const size = (i === 0 ? 160 : 128) * k;
    const px = cx + Math.cos(a) * R;
    const py = cy + Math.sin(a) * R;
    x.save();
    x.shadowColor = GLOW[i];
    x.shadowBlur = (i === 0 ? 34 : 22) * k;
    x.drawImage(tex(`boss${id}`), Math.round(px - size / 2), Math.round(py - size / 2), size, size);
    x.restore();
  });

  // --- Dante and Vergil in the middle
  const hero = 144 * k;
  for (const [key, dx] of [['player', -58], ['player2', 58]]) {
    x.save();
    x.shadowColor = 'rgba(255, 200, 120, 0.9)';
    x.shadowBlur = 26 * k;
    x.drawImage(tex(key), Math.round(cx + dx * k - hero / 2), Math.round(cy + 6 * k - hero / 2), hero, hero);
    x.restore();
  }

  // --- the title column, laid out around the vertical centre of the circle
  x.textBaseline = 'alphabetic';
  x.lineJoin = 'round';
  const Y = (y0) => Math.round(cy + (y0 - 322) * tk);
  const font = (size, bold = true) => `${bold ? 'bold ' : ''}${Math.round(size * tk)}px "Courier New", Consolas, monospace`;
  const title = (text, y0) => {
    x.font = font(100);
    x.lineWidth = 14 * tk;
    x.strokeStyle = '#8d0f1a';
    x.strokeText(text, textX, Y(y0));
    x.fillStyle = '#ffffff';
    x.fillText(text, textX, Y(y0));
  };
  title('FINAL', 262);
  title('VERSION', 362);
  x.font = font(34);
  x.fillStyle = '#f4a261';
  x.fillText('A DIVINE COMEDY', textX, Y(425));
  x.font = font(22, false);
  x.fillStyle = '#cbd5e1';
  x.fillText('Couch co-op pixel boss fighting', textX, Y(474));
  x.fillStyle = '#94a3b8';
  x.fillText('1-3 players  ·  one keyboard', textX, Y(506));
  x.fillText('or play as the boss', textX, Y(538));

  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  if (opts.server) {
    await fetch(`${opts.server}/file?name=${opts.name ?? 'thumbnail.png'}`, { method: 'POST', body: blob });
  }
  return { bytes: blob.size, width: W, height: H };
}
