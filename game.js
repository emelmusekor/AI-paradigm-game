// 화면과 진행. 규칙은 logic.js, 사건 글은 data.js, 그림은 pictures.js에 있다.
(() => {
  const $ = s => document.querySelector(s), K = p => PARADIGMS[p].k, DEF = Object.fromEntries(EVENT_DEFINITIONS.map(d => [d.id, d]));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, small = matchMedia('(max-width:599px),(max-width:760px) and (orientation:landscape)');
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const keep = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  // 새로 더한 저장: 모은 우표, 마지막에 고른 목표 점수, 첫 판인지
  const book = Object.assign({got: {}, target: 16, easy: 0, taught: 0}, read('ai-paradigm:book'));
  const saveBook = () => keep('ai-paradigm:book', book);

  let run = 0, cells = [], hold = null, open = false, turn = null, fresh = null, shown = {}, added = '', slotPick = null, stageDone = null, back = null, coach = 0, said = 0;
  const wait = ms => new Promise(r => setTimeout(r, calm ? ms * .6 : ms));
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1); const e = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 > 0 : /[13678lmnrLMNR]$/.test(w); return w + (e ? a : b); };
  const nameOf = p => p.kind === 'human' ? '나' : p.name;
  const eventBy = id => state.tableEvents.find(e => e.instanceId === id) || state.claimedEvents.find(e => e.instanceId === id);
  const left = e => e.slots.filter(s => !s.occupantPlayerId);
  const last = (e, s) => left(e).length === 1 && left(e)[0].id === s.id;
  const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; return true; } return false; };
  const tell = html => put($('#say'), `<span>${html}</span>`);
  const chip = p => `<b class="chip ${K(p)}">${ART.sym(K(p))}${PARADIGMS[p].label}</b>`;
  const cardHTML = (c, tag = '', attr = '') => `<${attr ? 'button type="button"' : 'span'} class="cd ${K(c.paradigm)}" ${attr}><span class="no big">${c.number}</span><span class="lb">${PARADIGMS[c.paradigm].label}</span>${ART.sym(K(c.paradigm))}${tag}</${attr ? 'button' : 'span'}>`;

  /* ── 그리기 ── */
  function syncCells() {
    const ids = state.tableEvents.map(e => e.instanceId), news = ids.filter(id => !cells.includes(id));
    for (let i = 0; i < TABLE_SIZE; i++) if (!cells[i] || !ids.includes(cells[i])) { cells[i] = news.shift() || null; added = cells[i]; }
  }
  function capHTML(d) { return `<div class="cap"><div><span class="yr">${d.year}</span><span class="nm big">${d.name}</span></div><span class="vl big">${d.score}<small>점</small></span></div>`; }
  function stampHTML(e, can, picked) {
    const d = DEF[e.definition.id] || e.definition, on = e.slots.filter(s => s.occupantPlayerId).map(s => K(s.paradigm)).join('');
    const slots = e.slots.map(s => {
      const P = PARADIGMS[s.paradigm], who = s.occupantPlayerId && playerById(s.occupantPlayerId), ok = can.has(s.id), end = last(e, s), hit = picked === s.paradigm && !who;
      const txt = who ? `<span class="face-in">${ART.face(who.id)}</span>` : (ok || hit) && end ? `<span class="plus big">+${d.score}점</span>` : `${ART.sym(P.k)}<span>${P.label}</span>`;
      const label = who ? `${P.label} 칸, ${nameOf(who)}` : `${d.name} ${P.label} 빈칸${end ? `, 채우면 ${d.score}점` : ''}`;
      return ok ? `<button type="button" class="slot ${P.k} ok${end ? ' end' : ''}" data-ev="${e.instanceId}" data-sl="${s.id}" aria-label="${label}">${txt}</button>` : `<span class="slot ${P.k}${who ? ' full' : ''}${hit ? ' could' : ''}${fresh === s.id ? ' pop' : ''}" role="img" aria-label="${label}">${txt}</span>`;
    }).join('');
    const now = fresh && e.slots.find(s => s.id === fresh);
    return `<button type="button" class="art" data-more="${d.id}" aria-label="${d.year}년 ${d.name} 설명 보기">${ART.pic(d.id, on, now ? K(now.paradigm) : '')}</button>${capHTML(d)}<div class="slots">${slots}</div>`;
  }
  function paint() {
    if (!hold) syncCells();
    const me = playerById('human'), pend = pendingHumanItem, can = new Set(pend ? legalPlacements(pend.playerId, pend.cardId).map(p => p.slotId) : []);
    const sel = state.phase === 'selection' ? me.hand.find(c => c.id === selectedCardId) : null, box = $('#cells');
    while (box.children.length < TABLE_SIZE) box.append(document.createElement('article'));
    cells.forEach((id, i) => {
      const c = box.children[i], e = id && eventBy(id);
      if (!e || hold?.gone === id) { c.className = 'hole'; put(c, ''); return; }
      const has = e.slots.some(s => can.has(s.id));
      c.className = 'st' + (has ? ' has' : '') + (added === id && state.round + state.claimedEvents.length > 1 ? ' in' : ''); c.dataset.id = id;
      put(c, stampHTML(e, can, sel?.paradigm));
    });
    box.classList.toggle('pick', !!pend); box.classList.toggle('lead', coach === 1 && !!box.querySelector('.slot.end')); $('#hand').classList.toggle('rest', state.phase === 'resolution'); $('#app').classList.toggle('done', state.phase === 'finished'); added = '';
    // 네 사람
    put($('#pls'), state.players.map(p => {
      const q = state.resolutionQueue.findIndex(x => x.playerId === p.id), item = state.resolutionQueue[q], used = q < state.activeTurnIndex, sc = shown[p.id] ?? p.score;
      let pc = '';
      if (state.phase === 'resolution' && item && !used) pc = open || p.kind === 'human' ? cardHTML(item) : '<span class="cd back"></span>';
      else if (state.phase === 'selection' && p.kind !== 'human' && p.hand.length) pc = '<span class="cd back"></span>';
      return `<div class="pl${turn === p.id ? ' on' : ''}" data-p="${p.id}"><span class="fc">${ART.face(p.id)}</span><div class="who">${nameOf(p)}<span class="sc big">${sc}<small>점</small></span></div><div class="pc">${pc}</div><div class="dots" role="img" aria-label="${state.targetScore}점 가운데 ${sc}점">${Array.from({length: state.targetScore}, (_, i) => `<i${i < sc ? ' class="y"' : ''}></i>`).join('')}</div></div>`;
    }).join(''));
    // 내 카드
    const choose = state.phase === 'selection';
    put($('#hand'), me.hand.map(c => {
      if (!choose && state.resolutionQueue.some(x => x.cardId === c.id)) return '<span class="gap"></span>';
      const pts = Math.max(0, ...state.tableEvents.filter(e => left(e).length === 1 && left(e)[0].paradigm === c.paradigm).map(e => e.definition.score));
      const tag = choose && pts ? `<span class="tag big">+${pts}</span>` : '', P = PARADIGMS[c.paradigm];
      return cardHTML(c, tag, `data-card="${c.id}" aria-pressed="${selectedCardId === c.id}" aria-label="${P.label} ${c.number}${tag ? `, 지금 놓으면 ${pts}점` : ''}"${choose ? '' : ' disabled'}`);
    }).join(''));
    const go = $('#go'); go.disabled = !(choose && sel); go.classList.toggle('hint', !!(choose && sel && coach === 1));
    if (coach === 1 && choose && !sel) { const h = coachCard(); h && document.querySelector(`[data-card="${h.id}"]`)?.classList.add('hint'); }
    put($('#goal'), `먼저 ${state.targetScore}점을 모으면 이겨요.`); $('#bookN').textContent = Object.keys(book.got).length;
    save();
  }
  function save() { keep('ai-paradigm:game', state.phase === 'finished' ? null : {state, selectedCardId}); }
  // 우표 구멍이 이웃과 맞도록 간격을 칸 크기에 맞춘다
  function holes(el, g = 16) { const r = el.getBoundingClientRect(); if (!r.width) return; el.style.setProperty('--dx', r.width / Math.round(r.width / g) + 'px'); el.style.setProperty('--dy', r.height / Math.round(r.height / g) + 'px'); }
  function fit() { const g = small.matches ? 13 : 16; for (const c of document.querySelectorAll('#cells .st')) holes(c, g); for (const c of document.querySelectorAll('#stage .lg')) holes(c, 18); for (const c of document.querySelectorAll('#stage .mini')) holes(c, 11); }

  /* ── 날아가기 ── */
  const rect = s => { const e = typeof s === 'string' ? document.querySelector(s) : s; return e && e.getBoundingClientRect(); };
  async function flyCard(item, from, to, ms, fade) {
    if (!from || !to || calm) return;
    const f = document.createElement('div'); f.className = 'fly'; f.innerHTML = cardHTML(item); document.body.append(f);
    const at = (r, k) => `translate(${r.left + r.width / 2 - 28}px,${r.top + r.height / 2 - 36}px) scale(${k})`, h = f.offsetHeight || 72;
    await f.animate([{transform: at(from, from.height / h)}, {transform: at({left: (from.left + to.left) / 2, top: Math.min(from.top, to.top) - 30, width: to.width, height: to.height}, 1.25), offset: .55}, {transform: at(to, fade ? .8 : Math.min(1, to.height / h * 1.1)), opacity: fade ? 0 : 1}], {duration: ms, easing: 'cubic-bezier(.4,.1,.3,1)'}).finished.catch(() => {});
    f.remove();
  }
  async function flipOpen() {
    const L = [...document.querySelectorAll('.pl .pc .back')];
    if (!calm) await Promise.all(L.map((b, i) => b.animate([{transform: 'scaleX(1)'}, {transform: 'scaleX(0)'}], {duration: 150, delay: i * 90, fill: 'forwards'}).finished));
    open = true; paint();
    if (!calm) await Promise.all(L.map((b, i) => document.querySelector(`.pl[data-p="cpu-${i + 1}"] .pc .cd`)?.animate([{transform: 'scaleX(0)'}, {transform: 'scaleX(1)'}], {duration: 170, easing: 'ease-out'}).finished));
  }

  /* ── 한 라운드 ── */
  async function play() {
    if (state.phase !== 'selection' || !selectedCardId) return;
    const me = ++run, id = selectedCardId, c = playerById('human').hand.find(x => x.id === id), from = rect(`[data-card="${id}"]`);
    hideStage(); open = false; turn = null; fresh = null; confirmSelection();
    tell(coach === 1 ? '네 사람의 카드가 열려요. 작은 수부터 놓아요.' : '작은 수부터 놓아요.');
    const mine = document.querySelector('.pl[data-p=human] .pc .cd'); if (mine) mine.style.visibility = 'hidden';
    await flyCard(c, from, rect('.pl[data-p=human] .pc'), 360); if (mine) mine.style.visibility = '';
    if (me !== run) return; await flipOpen(); await wait(coach ? 900 : 450); if (me === run) await resolve(me);
  }
  // 설명을 읽는 동안 멈춘다
  const quiet = async me => { while (!$('#stage').hidden && me === run) await wait(120); };
  async function resolve(me) {
    while (me === run && state.phase === 'resolution') {
      await quiet(me); if (me !== run) return;
      const item = state.resolutionQueue[state.activeTurnIndex];
      if (!item) { turn = null; advanceResolution(); break; }
      const p = playerById(item.playerId), legal = legalPlacements(p.id, item.cardId), spot = `.pl[data-p="${p.id}"] .pc`; turn = p.id; fresh = null; let pl;
      if (p.kind === 'human' && legal.length) {
        const lead = coach === 1 && state.activeTurnIndex === 0, win = legal.some(x => left(eventBy(x.eventId)).length === 1); advanceResolution();
        tell((lead ? `내 수가 ${item.number}${/[2459]$/.test(item.number) ? '라' : '이라'} 먼저 놓아요. ` : '내 차례예요. ') + (!win ? '빛나는 칸 하나를 누르세요.' : lead ? '점수가 적힌 칸을 누르세요.' : '점수가 적힌 칸을 채우면 우표를 가져와요.'));
        const el = document.querySelector('.slot.ok'), b = el && rect(el); if (b && (b.top < 0 || b.bottom > rect('#dock').top)) el.scrollIntoView({block: 'center', behavior: 'smooth'});
        pl = await new Promise(r => { slotPick = r; }); slotPick = null; if (me !== run) return;
      } else if (legal.length) { paint(); await wait(220); pl = bestPlacement(p.id, item.cardId); }
      else {
        paint(); tell(`${josa(nameOf(p), '은', '는')} 놓을 칸이 없어 카드 한 장을 잃었어요.`); await wait(300); const a = rect(spot);
        const el = document.querySelector(spot + ' .cd'); if (el) el.style.visibility = 'hidden';
        await flyCard(item, a, {left: a.left - 10, top: a.top + 60, width: a.width, height: a.height}, 480, true); if (me !== run) return; advanceResolution(); await wait(500); continue;
      }
      if (me !== run) return;
      const ev = eventBy(pl.eventId), d = DEF[ev.definition.id], S = `[data-id="${pl.eventId}"] .slot:nth-child(${ev.slots.findIndex(s => s.id === pl.slotId) + 1})`, a = rect(spot), cd = document.querySelector(spot + ' .cd');
      if (cd) cd.style.visibility = 'hidden';
      await flyCard(item, a, rect(S), 430); if (me !== run) return;
      fresh = pl.slotId;
      if (p.kind === 'human') placeHuman(pl.eventId, pl.slotId); else advanceResolution();
      if (p.kind === 'human') { tell(`${chip(item.paradigm)}${d.name}: ${d.why[item.paradigm]}`); said = state.round; }
      await wait(hold ? 620 : 640); if (me !== run) return;
      if (hold) { await quiet(me); if (me !== run) return; await claim(me); if (me !== run) return; }
      fresh = null;
    }
    if (me !== run) return;
    await quiet(me); if (me !== run) return;
    turn = null; if (state.phase === 'finished') return finish();
    begin(me);
  }
  // 우표가 뜯어져 가운데로 오고, 도장이 찍히고, 가져간 사람에게 날아간다
  async function claim(me) {
    const {event, winner} = hold, d = DEF[event.definition.id], mine = winner.kind === 'human', cell = document.querySelector(`[data-id="${event.instanceId}"]`), a = rect(cell);
    const isNew = mine && !book.got[d.id]; if (mine) { book.got[d.id] = (book.got[d.id] || 0) + 1; saveBook(); }
    const st = $('#stage'); hold.gone = event.instanceId; paint();
    showStage('show', `<div class="st lg"><div class="art">${ART.pic(d.id)}</div>${capHTML(d)}<p class="line">${d.summary}</p>${ART.mark(mine ? '나' : winner.name, d.score).replace('class="mark"', `class="mark${mine ? ' me' : ''}"`)}</div>${mine ? '<button type="button" class="go" data-next>이어서 하기</button>' : ''}`);
    const big = st.querySelector('.lg'), m = st.querySelector('.mark'), b = rect(big); m.style.visibility = 'hidden';
    if (!calm && a) await big.animate([{transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})`, transformOrigin: '0 0'}, {transform: 'none', transformOrigin: '0 0'}], {duration: 380, easing: 'cubic-bezier(.3,.9,.3,1)'}).finished;
    m.style.visibility = ''; m.classList.add('hit'); await wait(190); if (!calm) big.animate([{transform: 'scale(1)'}, {transform: 'scale(.97) rotate(-.6deg)'}, {transform: 'scale(1)'}], {duration: 160});
    said = 0; tell(mine ? `${d.name} 우표를 가져왔어요. ${d.score}점!${isNew ? ' 우표책에도 붙였어요.' : ''}` : `${josa(winner.name, '이', '가')} ${d.name} 우표를 가져갔어요.`);
    if (mine) $('#stage [data-next]').focus({preventScroll: true});
    await Promise.race([...(mine ? [] : [wait(2600)]), new Promise(r => { stageDone = r; })]); stageDone = null; if (me !== run) return;
    const to = rect(`.pl[data-p="${winner.id}"] .fc`), c = rect(big), nx = st.querySelector('.go'); if (nx) nx.style.visibility = 'hidden';
    if (!calm && to) { const k = to.width / c.width; await big.animate([{transform: 'none', transformOrigin: '0 0'}, {transform: `translate(${to.left - c.left}px,${to.top - c.top}px) scale(${k})`, transformOrigin: '0 0', opacity: .5}], {duration: 360, easing: 'cubic-bezier(.5,0,.8,.6)'}).finished; }
    if (me !== run) return; hideStage(); const was = winner.score - d.score; hold = null; fresh = null;
    for (let i = was + 1; i <= winner.score; i++) { shown[winner.id] = i; paint(); if (!calm) await wait(70); if (me !== run) return; }
    delete shown[winner.id]; paint(); fit(); await wait(250);
  }
  function begin(me) {
    open = false; fresh = null; if (coach && state.round > 1) { coach = Math.min(4, state.round); if (coach > 3) { coach = 0; book.taught = 1; saveBook(); } }
    paint(); fit();
    if (!playerById('human').hand.length) { tell('내 카드를 모두 썼어요. 컴퓨터끼리 이어서 놓아요.'); setTimeout(async () => { if (me !== run) return; const t = ++run; confirmSelection(); await flipOpen(); resolve(t); }, 1000); return; }
    if (!coach && said && said === state.round - 1) return;
    tell(coach === 1 ? '빛나는 카드를 눌러 보세요.' : coach === 2 ? '마지막 칸을 채운 사람이 점수를 모두 가져가요. 이번에는 카드를 직접 골라 보세요.' : coach === 3 ? '한 칸만 빈 우표는 다음에 놓는 사람이 가져가요. 점수가 붙은 카드가 있는지 보세요.' : '카드를 한 장 고르세요.');
  }
  function pickCard(id) {
    if (state.phase !== 'selection') return; selectedCardId = id; const c = playerById('human').hand.find(x => x.id === id); paint();
    const P = PARADIGMS[c.paradigm], L = legalPlacements('human', id), f = L.filter(x => left(eventBy(x.eventId)).length === 1).sort((a, b) => b.eventScore - a.eventScore)[0];
    if (coach === 1 && f) return tell(`${f.eventName} 우표의 마지막 칸이에요. 놓으면 ${f.eventScore}점! 내기를 누르세요.`);
    if (f) return tell(`${f.eventName} 우표의 마지막 칸이에요. ${c.number <= 4 ? '수가 작아서 먼저 놓기 좋아요.' : c.number >= 8 ? '수가 커서 다른 사람이 먼저 채울 수 있어요.' : `먼저 놓으면 ${f.eventScore}점이에요.`}`);
    tell(L.length ? `${P.label}: ${P.mean}. 놓을 수 있는 칸이 ${L.length}곳 있어요.` : `지금은 ${P.label} 빈칸이 없어요. 차례가 될 때까지 없으면 카드를 잃어요.`);
  }

  /* ── 펼치는 화면 ── */
  function showStage(cls, html) { const s = $('#stage'); s.className = cls; s.innerHTML = html; s.hidden = false; $('#sheet').classList.toggle('wideon', cls !== 'show'); $('#sheet').classList.toggle('dim', cls === 'show'); fit(); s.scrollTop = 0; }
  function hideStage() { const s = $('#stage'); if (s.hidden) return; s.hidden = true; s.innerHTML = ''; $('#sheet').classList.remove('wideon', 'dim'); fit(); }
  const busy = () => !!hold;
  const shut = () => { const b = back; back = null; if (b) b(); else hideStage(); };
  function more(id, ret) {
    if (busy()) return; const d = DEF[id]; back = ret || null;
    showStage('more', `<div class="st lg"><div class="art">${ART.pic(id)}</div>${capHTML(d)}</div><div class="side"><p class="line">${d.summary}</p><ul class="why">${d.requirements.map(r => `<li><b class="${K(r)}">${ART.sym(K(r))}${PARADIGMS[r].label}</b><span>${d.why[r]}</span></li>`).join('')}</ul><button type="button" class="go" data-shut>닫기</button></div>`);
    $('#stage [data-shut]').focus({preventScroll: true});
  }
  const mini = (d, got, extra = '', cls = '') => `<button type="button" class="st mini${got ? ' got' : ''}${cls}" data-more="${d.id}">${ART.pic(d.id, got ? 'amiu' : '')}${extra}<span class="yr">${d.year}</span><span class="nm big">${d.name}</span></button>`;
  function album() {
    if (busy()) return; back = null; const n = Object.keys(book.got).length, all = [...EVENT_DEFINITIONS].sort((a, b) => a.year - b.year);
    showStage('wide', `<div class="top"><h2 class="big">모은 우표 ${n} / ${all.length}</h2><button type="button" class="lite" data-shut>${state.phase === 'finished' ? '결과 보기' : '판으로'}</button></div><div class="years all">${all.map(d => mini(d, book.got[d.id])).join('')}</div>`);
  }
  function help() {
    if (busy()) return; back = null;
    showStage('', `<div class="side wider"><h2 class="big">놀이 방법</h2><ol class="rules"><li>카드를 한 장 고르고 내기를 눌러요. 네 사람의 카드가 한꺼번에 열려요.</li><li>작은 수부터 놓아요. 수가 같으면 추상화, 자동화, 지능화, 자율화 순서로 놓아요.</li><li>카드와 색이 같은 칸에 놓아요. 놓을 칸이 없으면 카드를 잃고 새 카드도 받지 못해요.</li><li>마지막 칸을 채운 사람이 우표와 점수를 모두 가져가요.</li><li>먼저 ${state.targetScore}점을 모으면 이겨요.</li></ol><button type="button" class="go" data-shut>닫기</button></div>`);
  }
  function choose() {
    if (busy()) return; back = null; const going = state.phase !== 'finished' && (state.round > 1 || state.phase === 'resolution');
    showStage('', `<div class="side"><h2 class="big">몇 점을 먼저 모을까요?</h2><div class="pickn">${[12, 16, 20, 24].map(n => `<button type="button" class="big" data-new="${n}" aria-pressed="${n === book.target}">${n}</button>`).join('')}</div><div class="row"><button type="button" class="lite" data-shut>${state.phase === 'finished' ? '결과 보기' : '하던 게임 하기'}</button>${going ? '<span>점수를 고르면 하던 게임은 지워져요.</span>' : ''}</div></div>`);
  }
  let record = null;
  function finish() {
    const won = state.winnerIds.includes('human'), rec = read('ai-paradigm:record') || {w: 0, l: 0}; won ? rec.w++ : rec.l++; keep('ai-paradigm:record', rec); record = rec;
    book.easy = 0; loose = 0; coach = 0; book.taught = 1; saveBook(); paint(); result();
  }
  function result() {
    back = null; const won = state.winnerIds.includes('human'), me = playerById('human'), names = state.winnerIds.map(id => playerById(id).name).join(', '), rank = 1 + state.players.filter(p => p.score > me.score).length;
    const list = [...state.claimedEvents].sort((a, b) => a.definition.year - b.definition.year), mine = list.filter(e => e.claimedByPlayerId === 'human').length, r = record || read('ai-paradigm:record') || {w: 0, l: 0};
    showStage('wide end', `<div class="top"><h2 class="big">${won ? (state.winnerIds.length > 1 ? '함께 1등이에요!' : '이겼어요!') : `${josa(names, '이', '가')} 먼저 ${state.targetScore}점을 모았어요.`}</h2></div><p class="rank"><span>나 ${me.score}점, ${rank}등</span><span>모은 우표 ${mine}장</span><span>지금까지 ${r.w}번 이기고 ${r.l}번 졌어요.</span></p><div class="years" style="--n:${list.length < 9 ? 4 : list.length < 16 ? 5 : 6}">${list.map(e => { const me = e.claimedByPlayerId === 'human', id = e.definition.id; return mini(DEF[id], true, `<span class="fc">${ART.face(e.claimedByPlayerId)}</span>`, (me && book.got[id] === 1 ? ' new' : '') + ' own'); }).join('')}</div>`);
    tell(won ? '그림을 누르면 그때 무슨 일이 있었는지 볼 수 있어요.' : `${hint()}`);
    put($('#hand'), ''); const go = $('#go'); go.disabled = false; go.textContent = '한 번 더'; go.focus({preventScroll: true});
  }
  const hint = () => '한 칸만 빈 우표를 만들면 다음 사람이 가져가요. 점수가 붙은 작은 수를 먼저 내 보세요.';

  /* ── 시작 ── */
  // 첫 판: 튜링 테스트 한 칸이 채워져 있고 나는 지능화 1을 들고 시작한다. 컴퓨터는 조금 느슨하게 둔다.
  function firstHand() {
    const def = DEF['turing-test'], i = state.tableEvents.findIndex(e => e.definition.id === def.id), at = i < 0 ? 0 : i;
    if (i < 0) { state.eventDeck = state.eventDeck.filter(d => d.id !== def.id); state.eventDeck.push(state.tableEvents[0].definition); state.tableEvents[0] = createEventInstance(def); }
    const e = state.tableEvents.splice(at, 1)[0]; state.tableEvents.unshift(e); e.slots[0].occupantPlayerId = 'cpu-1'; e.slots[0].placedRound = 0; e.lastFilledByPlayerId = 'cpu-1';
    const me = playerById('human'), want = c => c.paradigm === 'intelligence' && c.number === 1; if (me.hand.some(want)) return;
    for (const pile of [state.drawPile, ...state.players.slice(1).map(p => p.hand)]) { const k = pile.findIndex(want); if (k >= 0) { [me.hand[2], pile[k]] = [pile[k], me.hand[2]]; break; } }
    for (const cpu of state.players.slice(1)) cpu.selectedCardId = pickCpuCard(cpu);
  }
  const coachCard = () => playerById('human').hand.find(c => c.paradigm === 'intelligence' && c.number === 1);
  function start(target) {
    const me = ++run; slotPick = null; hold = null; shown = {}; cells = []; turn = null; open = false; stageDone = null; book.target = target;
    const rec = read('ai-paradigm:record') || {w: 0, l: 0}; book.easy = rec.w + rec.l === 0 ? 1 : 0; loose = book.easy ? .6 : 0; coach = !book.taught ? 1 : 0; said = 0; saveBook();
    newGame(target); if (coach) firstHand(); $('#go').textContent = '내기'; hideStage(); begin(me);
  }
  function resume() {
    const g = read('ai-paradigm:game'); if (!g || !g.state || !Array.isArray(g.state.players) || g.state.players.length !== 4 || !Array.isArray(g.state.tableEvents)) return false;
    state = g.state; selectedCardId = null; loose = book.easy ? .6 : 0; const me = ++run; coach = !book.taught && state.round === 1 && state.phase === 'selection' && coachCard() ? 1 : 0;
    if (state.phase === 'resolution') { open = true; paint(); fit(); resolve(me); } else begin(me); return true;
  }
  hooks.render = paint; hooks.claimed = (event, winner) => { hold = {event, winner}; shown[winner.id] = winner.score - event.definition.score; };

  document.addEventListener('click', ev => {
    const q = s => ev.target.closest(s); let t;
    if (hold) { if (q('#sheet')) stageDone?.(); return; }
    if ((t = q('[data-card]'))) return pickCard(t.dataset.card);
    if ((t = q('[data-sl]'))) return slotPick?.({eventId: t.dataset.ev, slotId: t.dataset.sl});
    if (q('[data-shut]')) return state.phase === 'finished' && !back ? result() : shut();
    if ((t = q('[data-new]'))) return start(+t.dataset.new);
    if ((t = q('[data-more]'))) { const wide = $('#stage').classList.contains('wide') && !$('#stage').hidden; return more(t.dataset.more, wide ? ($('#stage').classList.contains('end') ? result : album) : null); }
  });
  $('#go').addEventListener('click', () => state.phase === 'finished' ? start(book.target) : play());
  $('#bookBtn').addEventListener('click', album); $('#helpBtn').addEventListener('click', help); $('#newBtn').addEventListener('click', choose);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !hold && !$('#stage').hidden) state.phase === 'finished' && !back ? result() : shut(); });
  addEventListener('resize', fit); document.fonts?.ready.then(fit);

  if (!resume()) start([12, 16, 20, 24].includes(book.target) ? book.target : 16);
  try { localStorage.setItem('ai-paradigm:seen', '1'); } catch {}
  fit();
})();
