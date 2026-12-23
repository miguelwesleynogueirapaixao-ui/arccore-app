  // ---------- v69: simulado do dia ----------
  // Todo dia um simulado com 5 questões sorteadas de cada banco revisado (sem Engenharia Reversa e sem Quiz de PDF).
  // O sorteio usa a data como semente: o mesmo dia dá sempre as mesmas questões, em qualquer aparelho e ao reabrir.
  const SIMDIA_POR_BANCO = 5;
  // v97: provas na íntegra (campo `prova`) ficam de fora, para não serem gastas 5 questões por dia
  const bancosSimDia = () => bancosLista().filter((b) => !b.prova);
  const simDiaId = (dia = hoje()) => 'sim-dia-' + dia;
  function sementeRng(txt) {
    let h = 1779033703 ^ txt.length;
    for (let i = 0; i < txt.length; i++) { h = Math.imul(h ^ txt.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function embaralharCom(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function itensSimDia(dia = hoje()) {
    const itens = [];
    for (const b of bancosSimDia()) {
      const ns = b.questoes.map((q) => q.n).sort((x, y) => x - y);
      embaralharCom(ns, sementeRng(dia + '|' + b.id)).slice(0, SIMDIA_POR_BANCO).forEach((n) => itens.push({ b: b.id, n }));
    }
    return embaralharCom(itens, sementeRng(dia + '|ordem'));
  }
  const simDoDia = (dia = hoje()) => SIM.lista.get(simDiaId(dia)) || null;
  const tituloSimDia = (dia = hoje()) => 'Simulado do dia · ' + fmtCurto(dia);
  function abrirSimDia(estilo) {
    const s = simDoDia();
    if (s && s.status === 'entregue') { SIM.ver = s.id; SIM.modo = 'resultado'; SIM.filtro = 'todas'; if (S.view !== 'simulados') go('simulados'); else renderSim(); window.scrollTo({ top: 0 }); return; }
    if (s) { if (S.view !== 'simulados') go('simulados'); continuarSim(s); return; }
    const itens = itensSimDia();
    if (!itens.length) { toast('Nenhum banco carregado para montar o simulado do dia.'); return; }
    criarSim(cfgPadrao(), itens, estilo === 'estudo' ? 0 : 120, estilo, { manterOrdem: true, id: simDiaId(), titulo: tituloSimDia(), dia: hoje(), doDia: true });
  }
  function estadoSimDia() {
    const s = simDoDia(); const total = s ? s.itens.length : bancosSimDia().length * SIMDIA_POR_BANCO;
    if (!s) return { s, total, txt: `${total} questões, ${SIMDIA_POR_BANCO} de cada banco · ainda não começou` };
    if (s.status === 'entregue') return { s, total, txt: `entregue · ${pct(s.acertos, s.total)}% (${s.acertos} de ${s.total})` };
    const r = Object.keys(s.marcadas || {}).length;
    return { s, total, txt: `${r} de ${total} respondidas${s.estilo === 'estudo' ? ' · modo tutor' : ''}` };
  }
  // faixa na tela inicial
  function faixaSimDia() {
    if (!bancosSimDia().length) return null;
    const x = estadoSimDia(); const feito = x.s?.status === 'entregue';
    return el('div', { class: 'pv-faixa-ini sd-ini' + (x.s ? '' : ' pend') + (feito ? ' feito' : '') },
      el('span', {}, el('b', { text: 'Simulado do dia' }), x.txt),
      el('span', { class: 'sd-acoes' },
        el('button', { class: 'linkbtn', id: 'sd-abrir-ini', onclick: () => abrirSimDia('real'), text: feito ? 'Ver resultado' : x.s ? 'Continuar' : 'Modo padrão' }),
        !x.s ? el('button', { class: 'linkbtn', onclick: () => abrirSimDia('estudo'), text: 'Modo tutor' }) : null));
  }
  // cartão na aba Simulados
  function cartaoSimDia() {
    if (!bancosSimDia().length) return null;
    const x = estadoSimDia(); const feito = x.s?.status === 'entregue';
    const nb = bancosSimDia().length;
    return el('div', { class: 'card sd-card', id: 'sd-card' },
      el('span', { class: 'eyebrow', text: fmtCurto(hoje()) }),
      el('h2', { text: 'Simulado do dia' }),
      el('p', { class: 'hint', style: 'margin:0', text: `${SIMDIA_POR_BANCO} questões sorteadas de cada um dos ${nb} bancos (${nb * SIMDIA_POR_BANCO} no total). As questões mudam a cada dia e ficam as mesmas até meia-noite, mesmo se você fechar o app. Antes de começar, escolha o modo: padrão (como na prova, 2 min por questão, correção no fim) ou tutor (gabarito e comentário logo após cada resposta, sem cronômetro).` }),
      el('p', { class: 'sd-status', text: x.s ? x.txt.charAt(0).toUpperCase() + x.txt.slice(1) : 'Ainda não começou.' }),
      el('div', { class: 'actions' },
        el('button', { class: 'btn primary', id: 'sd-abrir', onclick: () => abrirSimDia('real'), text: feito ? 'Ver resultado' : x.s ? 'Continuar' : 'Modo padrão' }),
        !x.s ? el('button', { class: 'btn', onclick: () => abrirSimDia('estudo'), text: 'Modo tutor' }) : null));
  }
