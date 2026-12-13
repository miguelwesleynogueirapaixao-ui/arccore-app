(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
    return n;
  };
  const LETRAS = ['A', 'B', 'C', 'D', 'E'];
  const temaDe = (q) => (q.tema || 'Sem tema').split(' — ')[0].trim();
  const subDe = (q) => (q.tema || '').split(' — ').slice(1).join(' — ').trim();
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const lvl = (p) => (p >= 70 ? 'lvl-hi' : p >= 50 ? 'lvl-mid' : 'lvl-lo');

  // ---------- estado ----------
  const S = {
    bancos: [],            // {id,titulo,pdf,arquivo,total,questoes?}
    gerados: [],           // quizzes da aba Quiz de PDF: ficam isolados dos bancos
    stPdf: false, apPdf: false, bancoMain: null,
    resp: new Map(),       // "banco__n" -> registro
    view: 'inicio',
    bancoId: null,
    escopo: 'todas',
    ordem: 'ordem',
    temasOff: {},          // bancoId -> Set de temas desmarcados
    lista: [],             // números das questões da sessão
    idx: 0,
    marcada: null,
    refazer: false,        // true = mostrar a questão sem revelar
    sessao: new Set(),     // questões respondidas nesta sessão: ao voltar, mostram a resposta e o comentário
    listaRefazer: false,   // sessão de "Refazer as erradas"
    stBanco: null, apBanco: null,
    dias: new Map(), notas: new Map(), cfgG: { metaDiaria: 20 }, pendente: false,
    db: null,
  };
  const key = (b, n) => `${b}__${n}`;
  // em revisão/erradas/inéditas/listas a questão abre sem revelar, exceto se já foi respondida nesta sessão
  const revAtiva = () => (S.escopo === 'fixa' && S.origemFixa === 'revdia' && S.revDia?.em) || null;
  const precisaRefazer = (k) => (S.escopo !== 'todas' || S.listaRefazer) && !S.sessao.has(k);
  const getResp = (b, n) => S.resp.get(key(b, n));

  const LS = 'questr-prefs';
  try { Object.assign(S, (({ bancoId, escopo, ordem, idxPor }) => ({ bancoId, escopo: escopo && escopo !== 'fixa' ? escopo : 'todas', ordem: ordem || 'ordem', idxPor: idxPor || {} }))(JSON.parse(localStorage.getItem(LS) || '{}'))); } catch { S.idxPor = {}; }
  const savePrefs = () => { try { localStorage.setItem(LS, JSON.stringify({ bancoId: S.bancoId, escopo: S.escopo, ordem: S.ordem, idxPor: S.idxPor })); } catch {} };

  // armazenamento local de respostas (quando o banco de dados do artifact não está disponível)
  const LR = 'questr-respostas';
  const loadLocal = () => { try { const o = JSON.parse(localStorage.getItem(LR) || '{}'); for (const [k, v] of Object.entries(o)) S.resp.set(k, v); } catch {} };
  const saveLocal = () => { try { localStorage.setItem(LR, JSON.stringify(Object.fromEntries(S.resp))); } catch {} };

  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 2600); };
  // v62: falhas não ficam mais caladas. Ficam no console e numa lista (ERROS) e, quando a falha perde algo seu, aparecem na tela.
  const ERROS = [];
  function registrarErro(onde, e, avisar = false) {
    ERROS.push({ onde, erro: e?.code || String(e?.message || e), em: new Date().toISOString() });
    if (ERROS.length > 50) ERROS.shift();
    console.warn('[ARCCORE] ' + onde + ':', e?.code || e);
    if (avisar) toast(typeof avisar === 'string' ? avisar : e?.code === 'quota_exceeded' ? 'Limite de armazenamento atingido.' : `Não consegui ${onde.split(' ')[0]} agora (${onde.split(' ').slice(1).join(' ')}). Verifique a conexão.`);
  }
  const setSync = (on, txt) => { const s = $('#sync'); s.dataset.s = on ? 'on' : 'off'; s.lastElementChild.textContent = txt; };
