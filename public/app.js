(() => {
  const socket = io('/pole');
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'sozler_meydani_v3_session';

  let session = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') || { code: null, token: null, isOwner: false, spectate: false };
  let latestState = null;
  let buyVowelMode = false;
  let sfxEnabled = true;
  let musicEnabled = true;
  let audioCtx = null;
  let musicTimer = null;
  let deadlineTs = 0;

  const saveSession = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(session)); } catch {}
  };

  const ensureAudio = () => {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  };

  const playTone = (freq, dur, type = 'triangle', gainVal = 0.05) => {
    try {
      ensureAudio();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.value = gainVal;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch {}
  };

  const sfx = (freq = 640, dur = 0.06, type = 'triangle') => {
    if (sfxEnabled) playTone(freq, dur, type, 0.06);
  };

  const startMusicLoop = () => {
    stopMusicLoop();
    if (!musicEnabled) return;
    const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63];
    let i = 0;
    musicTimer = setInterval(() => {
      if (!musicEnabled) return;
      playTone(notes[i % notes.length], 0.18, 'sine', 0.018);
      i++;
    }, 650);
  };

  const stopMusicLoop = () => {
    clearInterval(musicTimer);
    musicTimer = null;
  };

  const drawWheel = (sectors = [], activeIndex = -1) => {
    const canvas = $('wheelCanvas');
    const ctx = canvas.getContext('2d');
    const cx = canvas.width / 2, cy = canvas.height / 2, r = cx - 8;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!sectors.length) return;
    const step = (Math.PI * 2) / sectors.length;
    const palette = ['#2a1d63', '#162447', '#4a217a', '#1f4068', '#351b5c', '#1b3b5a'];
    sectors.forEach((sec, i) => {
      const a0 = i * step - Math.PI / 2;
      const a1 = a0 + step;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = sec === 'BANKRUPT' ? '#611427' : (i === activeIndex ? '#8f5f08' : palette[i % palette.length]);
      ctx.fill();
      ctx.strokeStyle = '#f5c451';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a0 + step / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px system-ui';
      ctx.fillText(String(sec), r - 10, 4);
      ctx.restore();
    });
  };

  const act = (type, value) => {
    socket.emit('act', { type, value }, res => {
      if (!res?.ok) alert(res?.error || 'Xəta baş verdi');
    });
  };

  const render = st => {
    latestState = st;
    deadlineTs = Date.now() + (st.timeLeft || 0);
    const diffLabel = ['', 'Asan', 'Orta', 'Çətin'][st.difficulty] || 'Hamısı';
    $('metaBar').textContent = `Kod: ${st.code} · ${st.round} · ${diffLabel} · Tamaşaçı: ${st.viewers}`;
    $('ticker').textContent = st.say || '';
    $('categoryBadge').textContent = st.category ? `Kateqoriya: ${st.category}` : 'Lobbi';

    if (st.phase === 'lobby') {
      $('lobbyCard').hidden = false;
      $('stageCard').hidden = true;
      $('lobbyPlayers').innerHTML = (st.lobby || []).map(p =>
        `<span class="chip">${p.avatar || '⚡'} ${p.name}${p.isBot ? ' 🤖' : ''}</span>`
      ).join('');
      $('saveProfileBtn').hidden = !session.token;
      $('fillBotsBtn').hidden = !session.isOwner || (st.lobby || []).length >= 7;
      $('startRoundBtn').hidden = !session.isOwner || (st.lobby || []).length !== 7;
      return;
    }

    $('lobbyCard').hidden = true;
    $('stageCard').hidden = false;

    const board = st.board || [];
    $('wordBoard').innerHTML = board.map(ch =>
      ch === ' ' ? '<div class="tile space"></div>' : `<div class="tile">${ch || ''}</div>`
    ).join('');

    drawWheel(st.sectors || [], st.spin?.index ?? -1);

    const myTurn = !session.spectate && st.seats?.[st.turn]?.name === $('nameInput').value.trim();
    const activePlay = ['spin', 'letter', 'prize', 'super', 'superSolve'].includes(st.phase);
    $('spinBtn').disabled = !myTurn || st.phase !== 'spin';
    $('vowelModeBtn').textContent = `Sait al (${st.vowelCost || 250})`;
    $('vowelModeBtn').disabled = !myTurn || st.phase !== 'spin';
    $('solveBtn').disabled = !myTurn || !['spin', 'letter', 'superSolve'].includes(st.phase);
    $('prizePanel').hidden = !(myTurn && st.phase === 'prize');
    $('nextRoundBtn').hidden = !session.isOwner || st.phase !== 'roundEnd';

    const kb = $('keyboard');
    kb.innerHTML = '';
    (st.alphabet || []).forEach(L => {
      const btn = document.createElement('button');
      btn.className = 'key' + ((st.used || []).includes(L) ? ' used' : '');
      btn.textContent = L;
      const isVowel = (st.vowels || '').includes(L);
      const canClick = myTurn && activePlay && !(st.used || []).includes(L) && (
        (st.phase === 'letter' && !isVowel) ||
        (buyVowelMode && st.phase === 'spin' && isVowel) ||
        st.phase === 'super'
      );
      btn.disabled = !canClick;
      btn.onclick = () => {
        sfx(780, 0.05);
        if (st.phase === 'super') act('superLetter', L);
        else if (buyVowelMode) { buyVowelMode = false; act('vowel', L); }
        else act('letter', L);
      };
      kb.appendChild(btn);
    });

    $('seatsGrid').innerHTML = (st.seats || []).map((s, i) => `
      <div class="seat ${i === st.turn ? 'active' : ''} ${s.out ? 'out' : ''}">
        <div>${s.avatar || '⚡'} <strong>${s.name}</strong> ${s.isBot ? '🤖' : ''}</div>
        <div>Xal: ${s.score} (Cəmi: ${s.totalScore || 0})</div>
        <div>${s.out ? 'Çıxıb' : (i === st.turn ? 'Növbədədir' : 'Gözləyir')}</div>
      </div>
    `).join('');

    if (st.phase === 'end') {
      sfx(920, 0.22);
      const rows = (st.leaderboard || []).slice(0, 5).map((p, idx) => `<li>#${idx + 1} ${p.avatar || '⚡'} ${p.name} — ${p.totalScore} xal</li>`).join('');
      $('endBanner').hidden = false;
      $('endBanner').innerHTML = `<h3>🏆 Çempion: ${st.champion?.avatar || '👑'} ${st.champion?.name || ''}</h3><ol>${rows}</ol>`;
    } else {
      $('endBanner').hidden = true;
    }
  };

  setInterval(() => {
    if (!deadlineTs) return;
    const sec = Math.max(0, Math.ceil((deadlineTs - Date.now()) / 1000));
    $('timerBadge').textContent = `${sec}s`;
  }, 250);

  if (session.code) $('codeInput').value = session.code;

  $('musicBtn').onclick = () => {
    musicEnabled = !musicEnabled;
    $('musicBtn').textContent = `Musiqi: ${musicEnabled ? 'Açıq' : 'Bağlı'}`;
    if (musicEnabled) startMusicLoop(); else stopMusicLoop();
  };
  $('sfxBtn').onclick = () => {
    sfxEnabled = !sfxEnabled;
    $('sfxBtn').textContent = `Səs: ${sfxEnabled ? 'Açıq' : 'Bağlı'}`;
  };

  $('createBtn').onclick = () => {
    startMusicLoop();
    socket.emit('create', {
      name: $('nameInput').value,
      avatar: $('avatarSelect').value,
      bio: $('bioInput').value,
      lang: $('langSelect').value,
      difficulty: Number($('diffSelect').value),
      soloBots: $('soloBotsCheck').checked
    }, res => {
      if (!res?.ok) return alert(res?.error);
      session = { code: res.code, token: res.token, isOwner: res.isOwner, spectate: false };
      saveSession();
      $('codeInput').value = res.code;
      sfx(720, 0.08);
    });
  };

  $('joinBtn').onclick = () => {
    startMusicLoop();
    socket.emit('join', {
      code: $('codeInput').value,
      name: $('nameInput').value,
      avatar: $('avatarSelect').value,
      bio: $('bioInput').value
    }, res => {
      if (!res?.ok) return alert(res?.error);
      session = { code: res.code, token: res.token, isOwner: res.isOwner, spectate: false };
      saveSession();
    });
  };

  $('reconnectBtn').onclick = () => {
    if (!session.code || !session.token) return alert('Saxlanılmış sessiya tapılmadı');
    startMusicLoop();
    socket.emit('join', { code: session.code, token: session.token, name: $('nameInput').value, avatar: $('avatarSelect').value }, res => {
      if (!res?.ok) return alert(res?.error);
      session.isOwner = res.isOwner;
      saveSession();
    });
  };

  $('spectateBtn').onclick = () => {
    socket.emit('join', { code: $('codeInput').value, name: $('nameInput').value, spectate: true }, res => {
      if (!res?.ok) return alert(res?.error);
      session = { code: res.code, token: null, isOwner: false, spectate: true };
    });
  };

  $('saveProfileBtn').onclick = () => {
    socket.emit('profile', { name: $('nameInput').value, avatar: $('avatarSelect').value, bio: $('bioInput').value }, res => {
      if (!res?.ok) alert(res?.error);
      else sfx(660, 0.06);
    });
  };

  $('fillBotsBtn').onclick = () => socket.emit('fillBots', {}, res => { if (!res?.ok) alert(res?.error); });
  $('startRoundBtn').onclick = () => socket.emit('next', {}, res => { if (!res?.ok) alert(res?.error); });
  $('nextRoundBtn').onclick = () => socket.emit('next', {}, res => { if (!res?.ok) alert(res?.error); });
  $('spinBtn').onclick = () => { sfx(520, 0.06); act('spin'); };
  $('vowelModeBtn').onclick = () => { buyVowelMode = !buyVowelMode; if (latestState) render(latestState); };
  $('takePrizeBtn').onclick = () => act('prize', 'take');
  $('playPrizeBtn').onclick = () => act('prize', 'play');
  $('solveBtn').onclick = () => {
    const ans = prompt('Cavabı daxil edin:');
    if (ans) act(latestState?.phase === 'superSolve' ? 'superSolve' : 'solve', ans);
  };

  $('chatForm').onsubmit = e => {
    e.preventDefault();
    const text = $('chatInput').value.trim();
    if (!text) return;
    socket.emit('chat', { text }, res => {
      if (!res?.ok) alert(res?.error);
      else $('chatInput').value = '';
    });
  };

  socket.on('state', render);
  socket.on('chat', m => {
    const div = document.createElement('div');
    div.className = 'msg';
    div.innerHTML = `<strong>${m.name}:</strong> ${m.text}`;
    $('chatLog').appendChild(div);
    $('chatLog').scrollTop = $('chatLog').scrollHeight;
  });
})();
