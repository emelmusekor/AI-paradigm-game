// 놀이 규칙과 컴퓨터의 판단. 화면과 상관없는 함수만 있다. 화면은 game.js가 hooks로 알림을 받아 그린다.
const ORDER = ['abstraction', 'automation', 'intelligence', 'autonomy'], CPU_NAMES = ['튜링', '노이만', '섀넌'], COLORS = ['#f6c14b', '#67d5c2', '#ff6f61', '#7ec8ff'], HAND_SIZE = 6, TABLE_SIZE = 6;
let state, selectedCardId = null, pendingHumanItem = null, loose = 0;
const hooks = {render() {}, claimed() {}};
const uid = p => p + '-' + Math.random().toString(36).slice(2, 9) + '-' + Date.now().toString(36).slice(-4);
const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const playerById = id => state.players.find(p => p.id === id), cardLabel = c => `${PARADIGMS[c.paradigm].label} ${c.number}`;
const log = (kind, msg) => { if (kind === 'refill') return; state.log.push({round: state.round, kind, msg}); state.log = state.log.slice(-8); };

function createCardDeck() { const cards = []; for (let number = 1; number <= 12; number++) for (const paradigm of ORDER) cards.push({id: uid('card'), paradigm, number}); return shuffle(cards); }
function createEventInstance(def) { return {instanceId: uid('event-' + def.id), definition: def, slots: def.requirements.map((p, i) => ({id: uid(def.id + '-' + p + '-' + i), paradigm: p, occupantPlayerId: null, placedRound: null})), claimedByPlayerId: null, lastFilledByPlayerId: null}; }
function drawOne() { return state.drawPile.shift() || null; }
function refillTable() { while (state.tableEvents.length < TABLE_SIZE && state.eventDeck.length) state.tableEvents.push(createEventInstance(state.eventDeck.shift())); }
function removeSelectedCard(player, cardId, replenish) { const idx = player.hand.findIndex(c => c.id === cardId); if (idx < 0) return false; const [card] = player.hand.splice(idx, 1); state.discardPile.push(card); if (replenish) { const next = drawOne(); if (next) player.hand.push(next); } player.selectedCardId = null; return true; }

function newGame(target) {
  const drawPile = createCardDeck(), players = [{id: 'human', name: '나', kind: 'human', color: COLORS[0], score: 0, hand: [], selectedCardId: null, completedEventIds: []}, ...CPU_NAMES.map((name, i) => ({id: 'cpu-' + (i + 1), name, kind: 'computer', color: COLORS[i + 1], score: 0, hand: [], selectedCardId: null, completedEventIds: []}))];
  for (const p of players) p.hand = drawPile.splice(0, HAND_SIZE);
  const defs = shuffle(EVENT_DEFINITIONS);
  state = {phase: 'selection', round: 1, targetScore: target, players, drawPile, discardPile: [], tableEvents: defs.slice(0, TABLE_SIZE).map(createEventInstance), eventDeck: defs.slice(TABLE_SIZE), claimedEvents: [], resolutionQueue: [], activeTurnIndex: 0, log: [], winnerIds: []};
  selectedCardId = null; pendingHumanItem = null;
  for (const cpu of state.players.filter(p => p.kind === 'computer')) cpu.selectedCardId = pickCpuCard(cpu);
  log('system', `게임을 시작한다. 1인 + 컴퓨터 3명이 ${target}점을 먼저 노린다.`);
}

function legalPlacements(playerId, cardId) {
  const player = playerById(playerId); if (!player) return [];
  const card = player.hand.find(c => c.id === cardId); if (!card) return [];
  const out = [];
  for (const event of state.tableEvents) for (const slot of event.slots) if (slot.paradigm === card.paradigm && !slot.occupantPlayerId) out.push({eventId: event.instanceId, slotId: slot.id, eventName: event.definition.name, eventScore: event.definition.score, paradigm: slot.paradigm});
  return out;
}
// 마지막 칸을 채운 사람이 점수를 모두 가져간다.
function contributionWinner(event, lastPlayerId) { return lastPlayerId; }

function scorePlacement(playerId, placement) {
  const event = state.tableEvents.find(e => e.instanceId === placement.eventId); if (!event) return -100;
  const slots = event.slots.map(s => s.id === placement.slotId ? {...s, occupantPlayerId: playerId} : s), counts = new Map();
  for (const s of slots) if (s.occupantPlayerId) counts.set(s.occupantPlayerId, (counts.get(s.occupantPlayerId) || 0) + 1);
  const filled = slots.filter(s => s.occupantPlayerId).length, total = slots.length, mine = counts.get(playerId) || 0;
  let value = event.definition.score * (.12 + mine / Math.max(1, total));
  if (filled === total) { value += event.definition.score * 14; }
  else { const remaining = total - filled; if (remaining === 1) value -= event.definition.score * .7; if (mine > 0) value += event.definition.score * .35; }
  return value;
}
function bestPlacement(playerId, cardId) { const opts = legalPlacements(playerId, cardId); if (!opts.length) return null; return opts.map(option => ({option, score: scorePlacement(playerId, option)})).sort((a, b) => b.score - a.score)[0].option; }
function chooseCpuCard(cpu) {
  if (!cpu.hand.length) return null;
  const scored = cpu.hand.map(card => { const opts = legalPlacements(cpu.id, card.id), best = opts.length ? Math.max(...opts.map(o => scorePlacement(cpu.id, o))) : -2; return {card, score: best + opts.length * .8 + (3 - PARADIGMS[card.paradigm].order) * .45 + (best > 40 ? (13 - card.number) * 8 : card.number * .3) + Math.random() * .2}; })
    .sort((a, b) => b.score - a.score || a.card.number - b.card.number || PARADIGMS[a.card.paradigm].order - PARADIGMS[b.card.paradigm].order);
  const top = scored.slice(0, Math.min(3, scored.length)); const r = Math.random();
  return (top[r < .45 ? 0 : r < .78 ? 1 : 2] || top[0]).card.id;
}
// 첫 판에서만 loose가 0보다 크다. 그 비율만큼 컴퓨터가 아무 카드나 낸다.
function pickCpuCard(cpu) { if (loose && cpu.hand.length && Math.random() < loose) return cpu.hand[Math.floor(Math.random() * cpu.hand.length)].id; return chooseCpuCard(cpu); }

function confirmSelection() {
  if (state.phase !== 'selection') return;
  const human = playerById('human'), card = human.hand.find(c => c.id === selectedCardId); if (!card && human.hand.length) return;
  human.selectedCardId = card ? card.id : null;
  for (const cpu of state.players.filter(p => p.kind === 'computer')) cpu.selectedCardId = pickCpuCard(cpu);
  state.resolutionQueue = state.players.map((p, seatIndex) => { const card = p.hand.find(c => c.id === p.selectedCardId); return card ? {playerId: p.id, playerName: p.name, cardId: card.id, number: card.number, paradigm: card.paradigm, seatIndex, currentScore: p.score} : null; }).filter(Boolean)
    .sort((a, b) => a.number - b.number || PARADIGMS[a.paradigm].order - PARADIGMS[b.paradigm].order || a.currentScore - b.currentScore || a.seatIndex - b.seatIndex);
  state.phase = 'resolution'; state.activeTurnIndex = 0; pendingHumanItem = null; selectedCardId = null;
  if (card) log('selection', `당신은 ${cardLabel(card)} 카드를 선택했다.`);
  log('system', '모든 카드가 공개되었다. 번호 오름차순, 같은 번호는 추상화-자동화-지능화-자율화 순서로 처리한다.');
  hooks.render();
}

// 차례 하나를 처리한다. 사람 차례이고 놓을 칸이 있으면 pendingHumanItem만 정하고 기다린다.
function advanceResolution() {
  if (state.phase !== 'resolution') return hooks.render();
  if (state.activeTurnIndex >= state.resolutionQueue.length) { startNextRound(); return; }
  const item = state.resolutionQueue[state.activeTurnIndex], player = playerById(item.playerId);
  if (!player) { state.activeTurnIndex++; hooks.render(); return; }
  const card = player.hand.find(c => c.id === item.cardId);
  if (!card) { state.activeTurnIndex++; hooks.render(); return; }
  const legal = legalPlacements(player.id, card.id);
  if (player.kind === 'human') {
    if (!legal.length) { removeSelectedCard(player, card.id, false); log('system', `당신은 놓을 곳이 없어 ${cardLabel(card)} 카드가 소진되었다.`); state.activeTurnIndex++; hooks.render(); return; }
    pendingHumanItem = item; hooks.render(); return;
  }
  pendingHumanItem = null;
  if (!legal.length) { removeSelectedCard(player, card.id, false); log('system', `${player.name}은 놓을 곳이 없어 ${cardLabel(card)} 카드가 소진되었다.`); state.activeTurnIndex++; hooks.render(); return; }
  placeMarker(player.id, card.id, bestPlacement(player.id, card.id)); state.activeTurnIndex++; hooks.render();
}
function placeHuman(eventId, slotId) {
  if (!pendingHumanItem || state.phase !== 'resolution') return false;
  const item = pendingHumanItem, legal = legalPlacements(item.playerId, item.cardId).some(p => p.eventId === eventId && p.slotId === slotId); if (!legal) return false;
  placeMarker(item.playerId, item.cardId, {eventId, slotId}); pendingHumanItem = null; state.activeTurnIndex++; hooks.render(); return true;
}
function placeMarker(playerId, cardId, placement) {
  const player = playerById(playerId), card = player?.hand.find(c => c.id === cardId), event = state.tableEvents.find(e => e.instanceId === placement.eventId), slot = event?.slots.find(s => s.id === placement.slotId);
  if (!player || !card || !event || !slot || slot.occupantPlayerId) return;
  slot.occupantPlayerId = playerId; slot.placedRound = state.round; event.lastFilledByPlayerId = playerId;
  const actor = player.kind === 'human' ? '당신' : player.name;
  log('placement', `${actor}: ${cardLabel(card)} 카드를 ${event.definition.name} 시트의 ${PARADIGMS[slot.paradigm].label} 칸에 놓았다.`);
  if (event.slots.every(s => s.occupantPlayerId)) {
    const winnerId = contributionWinner(event, playerId), winner = playerById(winnerId), winnerName = winner.kind === 'human' ? '당신' : winner.name;
    winner.score += event.definition.score; winner.completedEventIds.push(event.instanceId); event.claimedByPlayerId = winnerId;
    state.claimedEvents.unshift(event); state.tableEvents = state.tableEvents.filter(e => e.instanceId !== event.instanceId);
    log('completion', `완성: ${event.definition.name} 시트 · ${winnerName} +${event.definition.score}점`); hooks.claimed(event, winner); refillTable();
  }
  removeSelectedCard(player, cardId, true); log('refill', '');
  const top = Math.max(...state.players.map(p => p.score));
  if (top >= state.targetScore) { state.phase = 'finished'; state.winnerIds = state.players.filter(p => p.score === top).map(p => p.id); log('finish', state.winnerIds.length === 1 ? `최종 승리: ${playerById(state.winnerIds[0]).name}` : `공동 승리: ${state.winnerIds.map(id => playerById(id).name).join(', ')}`); }
}
function startNextRound() {
  if (!state.players.some(p => p.hand.length)) { const top = Math.max(...state.players.map(p => p.score)); state.phase = 'finished'; state.winnerIds = state.players.filter(p => p.score === top).map(p => p.id); log('finish', '더 이상 처리할 카드가 없어 게임을 종료한다.'); return hooks.render(); }
  state.round++; state.phase = 'selection'; state.resolutionQueue = []; state.activeTurnIndex = 0; selectedCardId = null; pendingHumanItem = null;
  for (const p of state.players) p.selectedCardId = null;
  for (const cpu of state.players.filter(p => p.kind === 'computer')) cpu.selectedCardId = pickCpuCard(cpu);
  log('system', `${state.round}라운드를 준비한다.`); hooks.render();
  if (!playerById('human').hand.length) log('system', '손패가 비어 컴퓨터끼리 이어 간다.');
}
