  // ---------- v101: estatística por período (Dia, Mês e Ano) ----------
  // Pedido do Miguel em 24/12/2026: "Quero que a estatística seja diária, mensal e anual" com horas estudadas,
  // número de questões realizadas, % de acertos e % de erros. Usa a coleção dias (feitas, certas, porBanco, uso).
  // Com um banco escolhido, questões e % seguem o banco; as horas são sempre o tempo total no app (não há tempo por banco).
  const PER = { modo: 'dia', ref: null };
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const fmtHoras = (s) => { s = Math.round(s || 0); if (s < 60) return s ? '< 1 min' : '0 min'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`; };
  const diasDoMes = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  function refPadrao(modo) { const h = hoje(); return modo === 'dia' ? h : modo === 'mes' ? h.slice(0, 7) : h.slice(0, 4); }
  function moverRef(modo, ref, n) {
    if (modo === 'dia') return addDias(ref, n);
    if (modo === 'mes') { const [y, m] = ref.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
    return String(Number(ref) + n);
  }
  function rotuloRef(modo, ref) {
    if (modo === 'ano') return ref;
    if (modo === 'mes') { const [y, m] = ref.split('-').map(Number); return `${MESES[m - 1]} de ${y}`; }
    const [y, m, d] = ref.split('-').map(Number);
    const sem = new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' });
    return (ref === hoje() ? 'Hoje, ' : sem + ', ') + `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  }
  // números de um dia (questões e acertos do banco escolhido, ou de todos; tempo sempre total)
  function numDia(d, bancoId = '*') {
    const x = S.dias.get(d) || {};
    let f = x.feitas || 0, c = x.certas || 0;
    if (bancoId !== '*') { const pb = (x.porBanco || {})[bancoId] || {}; f = pb.f || 0; c = pb.c || 0; }
    const pend = d === hoje() && typeof USO !== 'undefined' ? USO.pend : 0;
    return { f, c, uso: (x.uso || 0) + pend };
  }
  const somar = (xs) => xs.reduce((a, p) => ({ f: a.f + p.f, c: a.c + p.c, uso: a.uso + p.uso, ativos: a.ativos + (p.f || p.uso >= 60 ? 1 : 0) }), { f: 0, c: 0, uso: 0, ativos: 0 });
  // resumo do período + série para o gráfico (Dia: 7 dias até o dia; Mês: cada dia; Ano: cada mês)
  function resumoPeriodo(modo, ref, bancoId = '*') {
    let serie;
    if (modo === 'dia') serie = Array.from({ length: 7 }, (_, i) => { const d = addDias(ref, i - 6); return { chave: d, rot: d === hoje() ? 'hoje' : fmtCurto(d), ...numDia(d, bancoId) }; });
    else if (modo === 'mes') serie = Array.from({ length: diasDoMes(ref) }, (_, i) => { const d = `${ref}-${String(i + 1).padStart(2, '0')}`; return { chave: d, rot: String(i + 1), ...numDia(d, bancoId) }; });
    else serie = MESES.map((nome, i) => {
      const ym = `${ref}-${String(i + 1).padStart(2, '0')}`;
      const t = somar(Array.from({ length: diasDoMes(ym) }, (_, k) => numDia(`${ym}-${String(k + 1).padStart(2, '0')}`, bancoId)));
      return { chave: ym, rot: nome.slice(0, 3), f: t.f, c: t.c, uso: t.uso, ativos: t.ativos };
    });
    const tot = modo === 'dia' ? { ...numDia(ref, bancoId), ativos: 0 } : modo === 'mes' ? somar(serie) : serie.reduce((a, p) => ({ f: a.f + p.f, c: a.c + p.c, uso: a.uso + p.uso, ativos: a.ativos + p.ativos }), { f: 0, c: 0, uso: 0, ativos: 0 });
    const ac = tot.f ? pct(tot.c, tot.f) : null;
    return { ...tot, acertos: ac, erros: ac === null ? null : 100 - ac, serie };
  }
  function cardPeriodo() {
    if (!PER.ref) PER.ref = refPadrao(PER.modo);
    const bancoId = S.stBanco || '*';
    const r = resumoPeriodo(PER.modo, PER.ref, bancoId);
    const redesenhar = () => document.querySelector('#v-estatisticas .per-card')?.replaceWith(cardPeriodo());
    const trocar = (modo, ref) => { PER.modo = modo; PER.ref = ref || refPadrao(modo); redesenhar(); };
    const futuro = moverRef(PER.modo, PER.ref, 1) > refPadrao(PER.modo);
    const nomes = { dia: 'Dia', mes: 'Mês', ano: 'Ano' };
    const seg = el('div', { class: 'seg per-seg', role: 'group', 'aria-label': 'Período da estatística' },
      Object.entries(nomes).map(([m, t]) => el('button', { type: 'button', 'aria-pressed': String(PER.modo === m), 'data-modo': m, text: t, onclick: () => trocar(m) })));
    const nav = el('div', { class: 'per-nav' },
      el('button', { type: 'button', class: 'per-seta', 'aria-label': 'Período anterior', text: '‹', onclick: () => trocar(PER.modo, moverRef(PER.modo, PER.ref, -1)) }),
      el('b', { class: 'per-rot', text: rotuloRef(PER.modo, PER.ref) }),
      el('button', { type: 'button', class: 'per-seta', 'aria-label': 'Próximo período', text: '›', disabled: futuro, onclick: () => trocar(PER.modo, moverRef(PER.modo, PER.ref, 1)) }),
      PER.ref !== refPadrao(PER.modo) ? el('button', { type: 'button', class: 'chip per-atual', text: PER.modo === 'dia' ? 'Hoje' : PER.modo === 'mes' ? 'Este mês' : 'Este ano', onclick: () => trocar(PER.modo) }) : '');
    const kp = (v, label, sub, cls = '') => el('div', { class: 'kpi ' + cls }, el('span', { class: 'eyebrow', text: label }), el('span', { class: 'num', text: v }), el('span', { class: 'sub', text: sub }));
    const ondeTempo = bancoId === '*' ? 'Com o app aberto e em uso' : 'Tempo total no app';
    const media = PER.modo !== 'dia' && r.ativos ? ` · ${fmtHoras(r.uso / r.ativos)} por dia estudado` : '';
    const kpis = el('div', { class: 'kpis per-kpis' },
      kp(fmtHoras(r.uso), 'Horas estudadas', ondeTempo + media),
      kp(String(r.f), 'Questões realizadas', PER.modo === 'dia' ? (r.f === 1 ? 'questão neste dia' : 'questões neste dia') : `${r.ativos} ${r.ativos === 1 ? 'dia' : 'dias'} com estudo`),
      kp(r.acertos === null ? '–' : r.acertos + '%', '% Acertos', `${r.c} ${r.c === 1 ? 'certa' : 'certas'}`, 'per-ok'),
      kp(r.erros === null ? '–' : r.erros + '%', '% Erros', `${r.f - r.c} ${r.f - r.c === 1 ? 'errada' : 'erradas'}`, 'per-bad'));
    // gráfico: barra = questões (verde certas, vermelho erradas); toque num dia/mês abre o detalhe dele
    const mx = Math.max(5, ...r.serie.map((p) => p.f));
    const readout = el('p', { class: 'readout per-readout', 'aria-live': 'polite' });
    const legenda = () => (readout.textContent = PER.modo === 'dia' ? 'Últimos 7 dias até o dia escolhido. Toque num dia para ver o detalhe.' : PER.modo === 'mes' ? 'Cada barra é um dia do mês. Toque num dia para ver o detalhe.' : 'Cada barra é um mês. Toque num mês para ver o detalhe.');
    legenda();
    const desc = (p) => `${PER.modo === 'ano' ? MESES[Number(p.chave.slice(5)) - 1] : fmtCurto(p.chave)}: ${p.f} ${p.f === 1 ? 'questão' : 'questões'}${p.f ? `, ${pct(p.c, p.f)}% acertos e ${100 - pct(p.c, p.f)}% erros` : ''}, ${fmtHoras(p.uso)} de estudo`;
    const barras = el('div', { class: 'per-bars per-' + PER.modo, role: 'img', 'aria-label': 'Questões por ' + (PER.modo === 'ano' ? 'mês' : 'dia') + ', com certas e erradas' },
      r.serie.map((p) => {
        const alvo = PER.modo === 'ano' ? 'mes' : 'dia';
        const atual = PER.modo === 'dia' ? p.chave === PER.ref : false;
        const fut = PER.modo === 'ano' ? p.chave > hoje().slice(0, 7) : p.chave > hoje();
        const b = el('button', { type: 'button', class: 'per-b' + (atual ? ' atual' : '') + (fut ? ' fut' : ''), title: desc(p), 'aria-label': desc(p), disabled: fut,
          onclick: () => trocar(alvo, p.chave) },
          el('span', { class: 'per-v num', text: p.f ? String(p.f) : '' }),
          el('span', { class: 'per-col', style: `height:${Math.round((p.f / mx) * 100)}%` },
            el('i', { class: 'per-err', style: `flex:${p.f - p.c}` }), el('i', { class: 'per-cer', style: `flex:${p.c}` })),
          el('small', { text: p.rot }));
        b.addEventListener('pointerenter', () => (readout.textContent = desc(p)));
        b.addEventListener('focus', () => (readout.textContent = desc(p)));
        b.addEventListener('pointerleave', legenda);
        return b;
      }));
    return el('div', { class: 'card per-card', style: 'margin-bottom:16px' },
      el('div', { class: 'per-topo' }, el('h2', { text: 'Seu estudo por período' }), seg),
      nav, kpis, barras, readout,
      el('p', { class: 'hint', style: 'margin:6px 0 0', text: 'Questões contam a primeira resposta de cada questão no dia (refazer no mesmo dia não conta de novo). Horas contam o tempo com o app aberto e em uso, gravado desde 29/11/2026.' }));
  }
