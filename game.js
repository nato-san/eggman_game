(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const timeText = document.getElementById("timeText");
  const scoreText = document.getElementById("scoreText");
  const hitText = document.getElementById("hitText");
  const startOverlay = document.getElementById("startOverlay");
  const resultOverlay = document.getElementById("resultOverlay");
  const backButton = document.getElementById("backButton");
  const startButton = document.getElementById("startButton");
  const musicButton = document.getElementById("musicButton");
  const retryButton = document.getElementById("retryButton");
  const shareButton = document.getElementById("shareButton");
  const finalScore = document.getElementById("finalScore");
  const mayoIntakeText = document.getElementById("mayoIntakeText");
  const rankText = document.getElementById("rankText");
  const diagnosisText = document.getElementById("diagnosisText");
  const shareStatus = document.getElementById("shareStatus");
  const mobileControls = document.getElementById("mobileControls");
  const leftButton = document.getElementById("leftButton");
  const rightButton = document.getElementById("rightButton");
  const shootButton = document.getElementById("shootButton");

  const W = canvas.width;
  const H = canvas.height;
  const GAME_SECONDS = 60;
  const ASSET_PATHS = {
    player: "./assets/player.png",
    human: "./assets/human.png",
    virus: "./assets/virus.png",
    mayo: "./assets/mayo.png",
    mayoHitPlayer: "./assets/mayo-hit-player.png",
    infected: "./assets/infected.png",
    background: "./assets/background.png",
  };

  const images = {};
  const imageCrops = {};
  const bgm = new Audio("./assets/bgm.mp3");
  const keys = { left: false, right: false, shoot: false };
  const touchMove = { left: false, right: false, shoot: false };
  let musicEnabled = true;

  bgm.loop = true;
  bgm.volume = 0.45;
  const state = {
    mode: "title",
    timeLeft: GAME_SECONDS,
    score: 0,
    lastNow: 0,
    shootCooldown: 0,
    spawnTicker: 0,
    player: null,
    humans: [],
    viruses: [],
    mayos: [],
    mayoHits: 0,
    popups: [],
    sparks: [],
  };

  function loadImage(name, src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        images[name] = img;
        if (name === "mayo") imageCrops[name] = findVisibleImageCrop(img);
        if (name === "mayoHitPlayer") {
          imageCrops[name] = {
            sx: img.naturalWidth * 0.15,
            sy: img.naturalHeight * 0.22,
            sw: img.naturalWidth * 0.72,
            sh: img.naturalHeight * 0.52,
          };
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = src;
    });
  }

  Promise.all(Object.entries(ASSET_PATHS).map(([name, src]) => loadImage(name, src)));

  function resetGame() {
    state.mode = "playing";
    state.timeLeft = GAME_SECONDS;
    state.score = 0;
    state.lastNow = performance.now();
    state.shootCooldown = 0;
    state.spawnTicker = 0;
    state.player = {
      x: W / 2 - 28,
      y: H - 92,
      w: 56,
      h: 66,
      speed: 235,
      stun: 0,
      blink: 0,
    };
    state.humans = [];
    state.viruses = [];
    state.mayos = [];
    state.mayoHits = 0;
    state.popups = [];
    state.sparks = [];
    for (let i = 0; i < 9; i += 1) spawnHuman(i);
    startOverlay.hidden = true;
    resultOverlay.hidden = true;
    backButton.hidden = false;
    shareStatus.textContent = "";
    updateHud();
    playMusic();
  }

  function returnToStart() {
    state.mode = "title";
    state.timeLeft = GAME_SECONDS;
    state.score = 0;
    state.player = null;
    state.humans = [];
    state.viruses = [];
    state.mayos = [];
    state.mayoHits = 0;
    state.popups = [];
    state.sparks = [];
    touchMove.left = false;
    touchMove.right = false;
    touchMove.shoot = false;
    startOverlay.hidden = false;
    resultOverlay.hidden = true;
    backButton.hidden = true;
    shareStatus.textContent = "";
    stopMusic();
    updateHud();
  }

  async function playMusic() {
    if (!musicEnabled) return;
    try {
      bgm.currentTime = 0;
      await bgm.play();
    } catch (error) {
      // Browsers may block audio until a user gesture; the play button supplies it.
    }
  }

  function stopMusic() {
    bgm.pause();
    bgm.currentTime = 0;
  }

  function updateMusicButton() {
    musicButton.textContent = musicEnabled ? "音楽: ON" : "音楽: OFF";
    musicButton.setAttribute("aria-pressed", String(musicEnabled));
  }

  function spawnHuman(slot = Math.floor(Math.random() * 9)) {
    const cols = 3;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    state.humans.push({
      x: 28 + col * 116 + Math.random() * 28,
      y: 78 + row * 82 + Math.random() * 24,
      w: 34,
      h: 44,
      vx: (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 18),
      mayoTimer: Math.random() * 1.6,
      infected: 0,
      phase: Math.random() * 10,
    });
  }

  function difficulty() {
    const elapsed = GAME_SECONDS - state.timeLeft;
    if (elapsed < 15) return 0;
    if (elapsed < 30) return 1;
    if (elapsed < 45) return 2;
    return 3;
  }

  function updateHud() {
    timeText.textContent = Math.max(0, Math.ceil(state.timeLeft));
    scoreText.textContent = state.score;
    hitText.hidden = !(state.player && state.player.stun > 0 && state.mode === "playing");
    backButton.hidden = state.mode !== "playing";
    mobileControls.hidden = state.mode !== "playing";
  }

  function findVisibleImageCrop(img) {
    const sample = document.createElement("canvas");
    sample.width = img.naturalWidth || img.width;
    sample.height = img.naturalHeight || img.height;
    const sampleCtx = sample.getContext("2d", { willReadFrequently: true });
    sampleCtx.drawImage(img, 0, 0);
    const { data, width, height } = sampleCtx.getImageData(0, 0, sample.width, sample.height);
    const rowHits = new Array(height).fill(0);
    const colHits = new Array(width).fill(0);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const alpha = data[i + 3];
        const bright = data[i] + data[i + 1] + data[i + 2];
        if (alpha > 24 && bright > 45) {
          rowHits[y] += 1;
          colHits[x] += 1;
        }
      }
    }
    const rowThreshold = Math.max(4, width * 0.015);
    const colThreshold = Math.max(4, height * 0.015);
    let top = rowHits.findIndex((hits) => hits > rowThreshold);
    let bottom = rowHits.length - 1 - [...rowHits].reverse().findIndex((hits) => hits > rowThreshold);
    let left = colHits.findIndex((hits) => hits > colThreshold);
    let right = colHits.length - 1 - [...colHits].reverse().findIndex((hits) => hits > colThreshold);
    if (top < 0 || left < 0 || bottom <= top || right <= left) {
      return { sx: 0, sy: 0, sw: width, sh: height };
    }
    const pad = 18;
    left = Math.max(0, left - pad);
    top = Math.max(0, top - pad);
    right = Math.min(width - 1, right + pad);
    bottom = Math.min(height - 1, bottom + pad);
    return { sx: left, sy: top, sw: right - left + 1, sh: bottom - top + 1 };
  }

  function shootVirus() {
    const p = state.player;
    state.viruses.push({
      x: p.x + p.w / 2 - 6,
      y: p.y - 10,
      w: 12,
      h: 20,
      vy: -520,
    });
  }

  function rectsHit(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function infectHuman(human) {
    if (human.infected > 0) return;
    human.infected = 0.22;
    state.score += 1;
    state.popups.push({ text: "感染！", x: human.x + human.w / 2, y: human.y, life: 0.75 });
    for (let i = 0; i < 8; i += 1) {
      state.sparks.push({
        x: human.x + human.w / 2,
        y: human.y + human.h / 2,
        vx: -85 + Math.random() * 170,
        vy: -80 + Math.random() * 110,
        life: 0.35 + Math.random() * 0.25,
        color: Math.random() < 0.5 ? "#fff267" : "#9cff68",
      });
    }
  }

  function update(dt) {
    if (state.mode !== "playing") return;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      endGame();
      return;
    }

    const p = state.player;
    p.stun = Math.max(0, p.stun - dt);
    p.blink += dt;

    const moveLeft = keys.left || touchMove.left;
    const moveRight = keys.right || touchMove.right;
    if (p.stun <= 0) {
      if (moveLeft) p.x -= p.speed * dt;
      if (moveRight) p.x += p.speed * dt;
      p.x = Math.max(8, Math.min(W - p.w - 8, p.x));
    }

    state.shootCooldown -= dt;
    if ((keys.shoot || touchMove.shoot) && p.stun <= 0 && state.shootCooldown <= 0) {
      shootVirus();
      state.shootCooldown = 0.165;
    }

    const d = difficulty();
    const mayoIntervals = [1.4, 1.05, 0.72, 0.46];
    const mayoChance = [0.72, 0.86, 0.94, 1];
    state.humans.forEach((human) => {
      human.phase += dt;
      if (human.infected > 0) {
        human.infected -= dt;
        if (human.infected <= 0) {
          human.dead = true;
        }
        return;
      }

      human.x += Math.sin(human.phase * 1.3) * 10 * dt + human.vx * dt;
      if (human.x < 16 || human.x + human.w > W - 16) human.vx *= -1;
      human.x = Math.max(16, Math.min(W - human.w - 16, human.x));
      human.mayoTimer -= dt;
      if (human.mayoTimer <= 0) {
        if (Math.random() < mayoChance[d]) {
          state.mayos.push({
            x: human.x + human.w / 2 - 11,
            y: human.y + human.h - 4,
            w: 21,
            h: 32,
            vy: 165 + d * 42 + Math.random() * 30,
            wobble: Math.random() * Math.PI * 2,
          });
        }
        human.mayoTimer = mayoIntervals[d] + Math.random() * (0.55 - d * 0.08);
      }
    });

    state.viruses.forEach((virus) => {
      virus.y += virus.vy * dt;
    });
    state.mayos.forEach((mayo) => {
      mayo.y += mayo.vy * dt;
      mayo.wobble += dt * 7;
      mayo.x += Math.sin(mayo.wobble) * 20 * dt;
    });

    state.viruses.forEach((virus) => {
      state.humans.forEach((human) => {
        if (!virus.dead && !human.dead && human.infected <= 0 && rectsHit(virus, human)) {
          virus.dead = true;
          infectHuman(human);
        }
      });
    });

    state.mayos.forEach((mayo) => {
      if (!mayo.dead && p.stun <= 0 && rectsHit(mayo, { x: p.x + 6, y: p.y + 6, w: p.w - 12, h: p.h - 8 })) {
        mayo.dead = true;
        state.mayoHits += 1;
        p.stun = 0.7;
        p.blink = 0;
        state.popups.push({ text: "MAYO UMEEEE！", x: p.x + p.w / 2, y: p.y, life: 0.6, danger: true });
      }
    });

    state.humans = state.humans.filter((human) => !human.dead);
    state.viruses = state.viruses.filter((virus) => !virus.dead && virus.y + virus.h > -20);
    state.mayos = state.mayos.filter((mayo) => !mayo.dead && mayo.y < H + 30);
    state.popups.forEach((popup) => {
      popup.y -= 42 * dt;
      popup.life -= dt;
    });
    state.popups = state.popups.filter((popup) => popup.life > 0);
    state.sparks.forEach((spark) => {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.life -= dt;
    });
    state.sparks = state.sparks.filter((spark) => spark.life > 0);

    while (state.humans.length < 9) spawnHuman();
    updateHud();
  }

  function endGame() {
    state.mode = "result";
    state.timeLeft = 0;
    backButton.hidden = true;
    updateHud();
    finalScore.textContent = state.score;
    mayoIntakeText.textContent = `${state.mayoHits}本`;
    rankText.textContent = getRank(state.score);
    diagnosisText.textContent = getDiagnosis(state.score, state.mayoHits);
    resultOverlay.hidden = false;
  }

  function getRank(score) {
    if (score <= 10) return "ただのひよこ";
    if (score <= 25) return "見習いEggman";
    if (score <= 40) return "感染Eggman";
    if (score <= 60) return "危険Eggman";
    return "完全体Eggman";
  }

  function getDiagnosis(infected, mayo) {
    if (infected >= 61 && infected >= mayo * 4) return "完全体Eggman";
    if (infected >= 41 && infected >= mayo * 2) return "危険Eggman";
    if (infected > mayo * 2) return "感染Eggman";
    if (infected >= mayo) return "マヨに揺れるEggman";
    return "ただのマヨラー";
  }

  function getSharePhrase(diagnosis) {
    if (diagnosis === "ただのマヨラー") {
      return "マヨネーズの誘惑に弱すぎました。\n感染よりマヨ摂取を優先してしまう未熟なEggmanです。";
    }
    return "もう誰にも止められません。\nたぶんマヨネーズにも止められません。";
  }

  function getShareUrl() {
    const url = new URL(window.location.href);
    url.hash = "";
    url.search = "";
    return url.toString();
  }

  function draw() {
    drawBackground();
    state.humans.forEach(drawHuman);
    state.viruses.forEach(drawVirus);
    state.mayos.forEach(drawMayo);
    state.sparks.forEach(drawSpark);
    if (state.player) drawPlayer();
    state.popups.forEach(drawPopup);
    if (state.mode === "title") drawTitleScene();
  }

  function drawBackground() {
    if (images.background) {
      ctx.drawImage(images.background, 0, 0, W, H);
      return;
    }
    ctx.fillStyle = "#050509";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#11131d";
    for (let y = 44; y < H; y += 48) ctx.fillRect(0, y, W, 2);
    for (let x = 26; x < W; x += 52) ctx.fillRect(x, 48, 2, H - 48);
    ctx.fillStyle = "#1a2419";
    ctx.fillRect(0, 44, W, 18);
    ctx.fillStyle = "#3d3412";
    ctx.fillRect(14, 62, 26, H - 110);
    ctx.fillRect(W - 40, 62, 26, H - 110);
    ctx.fillStyle = "rgba(255, 226, 67, 0.1)";
    ctx.fillRect(0, H - 120, W, 120);
  }

  function drawPlayer() {
    const p = state.player;
    if (p.stun > 0 && Math.floor(p.blink * 18) % 2 === 0) return;
    if (p.stun > 0 && images.mayoHitPlayer) {
      const crop = imageCrops.mayoHitPlayer;
      const drawW = p.w + 10;
      const drawH = drawW * (crop.sh / crop.sw);
      ctx.drawImage(
        images.mayoHitPlayer,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        p.x + p.w / 2 - drawW / 2,
        p.y + p.h - drawH + 6,
        drawW,
        drawH,
      );
      return;
    }
    if (images.player) {
      ctx.drawImage(images.player, p.x - 10, p.y - 14, p.w + 20, p.h + 18);
      return;
    }
    drawEggmanShape(p.x, p.y, p.w, p.h);
  }

  function drawEggmanShape(x, y, w, h) {
    ctx.fillStyle = "#ffd533";
    ctx.fillRect(x + 10, y + 4, w - 20, h - 8);
    ctx.fillRect(x + 4, y + 18, w - 8, h - 28);
    ctx.fillStyle = "#121212";
    ctx.fillRect(x + 12, y + 24, 12, 8);
    ctx.fillRect(x + w - 24, y + 24, 12, 8);
    ctx.fillStyle = "#d71920";
    ctx.fillRect(x + w / 2 - 10, y + 39, 20, 10);
    ctx.fillStyle = "#080808";
    ctx.fillRect(x, y + h - 8, w, 8);
  }

  function drawHuman(h) {
    if (h.infected > 0) {
      const eggW = h.w + 20;
      const eggH = h.h + 24;
      const eggX = h.x + h.w / 2 - eggW / 2;
      const eggY = h.y + h.h / 2 - eggH / 2;
      if (images.player) {
        ctx.drawImage(images.player, eggX, eggY, eggW, eggH);
      } else if (images.infected) {
        ctx.drawImage(images.infected, eggX, eggY, eggW, eggH);
      } else {
        drawEggmanShape(eggX, eggY, eggW, eggH);
      }
      return;
    }
    if (images.human) {
      ctx.drawImage(images.human, h.x, h.y, h.w, h.h);
      return;
    }
    ctx.fillStyle = "#f7c99b";
    ctx.fillRect(h.x + 8, h.y, 18, 18);
    ctx.fillStyle = "#52a7ff";
    ctx.fillRect(h.x + 5, h.y + 18, 24, 22);
    ctx.fillStyle = "#101010";
    ctx.fillRect(h.x + 5, h.y + 40, 8, 4);
    ctx.fillRect(h.x + 21, h.y + 40, 8, 4);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(h.x + 11, h.y + 7, 4, 4);
    ctx.fillRect(h.x + 20, h.y + 7, 4, 4);
  }

  function drawVirus(v) {
    if (images.virus) {
      ctx.drawImage(images.virus, v.x, v.y, v.w, v.h);
      return;
    }
    ctx.fillStyle = "#80ff52";
    ctx.fillRect(v.x + 2, v.y, 8, 18);
    ctx.fillStyle = "#dfff59";
    ctx.fillRect(v.x, v.y + 4, 12, 7);
  }

  function drawMayo(m) {
    if (images.mayo) {
      const crop = imageCrops.mayo;
      if (crop) {
        ctx.drawImage(images.mayo, crop.sx, crop.sy, crop.sw, crop.sh, m.x, m.y, m.w, m.h);
      } else {
        ctx.drawImage(images.mayo, m.x, m.y, m.w, m.h);
      }
      return;
    }
    ctx.fillStyle = "#fff8d6";
    ctx.fillRect(m.x + 3, m.y + 2, 10, 18);
    ctx.fillStyle = "#e3362d";
    ctx.fillRect(m.x + 1, m.y, 14, 5);
    ctx.fillStyle = "#ffe143";
    ctx.fillRect(m.x + 4, m.y + 8, 8, 5);
  }

  function drawSpark(s) {
    ctx.globalAlpha = Math.max(0, s.life * 2);
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x, s.y, 4, 4);
    ctx.globalAlpha = 1;
  }

  function drawPopup(popup) {
    ctx.globalAlpha = Math.min(1, popup.life * 2);
    ctx.font = "900 18px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#000";
    ctx.strokeText(popup.text, popup.x, popup.y);
    ctx.fillStyle = popup.danger ? "#ffffff" : "#fff267";
    ctx.fillText(popup.text, popup.x, popup.y);
    ctx.globalAlpha = 1;
  }

  function drawTitleScene() {
    drawEggmanShape(W / 2 - 34, H - 120, 68, 78);
    for (let i = 0; i < 7; i += 1) {
      drawHuman({ x: 30 + i * 52, y: 100 + (i % 3) * 34, w: 28, h: 38, infected: 0 });
    }
  }

  function frame(now) {
    const dt = Math.min(0.033, (now - state.lastNow) / 1000 || 0);
    state.lastNow = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function setButtonHold(button, prop) {
    const down = (event) => {
      event.preventDefault();
      touchMove[prop] = true;
    };
    const up = (event) => {
      event.preventDefault();
      touchMove[prop] = false;
    };
    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    button.addEventListener("pointerleave", up);
  }

  setButtonHold(leftButton, "left");
  setButtonHold(rightButton, "right");
  setButtonHold(shootButton, "shoot");

  canvas.addEventListener("pointerdown", (event) => {
    if (state.mode !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    touchMove.left = x < rect.width / 2;
    touchMove.right = x >= rect.width / 2;
  });

  canvas.addEventListener("pointermove", (event) => {
    if (state.mode !== "playing" || (!touchMove.left && !touchMove.right)) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    touchMove.left = x < rect.width / 2;
    touchMove.right = x >= rect.width / 2;
  });

  ["pointerup", "pointercancel", "pointerleave"].forEach((type) => {
    canvas.addEventListener(type, () => {
      touchMove.left = false;
      touchMove.right = false;
    });
  });

  window.addEventListener("keydown", (event) => {
    if (event.code === "ArrowLeft" || event.code === "KeyA") keys.left = true;
    if (event.code === "ArrowRight" || event.code === "KeyD") keys.right = true;
    if (event.code === "Space") {
      keys.shoot = true;
      event.preventDefault();
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "ArrowLeft" || event.code === "KeyA") keys.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") keys.right = false;
    if (event.code === "Space") keys.shoot = false;
  });

  startButton.addEventListener("click", resetGame);
  backButton.addEventListener("click", returnToStart);
  musicButton.addEventListener("click", () => {
    musicEnabled = !musicEnabled;
    if (!musicEnabled) {
      stopMusic();
    } else if (state.mode === "playing") {
      playMusic();
    }
    updateMusicButton();
  });
  retryButton.addEventListener("click", resetGame);
  shareButton.addEventListener("click", async () => {
    const appUrl = getShareUrl();
    const diagnosis = getDiagnosis(state.score, state.mayoHits);
    const phrase = getSharePhrase(diagnosis);
    const text = `私は${state.score}人をEggman化しました。\nマヨネーズ摂取量: ${state.mayoHits}本\n\n診断: ${diagnosis}\n\n${phrase}\n\n⚠ Eggman Virus detected.\n\n#完全感染Eggman`;
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(appUrl)}`;
    try {
      const tweetWindow = window.open(tweetUrl, "_blank", "noopener,noreferrer");
      if (!tweetWindow) window.location.href = tweetUrl;
      shareStatus.textContent = "Xの投稿画面を開きました。";
    } catch (error) {
      const fallbackText = `${text}\n\n${appUrl}`;
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(fallbackText);
        shareStatus.textContent = "投稿文とURLをコピーしました。";
      } else {
        shareStatus.textContent = fallbackText;
      }
    }
  });

  state.lastNow = performance.now();
  updateMusicButton();
  updateHud();
  requestAnimationFrame(frame);
})();
