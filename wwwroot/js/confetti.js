/**
 * Confetti cannon — canvas-based particle burst
 */
(function () {
  const COLORS = ['#F9D423', '#F62459', '#FF85A1', '#FFFFFF', '#FF3D6B', '#FFE066'];
  const PARTICLE_COUNT = 220;

  let canvas, ctx, particles = [], animId;

  function init() {
    canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }

  function resize() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function randomBetween(a, b) { return a + Math.random() * (b - a); }

  function createParticle() {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const angle = randomBetween(0, Math.PI * 2);
    const speed = randomBetween(6, 22);
    const size = randomBetween(6, 14);
    const shape = Math.random() > 0.5 ? 'rect' : 'circle';
    return {
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - randomBetween(2, 8),
      rotation: randomBetween(0, 360),
      rotationSpeed: randomBetween(-8, 8),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      size,
      shape,
      alpha: 1,
      gravity: randomBetween(0.25, 0.55),
      drag: randomBetween(0.97, 0.995),
      life: 0,
      maxLife: randomBetween(80, 140)
    };
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      }
      ctx.restore();
    });
  }

  function update() {
    particles = particles.filter(p => p.alpha > 0.02);
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.rotation += p.rotationSpeed;
      p.life++;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    });
  }

  function loop() {
    update();
    draw();
    if (particles.length > 0) {
      animId = requestAnimationFrame(loop);
    } else {
      stop();
    }
  }

  function stop() {
    if (animId) cancelAnimationFrame(animId);
    if (canvas) {
      canvas.classList.remove('active');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  window.ConfettiCannon = {
    init,
    fire() {
      if (!canvas) init();
      particles = [];
      for (let i = 0; i < PARTICLE_COUNT; i++) particles.push(createParticle());
      canvas.classList.add('active');
      if (animId) cancelAnimationFrame(animId);
      loop();

      // Second burst after 400ms for a "cannon" double-shot effect
      setTimeout(() => {
        for (let i = 0; i < 80; i++) particles.push(createParticle());
      }, 400);
    },
    stop
  };

  document.addEventListener('DOMContentLoaded', init);
})();
