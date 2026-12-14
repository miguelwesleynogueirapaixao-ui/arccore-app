// Painel do gestor do ARCCORE: relatório da turma e relatório individual.
// Usa o mesmo login do app (mesma sessão do Supabase) e pede os números ao servidor (/api/painel),
// que confere se quem pede é o dono ou gestor daquela turma.
(() => {
  const CFG = window.ARCCORE_SITE || {};
  const raiz = document.getElementById('raiz');
  if (!CFG.url || !CFG.key || !window.supabase) { raiz.innerHTML = '<p class="carregando">Site sem configuração.</p>'; return; }
  const sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'arccore-sessao' } });

  // ---------- utilidades ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const num = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
  const pc = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%');
  const horas = (s) => { if (!s) return '0 min'; const m = Math.round(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min'; };
  const data = (ymd) => (ymd ? ymd.slice(8, 10) + '/' + ymd.slice(5, 7) + '/' + ymd.slice(0, 4) : '—');
  const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const semanaCurta = (ymd) => ymd.slice(8, 10) + '/' + ymd.slice(5, 7);
  const PERIODOS = [[30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [365, 'Último ano'], [0, 'Tudo']];
  const nomePeriodo = (d) => (PERIODOS.find((p) => p[0] === d) || PERIODOS[3])[1];
  const est = { eu: null, turmas: [], turma: null, periodo: Number(localStorage.getItem('painel-periodo') ?? 90), rel: null, ordem: { campo: 'feitas', desc: true } };

  async function api(params = {}, corpo) {
    const { data: s } = await sb.auth.getSession();
    const tok = s.session?.access_token;
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    const r = await fetch('/api/painel' + (qs ? '?' + qs : ''), {
      method: corpo ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + tok, ...(corpo ? { 'content-type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.mensagem || 'Erro ' + r.status), { status: r.status, erro: j.erro });
    return j;
  }

  // ---------- dica (tooltip) dos gráficos ----------
  const dica = document.createElement('div'); dica.className = 'dica'; document.body.append(dica);
  document.addEventListener('mousemove', (e) => {
    const alvo = e.target.closest?.('[data-dica]');
    if (!alvo) { dica.style.display = 'none'; return; }
    dica.textContent = alvo.getAttribute('data-dica'); dica.style.display = 'block';
    const w = dica.offsetWidth; dica.style.left = Math.min(innerWidth - w - 8, e.clientX + 12) + 'px'; dica.style.top = (e.clientY - 34) + 'px';
  });

  // ---------- gráficos simples (SVG) ----------
  // Barras: uma série, um eixo. itens = [{rot, v, dica}]
  function barras(itens, { altura = 170, formato = num } = {}) {
    const W = 640, H = altura, m = { e: 36, d: 8, t: 10, b: 24 };
    const max = Math.max(1, ...itens.map((i) => i.v || 0));
    const passo = Math.pow(10, Math.floor(Math.log10(max))); const topo = Math.ceil(max / passo) * passo;
    const n = itens.length, larg = (W - m.e - m.d) / n, bw = Math.max(4, Math.min(28, larg - 6));
    const y = (v) => m.t + (H - m.t - m.b) * (1 - v / topo);
    let s = `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img">`;
    for (const t of [0, topo / 2, topo]) s += `<line class="grade-l" x1="${m.e}" x2="${W - m.d}" y1="${y(t)}" y2="${y(t)}"/><text x="${m.e - 6}" y="${y(t) + 4}" text-anchor="end">${esc(formato(t))}</text>`;
    itens.forEach((it, i) => {
      const x = m.e + i * larg + (larg - bw) / 2, h = Math.max(0, y(0) - y(it.v || 0));
      s += `<rect x="${m.e + i * larg}" y="${m.t}" width="${larg}" height="${H - m.t - m.b}" fill="transparent" data-dica="${esc(it.dica)}"/>`;
      if (h > 0) s += `<path class="barra-d" data-dica="${esc(it.dica)}" d="M${x},${y(0)} v${-(h - Math.min(4, h))} q0,${-Math.min(4, h)} ${Math.min(4, bw / 2)},${-Math.min(4, h)} h${bw - 2 * Math.min(4, bw / 2)} q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, h)} v${h - Math.min(4, h)} z"/>`;
      if (n <= 14 || i % 2 === n % 2) s += `<text x="${m.e + i * larg + larg / 2}" y="${H - 6}" text-anchor="middle">${esc(it.rot)}</text>`;
    });
    return s + `<line class="eixo" x1="${m.e}" x2="${W - m.d}" y1="${y(0)}" y2="${y(0)}"/></svg>`;
  }
  // Linha de acerto (0–100%), pontos só onde houve questões.
  function linhaAcerto(itens, { altura = 170 } = {}) {
    const W = 640, H = altura, m = { e: 36, d: 8, t: 10, b: 24 };
    const n = itens.length, larg = (W - m.e - m.d) / n;
    const x = (i) => m.e + i * larg + larg / 2, y = (v) => m.t + (H - m.t - m.b) * (1 - v / 100);
    let s = `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img">`;
    for (const t of [0, 50, 100]) s += `<line class="grade-l" x1="${m.e}" x2="${W - m.d}" y1="${y(t)}" y2="${y(t)}"/><text x="${m.e - 6}" y="${y(t) + 4}" text-anchor="end">${t}%</text>`;
    let d = '', ant = false;
    itens.forEach((it, i) => { if (it.v == null) { ant = false; return; } d += (ant ? 'L' : 'M') + x(i) + ',' + y(it.v); ant = true; });
    s += `<path class="linha-d" d="${d}"/>`;
    itens.forEach((it, i) => {
      s += `<rect x="${m.e + i * larg}" y="${m.t}" width="${larg}" height="${H - m.t - m.b}" fill="transparent" data-dica="${esc(it.dica)}"/>`;
      if (it.v != null) s += `<circle class="ponto" cx="${x(i)}" cy="${y(it.v)}" r="4.5" data-dica="${esc(it.dica)}"/>`;
      if (n <= 14 || i % 2 === n % 2) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(it.rot)}</text>`;
    });
    return s + '</svg>';
  }
  const barrinha = (v, media) => `<div class="barrinha" ${media != null ? `data-dica="Média da turma: ${esc(pc(media))}"` : ''}><i style="width:${Math.max(0, Math.min(100, v || 0))}%"></i>${media != null ? `<b style="left:calc(${Math.max(0, Math.min(100, media))}% - 1px)"></b>` : ''}</div>`;
  const selos = (l) => (l.length ? l.map((a) => `<span class="selo ${/Ainda/.test(a) ? 'warn' : 'bad'}">${esc(a)}</span>`).join('') : '<span class="selo ok">Em dia</span>');
  const kpi = (v, r, c = '') => `<div class="kpi"><div class="v">${v}</div><div class="r">${esc(r)}</div>${c ? `<div class="c">${c}</div>` : ''}</div>`;

  // ---------- login ----------
  function telaLogin(aviso = '') {
    document.getElementById('sair').hidden = true; document.getElementById('eu').textContent = '';
    raiz.innerHTML = `<form class="login"><h1>Painel do gestor</h1><p class="sub">Entre com o e-mail indicado como gestor da turma.</p>
<label for="em">E-mail</label><input id="em" type="email" autocomplete="email" required>
<label for="se">Senha</label><input id="se" type="password" autocomplete="current-password" required>
<button class="btn" type="submit">Entrar</button><button class="btn sec" type="button" id="esq" style="margin-top:8px;border:0">Primeiro acesso ou esqueci a senha</button><div class="msg" id="msg">${esc(aviso)}</div></form>`;
    const msg = (t, ok) => { const m = raiz.querySelector('#msg'); m.textContent = t; m.className = 'msg' + (ok ? ' ok' : ''); };
    raiz.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); msg('Entrando…', true);
      const { error } = await sb.auth.signInWithPassword({ email: raiz.querySelector('#em').value.trim(), password: raiz.querySelector('#se').value });
      if (error) return msg(/confirm/i.test(error.message) ? 'Confirme o e-mail antes: abra o link recebido.' : 'E-mail ou senha não conferem.');
      iniciar();
    };
    raiz.querySelector('#esq').onclick = async () => {
      const email = raiz.querySelector('#em').value.trim(); if (!email) return msg('Escreva o seu e-mail primeiro.');
      msg('Enviando…', true);
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/painel' });
      msg(error ? 'Não deu para enviar: ' + error.message : 'Se o e-mail tiver conta, chegou um link para criar a senha.', !error);
    };
  }
  sb.auth.onAuthStateChange((ev) => {
    if (ev !== 'PASSWORD_RECOVERY') return;
    raiz.innerHTML = `<form class="login"><h1>Senha nova</h1><label for="nv">Senha nova (mínimo 8 caracteres)</label><input id="nv" type="password" minlength="8" autocomplete="new-password" required><button class="btn" type="submit">Salvar</button><div class="msg" id="msg"></div></form>`;
    raiz.querySelector('form').onsubmit = async (e) => {
      e.preventDefault(); const { error } = await sb.auth.updateUser({ password: raiz.querySelector('#nv').value });
      if (error) raiz.querySelector('#msg').textContent = 'Não deu: ' + error.message; else iniciar();
    };
  });
  document.getElementById('sair').onclick = async () => { await sb.auth.signOut(); telaLogin(); };

  async function iniciar() {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) return telaLogin();
    raiz.innerHTML = '<p class="carregando">Carregando…</p>';
    try {
      const j = await api();
      est.eu = j.eu; est.turmas = j.turmas;
      document.getElementById('eu').textContent = j.eu.email + (j.eu.admin ? ' · dono' : ' · gestor');
      document.getElementById('sair').hidden = false;
      const ult = localStorage.getItem('painel-turma');
      est.turma = (est.turmas.find((t) => t.id === ult) || est.turmas.find((t) => t.id !== 'todos') || est.turmas[0])?.id || null;
      rotear();
    } catch (e) {
      if (e.status === 401) return telaLogin('Sessão expirada. Entre de novo.');
      if (e.status === 403) { document.getElementById('sair').hidden = false; raiz.innerHTML = `<div class="login"><h1>Sem turmas</h1><p class="sub">${esc(e.message)} Peça ao responsável pelo ARCCORE para indicar este e-mail.</p></div>`; return; }
      raiz.innerHTML = `<div class="login"><h1>Não deu para abrir</h1><p class="sub">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Tentar de novo</button></div>`;
    }
  }

  // ---------- rotas: #turma, #aluno/<email>, #turmas ----------
  window.addEventListener('hashchange', rotear);
  function rotear() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h === 'turmas' && est.eu?.admin) return telaTurmasAdm();
    if (h.startsWith('aluno/')) return telaAluno(h.slice(6));
    return telaTurma();
  }

  function barraTopo(extra = '') {
    const ops = est.turmas.map((t) => `<option value="${esc(t.id)}" ${t.id === est.turma ? 'selected' : ''}>${esc(t.nome)}${t.instituicao ? ' · ' + esc(t.instituicao) : ''} (${t.alunos.length})</option>`).join('');
    return `<div class="barra"><label>Turma<select id="sel-turma">${ops}</select></label>
<label>Período<select id="sel-per">${PERIODOS.map(([d, n]) => `<option value="${d}" ${d === est.periodo ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
<span class="espaco"></span>${extra}<button class="btn sec" id="imprimir" type="button">Imprimir / PDF</button>${est.eu.admin ? '<a class="btn sec" href="#turmas" style="text-decoration:none">Gerenciar turmas</a>' : ''}</div>`;
  }
  function ligarTopo(aoMudar) {
    raiz.querySelector('#sel-turma')?.addEventListener('change', (e) => { est.turma = e.target.value; localStorage.setItem('painel-turma', est.turma); location.hash = ''; telaTurma(); });
    raiz.querySelector('#sel-per')?.addEventListener('change', (e) => { est.periodo = Number(e.target.value); localStorage.setItem('painel-periodo', est.periodo); aoMudar(); });
    raiz.querySelector('#imprimir')?.addEventListener('click', () => window.print());
  }

  // ---------- relatório da turma ----------
  async function telaTurma() {
    if (!est.turma) { raiz.innerHTML = barraVazia(); return; }
    raiz.innerHTML = barraTopo() + '<p class="carregando">Montando o relatório da turma…</p>'; ligarTopo(telaTurma);
    let r;
    try { r = await api({ turma: est.turma, dias: est.periodo }); } catch (e) { raiz.innerHTML = barraTopo() + `<div class="cartao">${esc(e.message)}</div>`; ligarTopo(telaTurma); return; }
    est.rel = r;
    const R = r.resumo;
    const sem = r.semanas.map((s) => ({ rot: semanaCurta(s.semana), v: s.feitas, dica: `Semana de ${data(s.semana)}: ${num(s.feitas)} questões, ${s.alunosAtivos} aluno(s) estudaram` }));
    const ac = r.semanas.map((s) => ({ rot: semanaCurta(s.semana), v: s.acerto, dica: `Semana de ${data(s.semana)}: ${s.acerto == null ? 'sem questões' : pc(s.acerto) + ' de acerto'}` }));
    raiz.innerHTML = barraTopo('<button class="btn sec" id="csv" type="button">Baixar planilha</button>') + `
<div class="so-impressao"><b>ARCCORE R+ · Relatório da turma</b></div>
<h1>${esc(r.turma.nome)}</h1><p class="sub">${r.turma.instituicao ? esc(r.turma.instituicao) + ' · ' : ''}${esc(nomePeriodo(r.periodo))} · gerado em ${esc(dataHora(r.geradoEm))}</p>
<div class="kpis">
${kpi(num(R.alunos), 'Alunos na turma', `${num(R.comecaram)} já começaram`)}
${kpi(num(R.ativos7), 'Estudaram nos últimos 7 dias', R.alunos ? pc(Math.round(1000 * R.ativos7 / R.alunos) / 10) + ' da turma' : '')}
${kpi(num(R.feitas), 'Questões resolvidas', `média de ${num(R.mediaFeitas)} por aluno`)}
${kpi(pc(R.acerto), 'Acerto geral', `${pc(R.acerto1a)} na 1ª tentativa`)}
${kpi(horas(R.mediaUso), 'Tempo médio de estudo por aluno', `total ${horas(R.uso)}`)}
${kpi(num(R.atencao), 'Precisam de atenção', 'sem estudar há 7+ dias, acerto < 60% ou não começaram')}
</div>
<div class="grade g2">
<div class="cartao"><h2>Questões resolvidas por semana</h2>${barras(sem)}</div>
<div class="cartao"><h2>Acerto da turma por semana</h2>${linhaAcerto(ac)}</div>
</div>
<div class="cartao"><h2>Alunos</h2><div class="rolar"><table id="tab-alunos"></table></div><p class="nota">Toque num aluno para ver o relatório individual. Acerto = questões certas ÷ questões resolvidas (todas as tentativas). 1ª tentativa = questões que o aluno acertou de primeira.</p></div>
<div class="grade g2">
<div class="cartao"><h2>Desempenho por banco</h2>${tabelaBancos(r.porBanco)}</div>
<div class="cartao"><h2>Temas que a turma mais erra</h2>${tabelaTemas(r.temasFracos, true)}<p class="nota">Temas com pelo menos ${r.temasMinimo} respostas na turma, pelo acerto na 1ª tentativa.</p></div>
</div>
${r.temasFortes.length ? `<div class="cartao"><h2>Temas mais fortes</h2>${tabelaTemas(r.temasFortes, true)}</div>` : ''}`;
    ligarTopo(telaTurma);
    desenharAlunos();
    raiz.querySelector('#csv').onclick = () => baixarCsv(r);
  }
  const barraVazia = () => `<div class="cartao"><h2>Nenhuma turma ainda</h2><p class="sub">${est.eu?.admin ? 'Crie a primeira turma e coloque os e-mails dos alunos.' : 'Nenhuma turma foi indicada para você.'}</p>${est.eu?.admin ? '<a class="btn" href="#turmas" style="text-decoration:none">Criar turma</a>' : ''}</div>`;

  const COLS = [['email', 'Aluno', 0], ['alertas', 'Situação', 0], ['feitas', 'Questões', 1], ['acerto', 'Acerto', 1], ['acerto1a', '1ª tentativa', 1], ['questoes', 'Questões diferentes', 1], ['diasEstudo', 'Dias de estudo', 1], ['uso', 'Tempo', 1], ['ultimoDia', 'Último estudo', 1]];
  function desenharAlunos() {
    const t = raiz.querySelector('#tab-alunos'); if (!t) return;
    const { campo, desc } = est.ordem;
    const l = [...est.rel.alunos].sort((a, b) => {
      const va = campo === 'alertas' ? a.alertas.length : a[campo], vb = campo === 'alertas' ? b.alertas.length : b[campo];
      const c = typeof va === 'string' || typeof vb === 'string' ? String(va ?? '').localeCompare(String(vb ?? '')) : (va ?? -1) - (vb ?? -1);
      return desc ? -c : c;
    });
    const mediaAc = est.rel.resumo.acerto;
    t.innerHTML = `<thead><tr>${COLS.map(([k, n, nn]) => `<th class="ord ${nn ? 'n' : ''}" data-k="${k}">${n}${k === campo ? (desc ? ' ▾' : ' ▴') : ''}</th>`).join('')}</tr></thead><tbody>${
      l.length ? l.map((a) => `<tr class="clic" data-email="${esc(a.email)}"><td>${esc(a.email)}${a.temConta ? '' : ' <span class="selo warn" data-dica="Ainda não criou conta no site">sem conta</span>'}</td><td>${selos(a.alertas)}</td>
<td class="n">${num(a.feitas)}</td><td class="n"><div style="display:flex;gap:8px;align-items:center;justify-content:flex-end">${pc(a.acerto)}<span style="width:70px">${barrinha(a.acerto, mediaAc)}</span></div></td><td class="n">${pc(a.acerto1a)}</td><td class="n">${num(a.questoes)}</td>
<td class="n">${num(a.diasEstudo)}</td><td class="n">${horas(a.uso)}</td><td class="n">${data(a.ultimoDia)}</td></tr>`).join('')
        : `<tr><td colspan="${COLS.length}" class="vazio">Nenhum aluno nesta turma.${est.eu.admin ? ' Adicione e-mails em Gerenciar turmas.' : ''}</td></tr>`}</tbody>`;
    t.querySelectorAll('th.ord').forEach((th) => th.onclick = () => { const k = th.dataset.k; est.ordem = { campo: k, desc: est.ordem.campo === k ? !est.ordem.desc : k !== 'email' }; desenharAlunos(); });
    t.querySelectorAll('tr.clic').forEach((tr) => tr.onclick = () => { location.hash = 'aluno/' + encodeURIComponent(tr.dataset.email); });
  }
  function tabelaBancos(l, individual = false) {
    if (!l.length) return '<p class="vazio">Sem questões no período.</p>';
    return `<div class="rolar"><table><thead><tr><th>Banco</th>${individual ? '' : '<th class="n">Alunos</th>'}<th class="n">Questões</th><th class="n">Acerto</th><th style="width:30%">${individual ? 'Acerto (traço = média da turma)' : ''}</th></tr></thead><tbody>${
      l.map((b) => `<tr><td>${esc(b.nome)}</td>${individual ? '' : `<td class="n">${num(b.alunos)}</td>`}<td class="n">${num(b.tentativas || b.questoes)}</td><td class="n">${pc(b.acerto ?? b.acerto1a)}</td><td>${barrinha(b.acerto ?? b.acerto1a, individual ? b.mediaTurma : null)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function tabelaTemas(l, turma) {
    if (!l.length) return '<p class="vazio">Ainda não há respostas suficientes para comparar temas.</p>';
    return `<div class="rolar"><table><thead><tr><th>Tema</th><th>Banco</th><th class="n">Respostas</th>${turma ? '<th class="n">Alunos</th>' : ''}<th class="n">1ª tentativa</th></tr></thead><tbody>${
      l.map((t) => `<tr><td>${esc(t.tema)}</td><td>${esc(t.nomeBanco)}</td><td class="n">${num(t.questoes)}</td>${turma ? `<td class="n">${num(t.alunos)}</td>` : ''}<td class="n">${pc(t.acerto1a)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function baixarCsv(r) {
    const cab = ['Aluno', 'Situação', 'Questões resolvidas', 'Acerto (%)', 'Acerto 1ª tentativa (%)', 'Questões diferentes', 'Dominadas', 'Dias de estudo', 'Dias de estudo (30 dias)', 'Tempo (min)', 'Último estudo', 'Último login'];
    const f = (v) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const dec = (v) => (v == null ? '' : String(v).replace('.', ','));
    const linhas = r.alunos.map((a) => [a.email, a.alertas.join(' / ') || 'Em dia', a.feitas, dec(a.acerto), dec(a.acerto1a), a.questoes, a.dominadas, a.diasEstudo, a.dias30, Math.round(a.uso / 60), data(a.ultimoDia), dataHora(a.ultimoLogin)]);
    const csv = '﻿' + [cab, ...linhas].map((l) => l.map(f).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `arccore-${r.turma.nome.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-${r.hoje}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- relatório individual ----------
  async function telaAluno(email) {
    raiz.innerHTML = barraTopo() + '<p class="carregando">Montando o relatório do aluno…</p>'; ligarTopo(() => telaAluno(email));
    let r;
    try { r = await api({ turma: est.turma, aluno: email, dias: est.periodo }); } catch (e) { raiz.innerHTML = barraTopo() + `<a class="link voltar" href="#">← Voltar à turma</a><div class="cartao">${esc(e.message)}</div>`; ligarTopo(() => telaAluno(email)); return; }
    const A = r.aluno, T = r.turmaMedia || {};
    const comp = (v, m, f) => (m == null || v == null ? '' : `turma: ${f(m)}`);
    const sem = r.semanas.map((s) => ({ rot: semanaCurta(s.semana), v: s.feitas, dica: `Semana de ${data(s.semana)}: ${num(s.feitas)} questões em ${s.dias} dia(s), ${horas(s.uso)}` }));
    const ac = r.semanas.map((s) => ({ rot: semanaCurta(s.semana), v: s.acerto, dica: `Semana de ${data(s.semana)}: ${s.acerto == null ? 'sem questões' : pc(s.acerto) + ' de acerto'}` }));
    const maxDia = Math.max(1, ...r.atividade.map((d) => d.feitas));
    const nivel = (f) => (!f ? '' : f >= maxDia * 0.75 ? 'l4' : f >= maxDia * 0.5 ? 'l3' : f >= maxDia * 0.25 ? 'l2' : 'l1');
    raiz.innerHTML = barraTopo() + `<a class="link voltar" href="#">← Voltar à turma</a>
<div class="so-impressao"><b>ARCCORE R+ · Relatório individual</b></div>
<h1>${esc(A.email)}</h1><p class="sub">${r.turma ? esc(r.turma.nome) + ' · ' : ''}${esc(nomePeriodo(r.periodo))} · gerado em ${esc(dataHora(r.geradoEm))}${A.ultimoLogin ? ' · último login ' + esc(dataHora(A.ultimoLogin)) : ''}</p>
<p>${selos(A.alertas)}</p>
<div class="kpis">
${kpi(num(A.feitas), 'Questões resolvidas', comp(A.feitas, T.mediaFeitas, num) + (r.posicaoVolume ? ` · ${r.posicaoVolume}º de ${T.alunos} em volume` : ''))}
${kpi(pc(A.acerto), 'Acerto geral', comp(A.acerto, T.acerto, pc))}
${kpi(pc(A.acerto1a), 'Acerto na 1ª tentativa', comp(A.acerto1a, T.acerto1a, pc))}
${kpi(num(A.questoes), 'Questões diferentes', `${num(A.dominadas)} dominadas`)}
${kpi(num(A.diasEstudo), 'Dias de estudo', `${num(A.dias30)} nos últimos 30 dias · último ${data(A.ultimoDia)}`)}
${kpi(horas(A.uso), 'Tempo de estudo', comp(A.uso, T.mediaUso, horas))}
</div>
<div class="cartao"><h2>Constância (últimos 60 dias)</h2><div class="calor">${r.atividade.map((d) => `<span class="${nivel(d.feitas)}" data-dica="${esc(data(d.dia))}: ${d.feitas ? num(d.feitas) + ' questões, ' + num(d.certas) + ' certas' : 'não estudou'}"></span>`).join('')}</div>
<div class="legenda-calor">menos <span style="background:var(--grid)"></span><span class="l1" style="background:var(--acc-l)"></span><span style="background:#5fae8c"></span><span style="background:var(--acc)"></span><span style="background:#0f4d37"></span> mais</div></div>
<div class="grade g2">
<div class="cartao"><h2>Questões por semana</h2>${barras(sem)}</div>
<div class="cartao"><h2>Acerto por semana</h2>${linhaAcerto(ac)}</div>
</div>
<div class="cartao"><h2>Desempenho por banco</h2>${tabelaBancos(r.porBanco, true)}</div>
<div class="grade g2">
<div class="cartao"><h2>Temas a reforçar</h2>${tabelaTemas(r.temasFracos, false)}<p class="nota">Temas com pelo menos 3 questões respondidas, pelo acerto na 1ª tentativa.</p></div>
<div class="cartao"><h2>Temas mais fortes</h2>${tabelaTemas(r.temasFortes, false)}</div>
</div>`;
    ligarTopo(() => telaAluno(email));
  }

  // ---------- gerenciar turmas (só o dono) ----------
  async function telaTurmasAdm(aviso = '') {
    const turmas = est.turmas.filter((t) => t.id !== 'todos');
    raiz.innerHTML = `<a class="link voltar" href="#">← Voltar aos relatórios</a><h1>Gerenciar turmas</h1>
<p class="sub">Cada turma tem alunos (e-mails de quem comprou) e gestores (quem pode ver os relatórios dessa turma, por exemplo o coordenador da faculdade). O gestor entra em <b>${esc(location.origin)}/painel</b> com o próprio e-mail.</p>
${aviso ? `<p class="msg ok">${esc(aviso)}</p>` : ''}
<div class="cartao"><h2>Nova turma</h2><form id="nova" class="barra" style="margin:0"><label style="flex:1;min-width:200px">Nome<input type="text" name="nome" required placeholder="Ex.: Residência R1 2027"></label><label style="flex:1;min-width:200px">Instituição<input type="text" name="instituicao" placeholder="Ex.: Faculdade X"></label><button class="btn" type="submit">Criar turma</button></form></div>
<div class="turmas-adm">${turmas.map((t) => `<details data-id="${esc(t.id)}" ${t.id === est.abertaAdm ? 'open' : ''}><summary>${esc(t.nome)}${t.instituicao ? ' · ' + esc(t.instituicao) : ''} — ${t.alunos.length} aluno(s), ${t.gestores.length} gestor(es)</summary>
<div class="linha"><input type="text" class="t-nome" value="${esc(t.nome)}" style="flex:1;min-width:180px"><input type="text" class="t-inst" value="${esc(t.instituicao || '')}" placeholder="Instituição" style="flex:1;min-width:180px"><button class="btn sec t-salvar" type="button">Salvar nome</button><button class="btn perigo t-apagar" type="button">Apagar turma</button></div>
<h2 style="margin-top:14px">Gestores</h2><div class="chips">${t.gestores.map((e) => `<span class="chip">${esc(e)}<button type="button" data-tipo="gestores" data-rem="${esc(e)}" title="Tirar">×</button></span>`).join('') || '<span class="vazio">Nenhum gestor.</span>'}</div>
<div class="linha"><input type="email" class="g-add" placeholder="e-mail do gestor" style="flex:1;min-width:200px"><button class="btn sec" type="button" data-add="gestores">Adicionar gestor</button></div>
<h2 style="margin-top:14px">Alunos</h2><div class="chips">${t.alunos.map((e) => `<span class="chip">${esc(e)}<button type="button" data-tipo="alunos" data-rem="${esc(e)}" title="Tirar">×</button></span>`).join('') || '<span class="vazio">Nenhum aluno.</span>'}</div>
<textarea class="a-add" placeholder="Cole os e-mails dos alunos (um por linha, ou separados por vírgula)"></textarea>
<div class="linha"><button class="btn sec" type="button" data-add="alunos">Adicionar alunos</button></div>
</details>`).join('') || '<p class="vazio">Nenhuma turma criada.</p>'}</div>
<p class="nota" style="font-size:12px;color:var(--ink3)">Os alunos precisam usar no site o mesmo e-mail colocado aqui. O gestor precisa de uma conta no site com o e-mail indicado (ele cria em “Primeiro acesso”, ou você cria no Supabase → Authentication → Add user); não precisa ter acesso pago ao app.</p>`;
    const recarregar = async (msg, aberta) => { const j = await api(); est.turmas = j.turmas; est.abertaAdm = aberta; telaTurmasAdm(msg); };
    const falhou = (e) => alert(e.message);
    raiz.querySelector('#nova').onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      try { const j = await api({}, { acao: 'criar', nome: f.get('nome'), instituicao: f.get('instituicao') }); await recarregar('Turma criada.', j.turma?.id); } catch (er) { falhou(er); }
    };
    raiz.querySelectorAll('details').forEach((d) => {
      const id = d.dataset.id;
      d.querySelector('.t-salvar').onclick = async () => { try { await api({}, { acao: 'editar', id, nome: d.querySelector('.t-nome').value, instituicao: d.querySelector('.t-inst').value }); await recarregar('Nome salvo.', id); } catch (e) { falhou(e); } };
      d.querySelector('.t-apagar').onclick = async () => { if (!confirm('Apagar esta turma? Os dados dos alunos continuam guardados; só a turma some.')) return; try { await api({}, { acao: 'apagar', id }); await recarregar('Turma apagada.'); } catch (e) { falhou(e); } };
      d.querySelectorAll('[data-rem]').forEach((b) => b.onclick = async () => { try { await api({}, { acao: b.dataset.tipo, id, remover: [b.dataset.rem] }); await recarregar('Removido.', id); } catch (e) { falhou(e); } });
      d.querySelectorAll('[data-add]').forEach((b) => b.onclick = async () => {
        const tipo = b.dataset.add; const campo = d.querySelector(tipo === 'alunos' ? '.a-add' : '.g-add');
        try { const j = await api({}, { acao: tipo, id, adicionar: campo.value }); await recarregar(`${j.adicionados} adicionado(s).`, id); } catch (e) { falhou(e); }
      });
    });
  }

  iniciar();
})();
