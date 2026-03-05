/**
 * Guest view — SignalR client + UI logic
 */
(function () {
  const COOKIE_ID_KEY = 'raffle_guest_id';
  const COOKIE_NAME_KEY = 'raffle_guest_name';

  let myGuestId = null;
  let connection = null;

  // ── Cookie helpers ──────────────────────────────────────────────────────────
  function getCookie(name) {
    const v = document.cookie.match('(?:^|; )' + name + '=([^;]*)');
    return v ? decodeURIComponent(v[1]) : null;
  }

  function setCookie(name, value, days = 365) {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
  }

  // ── Screen helpers ──────────────────────────────────────────────────────────
  function show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const el = document.getElementById(id);
    if (el) {
      el.classList.add('active');
      // force reflow so animation replays
      void el.offsetWidth;
    }
  }

  function showWinnerCelebration(winnerName, prizeName) {
    document.getElementById('winner-name-display').textContent = winnerName;
    document.getElementById('winner-prize-display').textContent = prizeName;
    const ws = document.getElementById('winner-screen');
    ws.classList.add('active');
    document.body.classList.add('winner-active');
    ConfettiCannon.fire();
  }

  function showWinnerBanner(winnerName, prizeName) {
    const banner = document.getElementById('winner-banner');
    banner.textContent = `🏆 ${winnerName} won ${prizeName}!`;
    banner.classList.add('show');
  }

  function hideWinnerBanner() {
    const banner = document.getElementById('winner-banner');
    banner.classList.remove('show');
  }

  function updateCount(count) {
    const el = document.getElementById('guest-count');
    if (el) el.textContent = count;
  }

  function updatePrizeName(name) {
    const el = document.getElementById('current-prize-name');
    if (!el) return;
    if (name) {
      el.textContent = name;
      el.classList.remove('waiting');
    } else {
      el.textContent = 'Waiting for next round…';
      el.classList.add('waiting');
    }
  }

  function showToast(msg, duration = 3000) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), duration);
  }

  // ── SignalR setup ───────────────────────────────────────────────────────────
  function buildConnection() {
    connection = new signalR.HubConnectionBuilder()
      .withUrl('/hub')
      .withAutomaticReconnect()
      .build();

    connection.on('StateSync', (state) => {
      myGuestId = state.guestId;
      updateCount(state.guestCount);
      updatePrizeName(state.currentPrizeName);

      if (state.currentWinnerId) {
        if (state.currentWinnerId === myGuestId) {
          showWinnerCelebration(state.currentWinnerName, state.currentPrizeName || 'the prize');
        } else {
          showWinnerBanner(state.currentWinnerName, state.currentPrizeName || 'the prize');
        }
      }

      show('waiting-screen');
    });

    connection.on('GuestJoined', (data) => {
      updateCount(data.count);
    });

    connection.on('GuestLeft', (data) => {
      updateCount(data.count);
    });

    connection.on('WinnerAnnounced', (data) => {
      hideWinnerBanner();
      if (data.winnerId === myGuestId) {
        showWinnerCelebration(data.winnerName, data.prizeName);
      } else {
        showWinnerBanner(data.winnerName, data.prizeName);
      }
    });

    connection.on('RoundStarted', (data) => {
      // Hide winner celebration/banner, reset for new round
      const ws = document.getElementById('winner-screen');
      ws.classList.remove('active');
      document.body.classList.remove('winner-active');
      ConfettiCannon.stop();
      hideWinnerBanner();
      updatePrizeName(data.prizeName);
    });

    connection.on('GameReset', () => {
      const ws = document.getElementById('winner-screen');
      ws.classList.remove('active');
      document.body.classList.remove('winner-active');
      ConfettiCannon.stop();
      hideWinnerBanner();
      updatePrizeName(null);
    });

    connection.on('Error', (msg) => {
      showToast(msg, 4000);
    });

    connection.onreconnecting(() => showToast('Reconnecting…'));
    connection.onreconnected(() => {
      showToast('Back online!');
      const savedId = getCookie(COOKIE_ID_KEY);
      const savedName = getCookie(COOKIE_NAME_KEY);
      if (savedId && savedName) {
        connection.invoke('JoinRaffle', savedName, savedId).catch(console.error);
      }
    });

    return connection;
  }

  // ── Join flow ───────────────────────────────────────────────────────────────
  async function joinRaffle(name) {
    let guestId = getCookie(COOKIE_ID_KEY);
    if (!guestId) {
      guestId = crypto.randomUUID();
      setCookie(COOKIE_ID_KEY, guestId);
    }
    setCookie(COOKIE_NAME_KEY, name);

    try {
      await connection.invoke('JoinRaffle', name, guestId);
    } catch (e) {
      showToast('Could not join. Please refresh.', 4000);
      console.error(e);
    }
  }

  // ── Init ────────────────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', async () => {
    const conn = buildConnection();

    try {
      await conn.start();
    } catch (e) {
      console.error('SignalR connection failed:', e);
      show('join-screen');
      showToast('Connection failed. Please refresh.', 5000);
      return;
    }

    const savedId = getCookie(COOKIE_ID_KEY);
    const savedName = getCookie(COOKIE_NAME_KEY);

    if (savedId && savedName) {
      // Auto-reconnect with cookie
      await joinRaffle(savedName);
    } else {
      show('join-screen');
    }

    // Join form submit
    const joinForm = document.getElementById('join-form');
    if (joinForm) {
      joinForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nameInput = document.getElementById('name-input');
        const name = nameInput.value.trim();
        if (!name) return;
        const btn = joinForm.querySelector('button');
        btn.disabled = true;
        await joinRaffle(name);
        btn.disabled = false;
      });
    }
  });
})();
