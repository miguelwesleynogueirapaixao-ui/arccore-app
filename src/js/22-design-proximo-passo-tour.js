  // ---------- design: próximo passo, tour, vazios ----------
  const SETA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function saudacao() { const h = new Date().getHours(); return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; }
  function proximoPasso() {
    const due = S.bancos.map((b) => ({ b, n: devidas(b).length })).filter((x) => x.n).sort((a, z) => z.n - a.n);
    const totalDue = due.reduce((a, x) => a + x.n, 0);
    const atr = S.bancos.reduce((a, b) => a + atrasadas(b), 0);
    if (atr > Math.max(15, S.cfgG.metaDiaria || 20)) return { titulo: `${atr} revisões se acumularam.`,
      texto: 'Fazer tudo de uma vez cansa e rende pouco. Espalhe as atrasadas pelos próximos dias: as mais frágeis ficam para hoje e nenhum dia fica pesado.',
      botao: 'Colocar em dias', acao: colocarEmDias };
    if (totalDue) return { titulo: totalDue === 1 ? '1 questão volta para revisão hoje.' : `${totalDue} questões voltam para revisão hoje.`,
      texto: atr ? `${atr} ${atr === 1 ? 'é' : 'são'} de dias anteriores e se somaram às de hoje. Comece por elas e depois siga com questões novas.` : 'Revisar no dia certo é o que fixa o conteúdo. Comece por elas e depois siga com questões novas.',
      botao: `Revisar ${due[0].b.titulo.replace(/^Cirurgia (d[aeo] )?/, '')} (${due[0].n})`, acao: () => iniciar(due[0].b.id, 'revisao', 'aleatorio') };
    let ult = null; for (const r of S.resp.values()) if (banco(r.banco) && !banco(r.banco).gerado && r.banco !== 'iamspe' && (!ult || (r.em || '') > (ult.em || ''))) ult = r;
    const alvo = ult && ult.banco !== 'iamspe' ? banco(ult.banco) : bancosLista()[0];
    const s = resumoBanco(alvo);
    if (s.feitas >= alvo.total) {
      const outro = bancosLista().find((b) => resumoBanco(b).feitas < b.total);
      if (outro) return { titulo: `Você terminou ${alvo.titulo}.`, texto: 'Hora de abrir o próximo bloco. As erradas continuam disponíveis para revisão.', botao: `Começar ${outro.titulo.replace(/^Cirurgia (d[aeo] )?/, '')}`, acao: () => iniciar(outro.id, 'todas', 'misto') };
      return { titulo: 'Todos os bancos respondidos.', texto: 'Monte um simulado misto para treinar no ritmo da prova.', botao: 'Montar simulado', acao: () => go('simulados') };
    }
    const n = ordemMista(alvo).find((x) => !getResp(alvo.id, x));
    return ult ? { titulo: `Continue ${alvo.titulo}.`, texto: `Você está em ${s.feitas} de ${alvo.total} questões, com ${s.p}% de acerto. Siga de onde parou.`, botao: n ? `Continuar na questão ${n}` : 'Continuar', acao: () => iniciar(alvo.id, 'todas', 'misto') }
      : { titulo: 'Comece pela primeira questão.', texto: 'Cada questão traz gabarito comentado, pérola e resumo. O que você errar volta para revisão no dia certo.', botao: `Começar ${alvo.titulo.replace(/^Cirurgia (d[aeo] )?/, '')}`, acao: () => iniciar(alvo.id, 'todas', 'misto') };
  }
  function heroInicio() {
    const pp = proximoPasso();
    let feitas = 0, certas = 0, total = 0; const bsH = bancosLista(); for (const b of bsH) { const s = resumoBanco(b); feitas += s.feitas; certas += s.certas; total += b.total; }
    const go1 = el('button', { class: 'btn primary go', onclick: pp.acao }); go1.append(el('span', { text: pp.botao })); go1.insertAdjacentHTML('beforeend', SETA);
    return el('div', { class: 'hero' },
      el('div', {},
        el('span', { class: 'eyebrow', text: `${saudacao()} · próximo passo` }),
        el('h1', { text: pp.titulo }), el('p', { text: pp.texto }),
        el('div', { class: 'hmeta' },
          el('span', {}, el('b', { text: `${feitas}/${total}` }), ' questões respondidas'),
          el('span', {}, el('b', { text: feitas ? `${pct(certas, feitas)}%` : '—' }), ' de acerto geral'),
          el('span', {}, el('b', { text: String(bsH.length) }), bsH.length === 1 ? ' bloco' : ' blocos'))),
      el('div', { class: 'hcta' }, go1,
        el('div', { class: 'hlinks' },
          el('button', { class: 'btn sm', onclick: () => go('simulados'), text: 'Simulado' }),
          el('button', { class: 'btn sm', onclick: () => go('apostilas'), text: 'Apostilas' }))));
  }

  // ilustrações simples, nas cores do tema
  const ILUS = {
    livro: '<path d="M14 22c10-6 26-6 36 0v56c-10-6-26-6-36 0z" style="fill:var(--surface);stroke:var(--accent)" stroke-width="3" stroke-linejoin="round"/><path d="M50 22c10-6 26-6 36 0v56c-10-6-26-6-36 0z" style="fill:var(--surface);stroke:var(--accent)" stroke-width="3" stroke-linejoin="round"/><path d="M22 36h20M22 46h20M22 56h14M58 36h20M58 46h20M58 56h14" style="stroke:var(--line)" stroke-width="3" stroke-linecap="round"/><circle cx="104" cy="24" r="12" style="fill:var(--accent-soft);stroke:var(--accent)" stroke-width="3"/><path d="M104 18v12M98 24h12" style="stroke:var(--accent)" stroke-width="3" stroke-linecap="round"/>',
    caderno: '<rect x="28" y="12" width="64" height="76" rx="6" style="fill:var(--surface);stroke:var(--accent)" stroke-width="3"/><path d="M40 12v76" style="stroke:var(--accent)" stroke-width="3"/><path d="M50 32h30M50 44h30M50 56h20" style="stroke:var(--line)" stroke-width="3" stroke-linecap="round"/><path d="M96 52l14-14 6 6-14 14-8 2z" style="fill:var(--pearl-soft, var(--accent-soft));stroke:var(--pearl, var(--accent))" stroke-width="3" stroke-linejoin="round"/>',
    check: '<rect x="20" y="14" width="80" height="72" rx="8" style="fill:var(--surface);stroke:var(--line)" stroke-width="3"/><circle cx="60" cy="50" r="20" style="fill:var(--ok-soft);stroke:var(--ok)" stroke-width="3"/><path d="M51 50l6 6 12-13" style="fill:none;stroke:var(--ok)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M106 22l4-4M112 34h6M14 70l-4 4" style="stroke:var(--accent)" stroke-width="3" stroke-linecap="round"/>',
    filtro: '<path d="M22 18h76L68 52v26l-16 8V52z" style="fill:var(--surface);stroke:var(--accent)" stroke-width="3" stroke-linejoin="round"/><circle cx="96" cy="72" r="12" style="fill:var(--accent-soft);stroke:var(--accent)" stroke-width="3"/><path d="M92 72h8" style="stroke:var(--accent)" stroke-width="3" stroke-linecap="round"/>',
    alerta: '<path d="M60 14l42 72H18z" style="fill:var(--bad-soft);stroke:var(--bad)" stroke-width="3" stroke-linejoin="round"/><path d="M60 40v20" style="stroke:var(--bad)" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="70" r="2.8" style="fill:var(--bad)"/>',
    alvo: '<circle cx="60" cy="50" r="34" style="fill:var(--surface);stroke:var(--line)" stroke-width="3"/><circle cx="60" cy="50" r="22" style="fill:var(--accent-soft);stroke:var(--accent)" stroke-width="3"/><circle cx="60" cy="50" r="9" style="fill:var(--accent)"/><path d="M60 50l34-30M86 18l8 2 2 8" style="fill:none;stroke:var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  function ilus(nome, cls = 'ilus') { const d = document.createElement('div'); d.innerHTML = `<svg class="${cls}" viewBox="0 0 120 100" aria-hidden="true">${ILUS[nome] || ''}</svg>`; return d.firstChild; }
  function vazio(nome, titulo, texto, ...extra) { return el('div', { class: 'empty' }, ilus(nome), el('h2', { text: titulo }), texto ? el('p', { text: texto }) : null, ...extra); }

  // tour de primeiro acesso
  const TOUR = [
    { il: 'alvo', t: 'Bem-vindo ao ARCCORE R+ de Cirurgia', p: 'Questões comentadas de residência, organizadas por bloco, com estatísticas do seu desempenho.', li: ['A tela inicial mostra sempre o seu próximo passo.', 'Cada bloco tem progresso e acerto próprios.'] },
    { il: 'livro', t: 'Tudo em 5 seções', p: 'A barra principal tem Estudar, Revisar, Consultar, Gerar e Desempenho. Dentro de cada seção, as telas aparecem como botões logo abaixo do topo.', li: ['Cada seção reabre a última tela que você usou nela.', 'O número vermelho em Revisar mostra as revisões do cronograma de hoje.'] },
    { il: 'check', t: 'Responda e diga o quanto tinha certeza', p: 'Depois de marcar, escolha Certeza, Dúvida ou Chute. O gabarito vem com comentário, pérola e resumo.', li: ['Shift + letra corta uma alternativa.', 'O que você errar volta para revisão em 1, 3, 7, 15, 30, 60 e 120 dias, com as alternativas embaralhadas.'] },
    { il: 'livro', t: 'Simulados, caderno e apostilas', p: 'Treine no ritmo da prova e recorra à teoria sem sair do app.', li: ['Simulados misturam blocos, com cronômetro.', 'O caderno guarda suas anotações por tema.', 'Cada questão leva direto ao capítulo da apostila.'] },
  ];
  const LT = 'questr-tour';
  function abrirTour(i = 0) {
    document.querySelector('.tour-bg')?.remove();
    const st = TOUR[i]; const ult = i === TOUR.length - 1;
    const fechar = () => { try { localStorage.setItem(LT, '1'); } catch {} bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') fechar(); };
    const caixa = el('div', { class: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-t' },
      el('div', { class: 'ilus' }, ilus(st.il, 'tilus')),
      el('h2', { id: 'tour-t', text: st.t }), el('p', { text: st.p }),
      el('ul', {}, st.li.map((x) => el('li', { text: x }))),
      el('div', { class: 'tnav' },
        el('div', { class: 'dots', 'aria-label': `Passo ${i + 1} de ${TOUR.length}` }, TOUR.map((_, k) => el('i', { class: k === i ? 'on' : '' }))),
        el('button', { class: 'btn', onclick: fechar, text: ult ? 'Fechar' : 'Pular' }),
        el('button', { class: 'btn primary', id: 'tour-next', onclick: () => { if (ult) fechar(); else { document.removeEventListener('keydown', esc); abrirTour(i + 1); } }, text: ult ? 'Começar' : 'Próximo' })));
    const bg = el('div', { class: 'tour-bg', onclick: (e) => { if (e.target === bg) fechar(); } }, caixa);
    document.body.append(bg); document.addEventListener('keydown', esc);
    $('#tour-next').focus();
  }
  $('#ver-tour').addEventListener('click', () => abrirTour(0));

