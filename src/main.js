import playersData from './data/players.json';
import { FORMATIONS, STRATEGIES, POSITION_SHORT } from './config/gameConfig.js';
import {
  calculateOverall,
  validateLineup,
  calculateTeamMetrics
} from './engine/ratingEngine.js';
import { simulateMatch } from './engine/simulationEngine.js';
import { renderLegendCard, renderCardModalContent } from './ui/cardRenderer.js';
import { MultiplayerManager, getSessionPlayerId } from './services/multiplayerService.js';
import { isSupabaseConfigured } from './services/supabaseClient.js';

// Mapa global de jogadores por ID
const ALL_PLAYERS = playersData.map(p => ({
  ...p,
  ovr: calculateOverall(p)
}));
const PLAYERS_MAP = new Map(ALL_PLAYERS.map(p => [p.id, p]));

// Estado da Aplicação
const state = {
  mode: 'solo', // 'solo' | 'multiplayer'
  nickname: localStorage.getItem('fl_nickname') || 'Técnico ' + Math.floor(10 + Math.random() * 89),
  formation: '4-3-3',
  strategy: 'balanced',
  slots: {}, // { GK: 'lev-yashin', ... }
  selectedSlotId: 'GK',
  isReady: false,
  matchPlaybackTimer: null,
  playbackSpeedMs: 650,
  currentMatchResult: null,
  currentEventIndex: 0
};

// Elementos DOM
const screens = {
  home: document.getElementById('screen-home'),
  collection: document.getElementById('screen-collection'),
  squad: document.getElementById('screen-squad'),
  match: document.getElementById('screen-match'),
  result: document.getElementById('screen-result')
};

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function navigateTo(screenName) {
  Object.values(screens).forEach(s => s.classList.add('hidden'));
  screens[screenName].classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Instância Multiplayer
const mp = new MultiplayerManager(PLAYERS_MAP, {
  onConnectionChange: (connected) => {
    const pill = document.getElementById('connection-indicator');
    if (connected) {
      pill.textContent = 'Supabase Realtime Conectado';
      pill.classList.add('online');
    } else {
      pill.textContent = isSupabaseConfigured ? 'Online Pronto' : 'Modo Local (Sem .env)';
      pill.classList.remove('online');
    }
  },
  onRoomUpdate: (room, role, presenceState) => {
    updateLobbyUI(room, role, presenceState);

    // Se a simulação ficou pronta no servidor, inicia reprodução sincronizada nos dois aparelhos!
    if (room.status === 'finished' && room.match_result) {
      if (!state.currentMatchResult || state.currentMatchResult.seed !== room.match_result.seed) {
        startMatchPlayback(room.match_result);
      }
    } else if (room.status === 'preparing' && state.currentMatchResult) {
      // Revanche iniciada
      state.currentMatchResult = null;
      state.isReady = false;
      renderSquadScreen();
      navigateTo('squad');
      showToast('Revanche iniciada! Ajustem suas escalações.', 'success');
    }
  }
});

// ==========================================
// INICIALIZAÇÃO E NAVEGAÇÃO
// ==========================================
function init() {
  const nickInput = document.getElementById('player-nickname');
  nickInput.value = state.nickname;
  nickInput.addEventListener('change', (e) => {
    state.nickname = e.target.value.trim() || 'Técnico';
    localStorage.setItem('fl_nickname', state.nickname);
  });

  const pill = document.getElementById('connection-indicator');
  pill.textContent = isSupabaseConfigured ? 'Supabase Configurado' : 'Modo Local (Sem .env)';

  document.getElementById('btn-home-logo').addEventListener('click', () => {
    if (state.mode === 'multiplayer') return;
    navigateTo('home');
  });

  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
  });

  // Botões da Tela Inicial
  document.getElementById('btn-open-collection').addEventListener('click', () => {
    renderCollection();
    navigateTo('collection');
  });

  document.getElementById('btn-solo-play').addEventListener('click', () => {
    state.mode = 'solo';
    state.isReady = false;
    state.currentMatchResult = null;
    document.getElementById('room-badge').classList.add('hidden');
    if (Object.keys(state.slots).length === 0) autoFillSquad();
    renderSquadScreen();
    navigateTo('squad');
  });

  document.getElementById('btn-create-room').addEventListener('click', async () => {
    try {
      const btn = document.getElementById('btn-create-room');
      btn.disabled = true;
      const room = await mp.createRoom(state.nickname);
      state.mode = 'multiplayer';
      state.isReady = false;
      state.currentMatchResult = null;
      if (Object.keys(state.slots).length === 0) autoFillSquad();
      updateLobbyUI(room, 'host', {});
      renderSquadScreen();
      navigateTo('squad');
      showToast(`Sala ${room.code} criada! Compartilhe o código com seu adversário.`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      document.getElementById('btn-create-room').disabled = false;
    }
  });

  document.getElementById('btn-join-room').addEventListener('click', async () => {
    const code = document.getElementById('input-room-code').value;
    try {
      const btn = document.getElementById('btn-join-room');
      btn.disabled = true;
      const room = await mp.joinRoom(code, state.nickname);
      state.mode = 'multiplayer';
      state.isReady = false;
      state.currentMatchResult = null;
      if (Object.keys(state.slots).length === 0) autoFillSquad();
      updateLobbyUI(room, mp.role, {});
      renderSquadScreen();
      navigateTo('squad');
      showToast(`Você entrou na sala ${room.code}!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      document.getElementById('btn-join-room').disabled = false;
    }
  });

  // Filtros da Coleção
  ['filter-position', 'filter-rarity', 'filter-sort'].forEach(id => {
    document.getElementById(id).addEventListener('change', renderCollection);
  });

  document.getElementById('close-card-modal').addEventListener('click', closeCardModal);

  // Controles da Tela de Montagem
  document.getElementById('select-formation').addEventListener('change', (e) => {
    if (state.isReady) return;
    changeFormation(e.target.value);
  });

  document.getElementById('select-strategy').addEventListener('change', (e) => {
    if (state.isReady) return;
    state.strategy = e.target.value;
    renderSquadScreen();
  });

  document.getElementById('btn-auto-fill').addEventListener('click', () => {
    if (state.isReady) return;
    autoFillSquad();
    renderSquadScreen();
  });

  document.getElementById('btn-clear-squad').addEventListener('click', () => {
    if (state.isReady) return;
    state.slots = {};
    renderSquadScreen();
  });

  ['bench-pos-filter', 'bench-search'].forEach(id => {
    document.getElementById(id).addEventListener('input', renderBenchList);
  });

  document.getElementById('btn-copy-code').addEventListener('click', () => {
    const code = document.getElementById('lobby-code-text').textContent;
    navigator.clipboard?.writeText(code);
    showToast(`Código ${code} copiado!`, 'success');
  });

  document.getElementById('btn-leave-room').addEventListener('click', async () => {
    await mp.leaveRoom();
    state.mode = 'solo';
    state.isReady = false;
    document.getElementById('room-badge').classList.add('hidden');
    navigateTo('home');
  });

  document.getElementById('btn-confirm-squad').addEventListener('click', handleConfirmSquad);

  // Controles de Velocidade da Partida
  document.querySelectorAll('.speed-btn[data-speed]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.speed-btn[data-speed]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.playbackSpeedMs = Number(btn.dataset.speed);
    });
  });

  document.getElementById('btn-skip-match').addEventListener('click', () => {
    if (!state.currentMatchResult) return;
    clearTimeout(state.matchPlaybackTimer);
    renderFullMatchInstant(state.currentMatchResult);
  });

  // Botões da Tela Final
  document.getElementById('btn-rematch').addEventListener('click', async () => {
    if (state.mode === 'multiplayer') {
      await mp.requestRematch();
    } else {
      state.isReady = false;
      state.currentMatchResult = null;
      renderSquadScreen();
      navigateTo('squad');
    }
  });

  document.getElementById('btn-back-menu').addEventListener('click', async () => {
    if (state.mode === 'multiplayer') {
      await mp.leaveRoom();
    }
    state.mode = 'solo';
    state.isReady = false;
    state.currentMatchResult = null;
    document.getElementById('room-badge').classList.add('hidden');
    navigateTo('home');
  });
}

// ==========================================
// TELA DE COLEÇÃO
// ==========================================
function renderCollection() {
  const posFilter = document.getElementById('filter-position').value;
  const rarFilter = document.getElementById('filter-rarity').value;
  const sortBy = document.getElementById('filter-sort').value;

  let filtered = ALL_PLAYERS.filter(p => {
    if (posFilter !== 'ALL' && p.position !== posFilter) return false;
    if (rarFilter !== 'ALL' && p.rarity !== rarFilter) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === 'ovr-desc') return b.ovr - a.ovr;
    if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
    if (sortBy === 'vel-desc') return (b.attributes.velocidade || 0) - (a.attributes.velocidade || 0);
    if (sortBy === 'fin-desc') return (b.attributes.finalizacao || 0) - (a.attributes.finalizacao || 0);
    if (sortBy === 'pas-desc') return (b.attributes.passe || 0) - (a.attributes.passe || 0);
    if (sortBy === 'def-desc') return (b.attributes.defesa || 0) - (a.attributes.defesa || 0);
    return 0;
  });

  const grid = document.getElementById('collection-grid');
  grid.innerHTML = '';
  filtered.forEach(player => {
    grid.appendChild(renderLegendCard(player, openCardModal));
  });
}

function openCardModal(player) {
  const modal = document.getElementById('card-modal');
  const body = document.getElementById('card-modal-body');
  body.innerHTML = '';
  body.appendChild(renderCardModalContent(player, closeCardModal));
  modal.classList.remove('hidden');
}

function closeCardModal() {
  document.getElementById('card-modal').classList.add('hidden');
}

// ==========================================
// TELA DE MONTAGEM DA EQUIPE
// ==========================================
function autoFillSquad(customSlotsTarget = null, avoidIds = new Set()) {
  const formation = FORMATIONS[state.formation];
  const slots = customSlotsTarget || {};
  const used = new Set(avoidIds);

  // Embaralha levemente jogadores de nível próximo para variedade
  const pool = [...ALL_PLAYERS].sort((a, b) => (b.ovr + Math.random() * 6) - (a.ovr + Math.random() * 6));

  for (const slot of formation.slots) {
    if (slots[slot.id] && !used.has(slots[slot.id])) {
      used.add(slots[slot.id]);
      continue;
    }

    // Procura primeiro jogador na posição exata
    let candidate = pool.find(p => !used.has(p.id) && p.position === slot.allowed[0]);
    if (!candidate) {
      candidate = pool.find(p => !used.has(p.id) && slot.allowed.includes(p.position));
    }
    if (!candidate && slot.id !== 'GK') {
      candidate = pool.find(p => !used.has(p.id) && p.position !== 'Goleiro');
    }

    if (candidate) {
      slots[slot.id] = candidate.id;
      used.add(candidate.id);
    }
  }

  if (!customSlotsTarget) {
    state.slots = slots;
  }
  return slots;
}

function changeFormation(newFormationKey) {
  const oldPlayers = Object.values(state.slots);
  state.formation = newFormationKey;
  state.slots = {};
  const newFormation = FORMATIONS[newFormationKey];
  state.selectedSlotId = newFormation.slots[0].id;

  // Reaproveita os jogadores já escolhidos nas vagas mais compatíveis
  const remaining = [...oldPlayers];
  for (const slot of newFormation.slots) {
    const idx = remaining.findIndex(pid => {
      const p = PLAYERS_MAP.get(pid);
      return p && slot.allowed.includes(p.position);
    });
    if (idx !== -1) {
      state.slots[slot.id] = remaining.splice(idx, 1)[0];
    }
  }

  for (const slot of newFormation.slots) {
    if (!state.slots[slot.id] && remaining.length > 0) {
      const idx = slot.id === 'GK'
        ? remaining.findIndex(pid => PLAYERS_MAP.get(pid)?.position === 'Goleiro')
        : remaining.findIndex(pid => PLAYERS_MAP.get(pid)?.position !== 'Goleiro');
      if (idx !== -1) {
        state.slots[slot.id] = remaining.splice(idx, 1)[0];
      }
    }
  }

  renderSquadScreen();
}

function updateLobbyUI(room, role, presenceState) {
  const roomBadge = document.getElementById('room-badge');
  roomBadge.classList.remove('hidden');
  roomBadge.querySelector('strong').textContent = room.code;

  document.getElementById('lobby-code-text').textContent = room.code;
  document.getElementById('btn-copy-code').classList.remove('hidden');

  document.getElementById('host-name-display').textContent =
    room.host_name + (role === 'host' ? ' (Você)' : '');
  document.getElementById('host-ready-badge').textContent =
    room.host_ready ? '✅ Escalado!' : 'Montando...';

  const guestName = room.guest_name
    ? room.guest_name + (role === 'guest' ? ' (Você)' : '')
    : 'Aguardando adversário...';
  document.getElementById('guest-name-display').textContent = guestName;

  const guestDot = document.querySelector('#guest-status-pill .dot');
  if (room.guest_session_id) {
    guestDot.classList.remove('waiting');
    guestDot.classList.add('online');
    document.getElementById('guest-ready-badge').textContent =
      room.guest_ready ? '✅ Escalado!' : 'Montando...';
  } else {
    guestDot.classList.remove('online');
    guestDot.classList.add('waiting');
    document.getElementById('guest-ready-badge').textContent = 'Aguardando';
  }
}

function renderSquadScreen() {
  if (state.mode === 'solo') {
    document.getElementById('lobby-code-text').textContent = 'TREINO SOLO';
    document.getElementById('btn-copy-code').classList.add('hidden');
    document.getElementById('host-name-display').textContent = state.nickname;
    document.getElementById('host-ready-badge').textContent = state.isReady ? '✅ Pronto' : 'Montando';
    document.getElementById('guest-name-display').textContent = 'Seleção Lendas CPU';
    document.getElementById('guest-ready-badge').textContent = '✅ Pronta';
  }

  document.getElementById('select-formation').value = state.formation;
  document.getElementById('select-strategy').value = state.strategy;

  const formation = FORMATIONS[state.formation];
  const slotsContainer = document.getElementById('pitch-slots-container');
  slotsContainer.innerHTML = '';

  formation.slots.forEach(slot => {
    const playerId = state.slots[slot.id];
    const player = playerId ? PLAYERS_MAP.get(playerId) : null;
    const isSelected = state.selectedSlotId === slot.id;
    const isOutOfPos = player && !slot.allowed.includes(player.position);

    const el = document.createElement('div');
    el.className = `pitch-slot ${player ? 'filled' : ''} ${isSelected ? 'selected' : ''} ${isOutOfPos ? 'out-of-pos' : ''}`;
    el.style.left = `${slot.x}%`;
    el.style.top = `${slot.y}%`;

    if (player) {
      const effOvr = calculateOverall(player, slot.allowed[0]);
      el.innerHTML = `
        <span class="slot-role">${slot.label}</span>
        <span class="slot-player-name">${player.shortName}</span>
        <span class="slot-ovr">${effOvr}</span>
      `;
    } else {
      el.innerHTML = `
        <span class="slot-role">${slot.label}</span>
        <span class="slot-player-name">+ Escalar</span>
      `;
    }

    el.addEventListener('click', () => {
      if (state.isReady) return;
      if (state.selectedSlotId === slot.id && player) {
        // Segundo clique remove o jogador da vaga
        delete state.slots[slot.id];
      } else {
        state.selectedSlotId = slot.id;
      }
      renderSquadScreen();
    });

    slotsContainer.appendChild(el);
  });

  // Atualiza métricas coletivas
  const metrics = calculateTeamMetrics(state.formation, state.strategy, state.slots, PLAYERS_MAP);
  document.getElementById('metric-ovr').textContent = metrics.ovr;
  document.getElementById('metric-att').textContent = metrics.attack;
  document.getElementById('metric-mid').textContent = metrics.midfield;
  document.getElementById('metric-def').textContent = metrics.defense;
  document.getElementById('metric-chem').textContent = `${metrics.chemistry}%`;

  // Validação
  const validation = validateLineup(state.formation, state.slots, PLAYERS_MAP);
  const banner = document.getElementById('squad-validation-msg');
  const confirmBtn = document.getElementById('btn-confirm-squad');

  if (validation.valid) {
    banner.className = 'validation-banner ok';
    banner.textContent = state.isReady
      ? 'Escalação confirmada! Aguardando o adversário confirmar...'
      : 'Escalação válida (11/11). Pronto para entrar em campo!';
    confirmBtn.disabled = false;
    confirmBtn.textContent = state.isReady
      ? '⏳ AGUARDANDO ADVERSÁRIO... (CLIQUE PARA EDITAR)'
      : '✅ CONFIRMAR ESCALAÇÃO E INICIAR';
  } else {
    banner.className = 'validation-banner warning';
    banner.textContent = validation.errors[0];
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'COMPLETE OS 11 TITULARES';
  }

  renderBenchList();
}

function renderBenchList() {
  const posFilter = document.getElementById('bench-pos-filter').value;
  const search = document.getElementById('bench-search').value.toLowerCase().trim();
  const usedIds = new Set(Object.values(state.slots));

  const formation = FORMATIONS[state.formation];
  const activeSlot = formation.slots.find(s => s.id === state.selectedSlotId) || formation.slots[0];
  document.getElementById('active-slot-hint').textContent = `Vaga selecionada: ${activeSlot.label} (${activeSlot.allowed.join(' / ')})`;

  const list = document.getElementById('bench-list');
  const container = document.getElementById('bench-cards-list');
  container.innerHTML = '';

  const sorted = [...ALL_PLAYERS].sort((a, b) => {
    const aFit = activeSlot.allowed.includes(a.position) ? 1 : 0;
    const bFit = activeSlot.allowed.includes(b.position) ? 1 : 0;
    if (aFit !== bFit) return bFit - aFit;
    return b.ovr - a.ovr;
  });

  sorted.forEach(player => {
    if (posFilter !== 'ALL' && player.position !== posFilter) return;
    if (search && !player.name.toLowerCase().includes(search)) return;

    const isInSquad = usedIds.has(player.id);
    const item = document.createElement('div');
    item.className = `bench-item ${isInSquad ? 'in-squad' : ''}`;

    item.innerHTML = `
      <div class="bench-item-left">
        <span class="bench-ovr">${player.ovr}</span>
        <div class="bench-info">
          <strong>${player.name}</strong>
          <small>${POSITION_SHORT[player.position]} • ${player.nationality} • ${player.rarity}</small>
        </div>
      </div>
      <button class="btn-xs" type="button">Detalhes</button>
    `;

    item.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      openCardModal(player);
    });

    item.addEventListener('click', () => {
      if (isInSquad || state.isReady) return;
      // Impede goleiro na linha e jogador de linha no gol
      if (activeSlot.id === 'GK' && player.position !== 'Goleiro') {
        showToast('A vaga de Goleiro só aceita Goleiros.', 'error');
        return;
      }
      if (activeSlot.id !== 'GK' && player.position === 'Goleiro') {
        showToast('Goleiros não podem ser escalados na linha.', 'error');
        return;
      }

      state.slots[activeSlot.id] = player.id;

      // Avança automaticamente para a próxima vaga vazia
      const nextEmpty = formation.slots.find(s => !state.slots[s.id]);
      if (nextEmpty) {
        state.selectedSlotId = nextEmpty.id;
      }
      renderSquadScreen();
    });

    container.appendChild(item);
  });
}

async function handleConfirmSquad() {
  const validation = validateLineup(state.formation, state.slots, PLAYERS_MAP);
  if (!validation.valid) {
    showToast(validation.errors[0], 'error');
    return;
  }

  if (state.mode === 'solo') {
    // Monta equipe adversária CPU equilibrada
    const cpuFormations = Object.keys(FORMATIONS);
    const cpuStrategies = Object.keys(STRATEGIES);
    const cpuFormation = cpuFormations[Math.floor(Math.random() * cpuFormations.length)];
    const cpuStrategy = cpuStrategies[Math.floor(Math.random() * cpuStrategies.length)];

    const cpuSlots = {};
    const cpuPool = [...ALL_PLAYERS].sort(() => Math.random() - 0.5);
    const cpuUsed = new Set();

    for (const slot of FORMATIONS[cpuFormation].slots) {
      let pick = cpuPool.find(p => !cpuUsed.has(p.id) && p.position === slot.allowed[0]);
      if (!pick) pick = cpuPool.find(p => !cpuUsed.has(p.id) && slot.allowed.includes(p.position));
      if (!pick && slot.id !== 'GK') pick = cpuPool.find(p => !cpuUsed.has(p.id) && p.position !== 'Goleiro');
      if (pick) {
        cpuSlots[slot.id] = pick.id;
        cpuUsed.add(pick.id);
      }
    }

    const result = simulateMatch(
      {
        homeTeam: {
          name: state.nickname,
          formation: state.formation,
          strategy: state.strategy,
          slots: state.slots
        },
        awayTeam: {
          name: 'Lendas All-Stars CPU',
          formation: cpuFormation,
          strategy: cpuStrategy,
          slots: cpuSlots
        }
      },
      PLAYERS_MAP
    );

    startMatchPlayback(result);
    return;
  }

  // Modo Multiplayer
  try {
    if (state.isReady) {
      state.isReady = false;
      await mp.unconfirmLineup();
      renderSquadScreen();
      return;
    }

    state.isReady = true;
    renderSquadScreen();
    await mp.confirmLineup({
      formation: state.formation,
      strategy: state.strategy,
      slots: state.slots
    });
  } catch (err) {
    state.isReady = false;
    renderSquadScreen();
    showToast(err.message, 'error');
  }
}

// ==========================================
// TELA DE SIMULAÇÃO AO VIVO & RESULTADO
// ==========================================
function startMatchPlayback(result) {
  clearTimeout(state.matchPlaybackTimer);
  state.currentMatchResult = result;
  state.currentEventIndex = 0;

  document.getElementById('match-home-name').textContent = result.homeTeam.name;
  document.getElementById('match-away-name').textContent = result.awayTeam.name;
  document.getElementById('match-home-tactic').textContent = `${result.homeTeam.formation} • ${result.homeTeam.strategy}`;
  document.getElementById('match-away-tactic').textContent = `${result.awayTeam.formation} • ${result.awayTeam.strategy}`;
  document.getElementById('match-seed-badge').textContent = `SEED: #${result.seed}`;

  document.getElementById('score-home').textContent = '0';
  document.getElementById('score-away').textContent = '0';
  document.getElementById('match-minute').textContent = "00'";
  document.getElementById('match-half-badge').textContent = '1º TEMPO';
  document.getElementById('match-timeline-list').innerHTML = '';
  document.getElementById('event-banner').textContent = 'Bola rolando no estádio Futebol Legends!';
  document.getElementById('ball-marker').style.left = '50%';
  document.getElementById('ball-marker').style.top = '50%';

  resetLiveStatsUI();
  navigateTo('match');

  // Reproduz minuto a minuto de 1 a 90 usando os eventos determinísticos do servidor
  let currentMinute = 0;
  const liveCounters = {
    homeGoals: 0,
    awayGoals: 0,
    homeShots: 0,
    awayShots: 0,
    homeOnTarget: 0,
    awayOnTarget: 0,
    homeCorners: 0,
    awayCorners: 0,
    homeFouls: 0,
    awayFouls: 0,
    homeSaves: 0,
    awaySaves: 0
  };

  const stepMinute = () => {
    currentMinute++;
    if (currentMinute > 90) {
      setTimeout(() => showFinalResult(result), 900);
      return;
    }

    document.getElementById('match-minute').textContent = `${String(currentMinute).padStart(2, '0')}'`;
    document.getElementById('match-half-badge').textContent = currentMinute <= 45 ? '1º TEMPO' : '2º TEMPO';

    // Interpola posse de bola gradualmente
    const progress = currentMinute / 90;
    const interpHomePoss = Math.round(50 + (result.stats.possession.home - 50) * progress);
    document.getElementById('stat-poss-home').textContent = `${interpHomePoss}%`;
    document.getElementById('stat-poss-away').textContent = `${100 - interpHomePoss}%`;
    document.getElementById('bar-poss').style.width = `${interpHomePoss}%`;

    const minuteEvents = result.events.filter(e => e.minute === currentMinute);
    minuteEvents.forEach(ev => {
      applyEventToLiveUI(ev, liveCounters);
    });

    state.matchPlaybackTimer = setTimeout(stepMinute, state.playbackSpeedMs);
  };

  state.matchPlaybackTimer = setTimeout(stepMinute, 400);
}

function resetLiveStatsUI() {
  document.getElementById('stat-poss-home').textContent = '50%';
  document.getElementById('stat-poss-away').textContent = '50%';
  document.getElementById('bar-poss').style.width = '50%';
  document.getElementById('stat-shots-home').textContent = '0 (0)';
  document.getElementById('stat-shots-away').textContent = '0 (0)';
  document.getElementById('stat-corners-home').textContent = '0';
  document.getElementById('stat-corners-away').textContent = '0';
  document.getElementById('stat-fouls-home').textContent = '0';
  document.getElementById('stat-fouls-away').textContent = '0';
  document.getElementById('stat-saves-home').textContent = '0';
  document.getElementById('stat-saves-away').textContent = '0';
}

function applyEventToLiveUI(ev, counters) {
  const ball = document.getElementById('ball-marker');
  ball.style.left = `${ev.ballX}%`;
  ball.style.top = `${ev.ballY}%`;
  document.getElementById('event-banner').textContent = `${ev.minute}' — ${ev.text}`;

  if (ev.type === 'goal') {
    if (ev.team === 'home') {
      counters.homeGoals++;
      counters.homeShots++;
      counters.homeOnTarget++;
    } else {
      counters.awayGoals++;
      counters.awayShots++;
      counters.awayOnTarget++;
    }
  } else if (ev.type === 'save' || ev.type === 'counter') {
    if (ev.team === 'home') {
      counters.homeSaves++;
      counters.awayShots++;
      counters.awayOnTarget++;
    } else {
      counters.awaySaves++;
      counters.homeShots++;
      counters.homeOnTarget++;
    }
  } else if (ev.type === 'corner') {
    if (ev.team === 'home') {
      counters.homeCorners++;
      counters.homeShots++;
      counters.homeOnTarget++;
      counters.awaySaves++;
    } else {
      counters.awayCorners++;
      counters.awayShots++;
      counters.awayOnTarget++;
      counters.homeSaves++;
    }
  } else if (ev.type === 'miss') {
    if (ev.team === 'home') counters.homeShots++;
    else counters.awayShots++;
  } else if (ev.type === 'foul') {
    if (ev.team === 'home') counters.homeFouls++;
    else counters.awayFouls++;
  }

  document.getElementById('score-home').textContent = counters.homeGoals;
  document.getElementById('score-away').textContent = counters.awayGoals;
  document.getElementById('stat-shots-home').textContent = `${counters.homeShots} (${counters.homeOnTarget})`;
  document.getElementById('stat-shots-away').textContent = `${counters.awayShots} (${counters.awayOnTarget})`;
  document.getElementById('stat-corners-home').textContent = counters.homeCorners;
  document.getElementById('stat-corners-away').textContent = counters.awayCorners;
  document.getElementById('stat-fouls-home').textContent = counters.homeFouls;
  document.getElementById('stat-fouls-away').textContent = counters.awayFouls;
  document.getElementById('stat-saves-home').textContent = counters.homeSaves;
  document.getElementById('stat-saves-away').textContent = counters.awaySaves;

  const list = document.getElementById('match-timeline-list');
  const item = document.createElement('div');
  const cls = ev.type === 'goal' ? 'goal' : (ev.type === 'save' || ev.type === 'counter' ? 'chance' : '');
  item.className = `timeline-item ${cls}`;
  item.innerHTML = `<span class="timeline-min">${ev.minute}'</span> ${ev.text}`;
  list.prepend(item);
}

function renderFullMatchInstant(result) {
  document.getElementById('match-minute').textContent = "90'";
  document.getElementById('score-home').textContent = result.score.home;
  document.getElementById('score-away').textContent = result.score.away;
  document.getElementById('stat-poss-home').textContent = `${result.stats.possession.home}%`;
  document.getElementById('stat-poss-away').textContent = `${result.stats.possession.away}%`;
  document.getElementById('bar-poss').style.width = `${result.stats.possession.home}%`;
  document.getElementById('stat-shots-home').textContent = `${result.stats.shots.home} (${result.stats.shotsOnTarget.home})`;
  document.getElementById('stat-shots-away').textContent = `${result.stats.shots.away} (${result.stats.shotsOnTarget.away})`;
  document.getElementById('stat-corners-home').textContent = result.stats.corners.home;
  document.getElementById('stat-corners-away').textContent = result.stats.corners.away;
  document.getElementById('stat-fouls-home').textContent = result.stats.fouls.home;
  document.getElementById('stat-fouls-away').textContent = result.stats.fouls.away;
  document.getElementById('stat-saves-home').textContent = result.stats.saves.home;
  document.getElementById('stat-saves-away').textContent = result.stats.saves.away;

  const list = document.getElementById('match-timeline-list');
  list.innerHTML = '';
  [...result.events].reverse().forEach(ev => {
    const item = document.createElement('div');
    const cls = ev.type === 'goal' ? 'goal' : (ev.type === 'save' || ev.type === 'counter' ? 'chance' : '');
    item.className = `timeline-item ${cls}`;
    item.innerHTML = `<span class="timeline-min">${ev.minute}'</span> ${ev.text}`;
    list.appendChild(item);
  });

  showFinalResult(result);
}

function showFinalResult(result) {
  document.getElementById('final-home-name').textContent = result.homeTeam.name;
  document.getElementById('final-away-name').textContent = result.awayTeam.name;
  document.getElementById('final-home-score').textContent = result.score.home;
  document.getElementById('final-away-score').textContent = result.score.away;

  let verdict = 'Empate equilibrado em um grande duelo tático!';
  if (result.score.home > result.score.away) {
    verdict = `Vitória de ${result.homeTeam.name}! (${result.homeTeam.formation} • ${result.homeTeam.strategy})`;
  } else if (result.score.away > result.score.home) {
    verdict = `Vitória de ${result.awayTeam.name}! (${result.awayTeam.formation} • ${result.awayTeam.strategy})`;
  }
  document.getElementById('final-verdict-text').textContent = verdict;

  // Carta do MVP
  const mvpSlot = document.getElementById('mvp-card-slot');
  mvpSlot.innerHTML = '';
  const mvpPlayer = PLAYERS_MAP.get(result.mvp.id);
  if (mvpPlayer) {
    mvpSlot.appendChild(renderLegendCard(mvpPlayer, openCardModal));
  }
  document.getElementById('mvp-stats-summary').textContent =
    `Nota ${result.mvp.rating.toFixed(1)} • ${result.mvp.goals} Gol(s) • ${result.mvp.assists} Assist. • ${result.mvp.saves} Defesa(s)`;

  // Tabela comparativa
  const statsTable = document.getElementById('final-stats-table');
  const rows = [
    ['Overall Coletivo', result.homeTeam.metrics.ovr, result.awayTeam.metrics.ovr],
    ['Entrosamento', `${result.homeTeam.metrics.chemistry}%`, `${result.awayTeam.metrics.chemistry}%`],
    ['Posse de Bola', `${result.stats.possession.home}%`, `${result.stats.possession.away}%`],
    ['Finalizações', result.stats.shots.home, result.stats.shots.away],
    ['Chutes no Alvo', result.stats.shotsOnTarget.home, result.stats.shotsOnTarget.away],
    ['Escanteios', result.stats.corners.home, result.stats.corners.away],
    ['Faltas', result.stats.fouls.home, result.stats.fouls.away],
    ['Defesas do Goleiro', result.stats.saves.home, result.stats.saves.away],
    ['Semente Auditável', `#${result.seed}`, `#${result.seed}`]
  ];

  statsTable.innerHTML = rows
    .map(
      ([label, h, a]) => `
      <div class="stat-row">
        <strong>${h}</strong>
        <div class="stat-bar-wrap"><label>${label}</label></div>
        <strong>${a}</strong>
      </div>`
    )
    .join('');

  // Melhores notas individuais
  const ratingsList = document.getElementById('player-ratings-list');
  ratingsList.innerHTML = result.playerRatings
    .slice(0, 8)
    .map(
      p => `
      <div class="rating-pill">
        <span>${p.name} (${p.team === 'home' ? 'Casa' : 'Fora'})</span>
        <strong>${p.rating.toFixed(1)}</strong>
      </div>`
    )
    .join('');

  navigateTo('result');
}

init();
