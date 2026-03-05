/**
 * Admin view — SignalR client + dashboard logic
 */
(function () {
  let connection = null;
  let prizes = [];
  let guests = [];
  let selectedPrizeId = null;

  // ── DOM refs ────────────────────────────────────────────────────────────────
  const loginPanel   = () => document.getElementById('login-panel');
  const adminWrap    = () => document.getElementById('admin-wrap');
  const loginError   = () => document.getElementById('login-error');
  const prizeListEl  = () => document.getElementById('prize-list');
  const guestListEl  = () => document.getElementById('guest-list');
  const countEl      = () => document.getElementById('admin-count');
  const eligibleEl   = () => document.getElementById('admin-eligible');
  const drawBtn      = () => document.getElementById('btn-draw');
  const currentPrizeNameEl = () => document.getElementById('admin-current-prize');
  const winnerDisplayEl    = () => document.getElementById('admin-winner-display');
  const winnerNameEl       = () => document.getElementById('admin-winner-name');

  // ── Toast ───────────────────────────────────────────────────────────────────
  function showToast(msg, duration = 3000) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), duration);
  }

  // ── Prize list render ───────────────────────────────────────────────────────
  function renderPrizes() {
    const el = prizeListEl();
    if (!el) return;

    if (prizes.length === 0) {
      el.innerHTML = '<p style="color:var(--text-muted);font-size:0.9rem;text-align:center;padding:16px">No prizes yet. Add one above.</p>';
      return;
    }

    el.innerHTML = '';
    prizes.forEach(p => {
      const item = document.createElement('div');
      item.className = 'prize-item' + (p.isUsed ? ' used' : '') + (p.id === selectedPrizeId ? ' selected' : '');
      item.innerHTML = `
        <span class="prize-item-name">${escHtml(p.name)}${p.isCurrent ? ' <span style="color:var(--primary);font-size:0.8em">▶ active</span>' : ''}</span>
        <div class="prize-actions">
          ${!p.isUsed ? `<button class="btn-icon" title="Select for round" data-select="${p.id}">▶</button>` : ''}
          <button class="btn-icon" title="Delete" data-delete="${p.id}">🗑</button>
        </div>`;

      if (!p.isUsed) {
        item.addEventListener('click', (e) => {
          if (e.target.closest('[data-delete]')) return;
          selectedPrizeId = p.id;
          renderPrizes();
        });
      }

      el.appendChild(item);
    });

    // Select buttons
    el.querySelectorAll('[data-select]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedPrizeId = btn.dataset.select;
        renderPrizes();
      });
    });

    // Delete buttons
    el.querySelectorAll('[data-delete]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        connection.invoke('AdminDeletePrize', btn.dataset.delete).catch(console.error);
      });
    });

    updateDrawBtn();
  }

  // ── Guest list render ───────────────────────────────────────────────────────
  function renderGuests(data) {
    if (data) {
      guests = data.guests || [];
      const c = countEl();
      const e = eligibleEl();
      if (c) c.textContent = data.count ?? 0;
      if (e) e.textContent = data.eligibleCount ?? 0;
    }

    const el = guestListEl();
    if (!el) return;

    if (guests.length === 0) {
      el.innerHTML = '<p style="color:var(--text-muted);font-size:0.9rem;text-align:center;padding:16px">No guests have joined yet.</p>';
      return;
    }

    el.innerHTML = '';
    // Sort: connected first, then alphabetical
    const sorted = [...guests].sort((a, b) => {
      if (a.isConnected !== b.isConnected) return b.isConnected - a.isConnected;
      return a.displayName.localeCompare(b.displayName);
    });

    sorted.forEach(g => {
      const item = document.createElement('div');
      item.className = 'guest-item';
      item.innerHTML = `
        <span class="guest-dot ${g.isConnected ? 'connected' : 'disconnected'}"></span>
        <span class="guest-name${g.hasWon ? ' won' : ''}">${escHtml(g.displayName)}</span>`;
      el.appendChild(item);
    });

    updateDrawBtn();
  }

  // ── State updates ───────────────────────────────────────────────────────────
  function updateDrawBtn() {
    const btn = drawBtn();
    if (!btn) return;
    const hasEligible = guests.some(g => g.isConnected && !g.hasWon);
    const hasPrize = selectedPrizeId && prizes.some(p => p.id === selectedPrizeId && !p.isUsed);
    btn.disabled = !hasEligible || !hasPrize;
  }

  function setCurrentPrize(name) {
    const el = currentPrizeNameEl();
    if (el) el.textContent = name || '—';
  }

  function showWinner(name) {
    const el = winnerDisplayEl();
    const n = winnerNameEl();
    if (el && n) {
      n.textContent = name;
      el.classList.add('show');
    }
  }

  function hideWinner() {
    const el = winnerDisplayEl();
    if (el) el.classList.remove('show');
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Modal ───────────────────────────────────────────────────────────────────
  function showModal(id) { document.getElementById(id)?.classList.add('active'); }
  function hideModal(id) { document.getElementById(id)?.classList.remove('active'); }

  // ── SignalR ─────────────────────────────────────────────────────────────────
  function buildConnection() {
    connection = new signalR.HubConnectionBuilder()
      .withUrl('/hub')
      .withAutomaticReconnect()
      .build();

    connection.on('AdminLoginSuccess', (snapshot) => {
      loginPanel().style.display = 'none';
      adminWrap().classList.add('active');

      prizes = snapshot.prizes || [];
      selectedPrizeId = snapshot.currentPrizeId || null;
      renderPrizes();
      renderGuests({ guests: snapshot.guests, count: snapshot.guestCount, eligibleCount: snapshot.eligibleCount });
      setCurrentPrize(snapshot.currentPrizeName);
      if (snapshot.currentWinnerName) showWinner(snapshot.currentWinnerName);
    });

    connection.on('AdminLoginFailed', () => {
      if (loginError()) loginError().textContent = 'Incorrect password. Try again.';
    });

    connection.on('AdminGuestUpdate', (data) => {
      renderGuests(data);
    });

    connection.on('PrizeListUpdated', (updatedPrizes) => {
      prizes = updatedPrizes;
      renderPrizes();
    });

    connection.on('WinnerAnnounced', (data) => {
      showWinner(data.winnerName);
      showToast(`🏆 ${data.winnerName} won ${data.prizeName}!`);
    });

    connection.on('RoundStarted', (data) => {
      hideWinner();
      setCurrentPrize(data.prizeName);
      selectedPrizeId = data.prizeId;
    });

    connection.on('GameReset', () => {
      hideWinner();
      setCurrentPrize(null);
      selectedPrizeId = null;
    });

    connection.on('GuestJoined', (data) => {
      // Count update only — AdminGuestUpdate handles full list
      const c = countEl();
      if (c) c.textContent = data.count ?? 0;
    });

    connection.on('GuestLeft', (data) => {
      const c = countEl();
      if (c) c.textContent = data.count ?? 0;
    });

    connection.on('Error', (msg) => showToast(msg, 4000));

    connection.onreconnecting(() => showToast('Reconnecting…'));
    connection.onreconnected(() => showToast('Back online!'));

    return connection;
  }

  // ── Init ────────────────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', async () => {
    buildConnection();

    try {
      await connection.start();
    } catch (e) {
      console.error('SignalR failed:', e);
      showToast('Connection failed. Refresh the page.', 5000);
    }

    // Login form
    document.getElementById('login-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (loginError()) loginError().textContent = '';
      const pw = document.getElementById('admin-password')?.value;
      connection.invoke('AdminLogin', pw).catch(console.error);
    });

    // Add prize
    document.getElementById('add-prize-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('new-prize-input');
      const name = inp?.value.trim();
      if (!name) return;
      connection.invoke('AdminAddPrize', name).catch(console.error);
      if (inp) inp.value = '';
    });

    // Draw winner
    document.getElementById('btn-draw')?.addEventListener('click', () => {
      if (!selectedPrizeId) { showToast('Select a prize first.'); return; }
      connection.invoke('AdminDrawWinner').catch(console.error);
    });

    // New Round
    document.getElementById('btn-new-round')?.addEventListener('click', () => {
      if (!selectedPrizeId) { showToast('Select a prize from the list first.'); return; }
      connection.invoke('AdminStartNewRound', selectedPrizeId).catch(console.error);
    });

    // Reset All — show confirmation modal
    document.getElementById('btn-reset')?.addEventListener('click', () => showModal('reset-modal'));
    document.getElementById('btn-reset-confirm')?.addEventListener('click', () => {
      connection.invoke('AdminCompleteReset').catch(console.error);
      hideModal('reset-modal');
    });
    document.getElementById('btn-reset-cancel')?.addEventListener('click', () => hideModal('reset-modal'));
  });
})();
