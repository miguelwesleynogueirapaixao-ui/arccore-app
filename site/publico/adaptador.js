// ARCCORE no site próprio: faz o app (feito para rodar dentro do Claude) funcionar fora dele.
// O app pede ao Claude quatro coisas por window.claude.use(nome): 'db', 'sample', 'assets' e 'downloads'.
// Aqui cada uma é trocada por um serviço próprio:
//   db        -> tabela "docs" no Supabase (um registro por documento, só o dono lê e grava)
//   sample    -> /api/ia (função da Vercel que chama a API da Anthropic com a chave guardada no servidor)
//   assets    -> pasta "arquivos" no Storage do Supabase (/_blob/<id> abre o arquivo)
//   downloads -> download comum do navegador
// Também mostra a tela de login (e-mail e senha) antes de liberar os dados.
(() => {
  const CFG = window.ARCCORE_SITE || {};
  if (!CFG.url || !CFG.key || !window.supabase) { console.error('[ARCCORE] site sem configuração do Supabase'); return; }
  const sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'arccore-sessao' } });
  const LOTE = 1000; // o Supabase devolve no máximo 1.000 linhas por pedido: lemos em páginas
  let usuario = null;

  // ---------------- login ----------------
  function estiloLogin() {
    let css = document.getElementById('arc-login-css'); if (css) return css;
    css = document.createElement('style'); css.id = 'arc-login-css';
    css.textContent = `#arc-login{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:var(--bg,#f6f7f5);font-family:'IBM Plex Sans',system-ui,sans-serif;padding:20px}
#arc-login form{width:100%;max-width:360px;background:var(--card,#fff);border:1px solid var(--line,#dfe3df);border-radius:16px;padding:28px;box-shadow:0 10px 40px rgba(0,0,0,.08);color:var(--ink,#1b2420)}
#arc-login h1{font-size:22px;margin:0 0 4px}#arc-login p{margin:0 0 18px;color:var(--ink-2,#5b6660);font-size:14px}
#arc-login label{display:block;font-size:13px;font-weight:600;margin:12px 0 6px}
#arc-login input{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid var(--line,#cfd5d0);border-radius:10px;font-size:16px;background:transparent;color:inherit}
#arc-login button{width:100%;margin-top:18px;padding:12px;border:0;border-radius:999px;background:var(--accent,#1f7a5a);color:#fff;font-size:15px;font-weight:600;cursor:pointer}
#arc-login button.sec{background:transparent;color:var(--accent,#1f7a5a);margin-top:8px}
#arc-login .msg{min-height:20px;margin-top:12px;font-size:13px;color:var(--bad,#b3261e)}#arc-login .msg.ok{color:var(--accent,#1f7a5a)}`;
    document.head.append(css); return css;
  }
  const corpoPronto = () => new Promise((ok) => (document.body ? ok() : document.addEventListener('DOMContentLoaded', () => ok(), { once: true })));
  async function telaLogin() {
    await corpoPronto();
    return new Promise((resolve) => {
      const css = estiloLogin();
      const box = document.createElement('div'); box.id = 'arc-login';
      box.innerHTML = `<form><h1>ARCCORE R+</h1><p>Entre para ver o seu progresso.</p>
<label for="arc-email">E-mail</label><input id="arc-email" type="email" autocomplete="email" required>
<label for="arc-senha">Senha</label><input id="arc-senha" type="password" autocomplete="current-password" minlength="8" required>
<button type="submit">Entrar</button><button type="button" class="sec" id="arc-criar">Primeiro acesso: criar conta</button><button type="button" class="sec" id="arc-esqueci">Esqueci minha senha</button>
<div class="msg" id="arc-msg"></div></form>`;
      document.body.append(box);
      const msg = (t, ok) => { const m = box.querySelector('#arc-msg'); m.textContent = t; m.className = 'msg' + (ok ? ' ok' : ''); };
      const dados = () => ({ email: box.querySelector('#arc-email').value.trim(), password: box.querySelector('#arc-senha').value });
      const fim = (s) => { box.remove(); resolve(s); };
      box.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); msg('Entrando…', true);
        const { data, error } = await sb.auth.signInWithPassword(dados());
        if (error) return msg(/confirm/i.test(error.message) ? 'Confirme o e-mail antes: abra o link que o Supabase enviou.' : 'E-mail ou senha não conferem.');
        fim(data.session);
      };
      box.querySelector('#arc-esqueci').onclick = async () => {
        const email = dados().email; if (!email) return msg('Escreva o seu e-mail primeiro.');
        msg('Enviando…', true);
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
        msg(error ? 'Não deu para enviar: ' + error.message : 'Se o e-mail tiver conta, chegou um link para criar uma senha nova.', !error);
      };
      box.querySelector('#arc-criar').onclick = async () => {
        const d = dados(); if (!d.email || d.password.length < 8) return msg('Escreva o e-mail e uma senha com pelo menos 8 caracteres.');
        msg('Criando…', true);
        const { data, error } = await sb.auth.signUp(d);
        if (error) return msg('Não deu para criar a conta: ' + error.message);
        if (data.session) return fim(data.session);
        msg('Conta criada. Abra o e-mail de confirmação e depois toque em Entrar.', true);
      };
    });
  }
  // Acesso pago: a tabela "acessos" diz quem pode usar (linha com o e-mail, ativo e dentro da validade).
  let ultimoErroAcesso = '';
  async function acessoAtivo() {
    const { data, error } = await sb.from('acessos').select('ativo,validade,papel,plano').maybeSingle();
    if (error) { console.warn('[ARCCORE] acesso', error); ultimoErroAcesso = error.message || String(error); return null; }
    ultimoErroAcesso = '';
    if (!data || data.ativo === false || (data.validade && new Date(data.validade) <= new Date())) return null;
    return data;
  }
  async function telaSemAcesso(email) {
    await corpoPronto();
    return new Promise((resolve) => {
      estiloLogin(); const box = document.createElement('div'); box.id = 'arc-login';
      const compra = CFG.compra ? `<button type="button" id="arc-comprar">Comprar acesso</button>` : '';
      box.innerHTML = `<form><h1>Acesso não ativo</h1><p>A conta <b></b> ainda não tem acesso ao ARCCORE. Se você já comprou, use o mesmo e-mail da compra; a liberação pode levar alguns minutos.</p>
${compra}<button type="button" class="sec" id="arc-verificar">Já comprei: verificar de novo</button><button type="button" class="sec" id="arc-sair">Sair e entrar com outro e-mail</button>
<div class="msg" id="arc-msg"></div></form>`;
      box.querySelector('b').textContent = email;
      document.body.append(box);
      if (CFG.compra) box.querySelector('#arc-comprar').onclick = () => { location.href = CFG.compra; };
      box.querySelector('#arc-sair').onclick = () => window.ARCCORE_SAIR();
      box.querySelector('#arc-verificar').onclick = async () => {
        const m = box.querySelector('#arc-msg'); m.className = 'msg ok'; m.textContent = 'Verificando…';
        const a = await acessoAtivo();
        if (a) { box.remove(); resolve(a); } else { m.className = 'msg'; m.textContent = ultimoErroAcesso ? 'Não deu para conferir o acesso (' + ultimoErroAcesso + ').' : 'Ainda não encontramos o acesso para este e-mail.'; }
      };
    });
  }
  // Quem abriu o link de "Esqueci minha senha" chega aqui já logado: pede a senha nova.
  sb.auth.onAuthStateChange((evento) => {
    if (evento !== 'PASSWORD_RECOVERY') return;
    corpoPronto().then(() => {
      estiloLogin(); const box = document.createElement('div'); box.id = 'arc-login'; box.style.zIndex = 100000;
      box.innerHTML = `<form><h1>Senha nova</h1><p>Escolha a nova senha (mínimo 8 caracteres).</p>
<label for="arc-nova">Senha nova</label><input id="arc-nova" type="password" autocomplete="new-password" minlength="8" required>
<button type="submit">Salvar senha</button><div class="msg" id="arc-msg"></div></form>`;
      document.body.append(box);
      box.querySelector('form').onsubmit = async (e) => {
        e.preventDefault(); const m = box.querySelector('#arc-msg');
        const { error } = await sb.auth.updateUser({ password: box.querySelector('#arc-nova').value });
        if (error) { m.className = 'msg'; m.textContent = 'Não deu: ' + error.message; return; }
        box.remove();
      };
    });
  });
  let acesso = null;
  const pronto = (async () => {
    const { data } = await sb.auth.getSession();
    const s = data.session || await telaLogin();
    usuario = s.user;
    acesso = await acessoAtivo() || await telaSemAcesso(usuario.email);
    return s;
  })();
  window.ARCCORE_ACESSO = () => acesso;
  async function token() { const { data } = await sb.auth.getSession(); return data.session?.access_token; }
  window.ARCCORE_SAIR = async () => { await sb.auth.signOut(); location.reload(); };
  window.ARCCORE_EMAIL = () => usuario?.email || '';

  // ---------------- questões e apostilas: só com login e acesso ativo ----------------
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (entrada, opcoes) => {
    let u; try { u = new URL(typeof entrada === 'string' ? entrada : entrada.url, location.href); } catch { return fetchOriginal(entrada, opcoes); }
    if (u.origin !== location.origin || !/^\/(bancos|apostilas)\//.test(u.pathname)) return fetchOriginal(entrada, opcoes);
    await pronto;
    return fetchOriginal('/api/banco?p=' + encodeURIComponent(u.pathname.slice(1)), { signal: opcoes?.signal, headers: { authorization: 'Bearer ' + await token() } });
  };

  // ---------------- banco de dados (imita a API do db do artifact) ----------------
  const cache = new Map();      // coleção -> Promise<Map(id -> dados)>
  const ouvintes = new Map();   // coleção -> Set(função)
  const erro = (e, code) => Object.assign(new Error(e?.message || String(e)), { code: code || e?.code || 'db_error' });
  async function lerColecao(col) {
    const m = new Map();
    for (let de = 0; ; de += LOTE) {
      const { data, error } = await sb.from('docs').select('id,dados').eq('colecao', col).order('id').range(de, de + LOTE - 1);
      if (error) throw erro(error);
      for (const r of data) m.set(r.id, r.dados);
      if (data.length < LOTE) return m;
    }
  }
  function carregar(col) {
    if (!cache.has(col)) {
      const p = pronto.then(() => lerColecao(col));
      p.catch(() => cache.delete(col));
      cache.set(col, p);
    }
    return cache.get(col);
  }
  const avisar = (col) => { for (const f of ouvintes.get(col) || []) { try { f(); } catch (e) { console.error(e); } } };
  const ouvir = (col, f) => { if (!ouvintes.has(col)) ouvintes.set(col, new Set()); ouvintes.get(col).add(f); return () => ouvintes.get(col).delete(f); };
  const copia = (d) => JSON.parse(JSON.stringify(d ?? null));
  const snapDoc = (id, m) => ({ id, exists: m.has(id), data: () => (m.has(id) ? copia(m.get(id)) : undefined), metadata: {} });
  const separa = (p) => { const i = p.lastIndexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };

  function consulta(col, filtros = [], lim = Infinity, ordem = null) {
    const rodar = (m) => {
      let ids = [...m.keys()].sort().filter((id) => filtros.every(([f, op, v]) => {
        const x = m.get(id)?.[f];
        if (op === '==') return x === v; if (op === '!=') return x !== v;
        if (op === 'in') return v.includes(x); if (op === 'not-in') return x !== undefined && !v.includes(x);
        if (op === '<') return x < v; if (op === '<=') return x <= v; if (op === '>') return x > v; if (op === '>=') return x >= v;
        if (op === 'array-contains') return Array.isArray(x) && x.includes(v);
        return true;
      }));
      if (ordem) { const [f, dir] = ordem; ids.sort((a, b) => { const x = m.get(a)?.[f], y = m.get(b)?.[f]; return (x > y ? 1 : x < y ? -1 : 0) * (dir === 'desc' ? -1 : 1); }); }
      return ids.slice(0, lim);
    };
    const snap = (m, ids, mudancas) => ({
      docs: ids.map((id) => snapDoc(id, m)), size: ids.length, empty: !ids.length, metadata: {},
      forEach: (f) => ids.forEach((id) => f(snapDoc(id, m))),
      docChanges: () => mudancas,
    });
    return {
      where: (f, op, v) => consulta(col, [...filtros, [f, op, v]], lim, ordem),
      limit: (n) => consulta(col, filtros, n, ordem),
      orderBy: (f, dir = 'asc') => consulta(col, filtros, lim, [f, dir]),
      get: async () => { const m = await carregar(col); const ids = rodar(m); return snap(m, ids, ids.map((id) => ({ type: 'added', doc: snapDoc(id, m) }))); },
      onSnapshot: (next, falha) => {
        let antes = new Map(); let vivo = true; let jaEmitiu = false;
        const emitir = (m) => {
          if (!vivo) return;
          const ids = rodar(m); const agora = new Map(ids.map((id) => [id, JSON.stringify(m.get(id))]));
          const mud = [];
          for (const [id, j] of agora) { if (!antes.has(id)) mud.push({ type: 'added', doc: snapDoc(id, m) }); else if (antes.get(id) !== j) mud.push({ type: 'modified', doc: snapDoc(id, m) }); }
          for (const id of antes.keys()) if (!agora.has(id)) mud.push({ type: 'removed', doc: { id, exists: false, data: () => undefined } });
          antes = agora;
          if (mud.length || !jaEmitiu) { jaEmitiu = true; next(snap(m, ids, mud)); }
        };
        let parar = () => {};
        carregar(col).then((m) => { if (!vivo) return; emitir(m); parar = ouvir(col, () => emitir(m)); },
          (e) => { console.error('[ARCCORE] ler ' + col, e); falha && falha(erro(e)); });
        return () => { vivo = false; parar(); };
      },
      doc: (id) => docRef(col + '/' + (id || crypto.randomUUID().replace(/-/g, '').slice(0, 20))),
    };
  }

  async function gravar(col, id, dados) {
    await pronto;
    const { error } = await sb.from('docs').upsert({ user_id: usuario.id, colecao: col, id, dados, atualizado: new Date().toISOString() }, { onConflict: 'user_id,colecao,id' });
    if (error) throw erro(error, 'write_failed');
  }
  function docRef(caminho) {
    const [col, id] = separa(caminho);
    return {
      id, path: caminho,
      get: async () => snapDoc(id, await carregar(col)),
      set: async (d) => { const m = await carregar(col); const v = copia(d); m.set(id, v); avisar(col); await gravar(col, id, v); },
      update: async (d) => { const m = await carregar(col); const v = { ...(m.get(id) || {}), ...copia(d) }; m.set(id, v); avisar(col); await gravar(col, id, v); },
      delete: async () => {
        const m = await carregar(col); m.delete(id); avisar(col);
        const { error } = await sb.from('docs').delete().eq('colecao', col).eq('id', id);
        if (error) throw erro(error, 'write_failed');
      },
      onSnapshot: (next, falha) => {
        let vivo = true, antes; let parar = () => {};
        const emitir = (m) => { if (!vivo) return; const j = JSON.stringify(m.get(id)); if (j === antes) return; antes = j; next(snapDoc(id, m)); };
        carregar(col).then((m) => { if (!vivo) return; antes = Symbol(); emitir(m); parar = ouvir(col, () => emitir(m)); }, (e) => falha && falha(erro(e)));
        return () => { vivo = false; parar(); };
      },
      collection: (c) => consulta(caminho + '/' + c),
    };
  }
  const db = { collection: (c) => consulta(c), doc: (p) => docRef(p) };

  // Ao voltar para a aba (ou trocar de aparelho), relê o que já foi carregado e avisa só o que mudou.
  let ultimaLeitura = Date.now();
  async function recarregarTudo() {
    ultimaLeitura = Date.now();
    for (const [col, p] of cache) {
      try {
        const m = await p; const novo = await lerColecao(col);
        let mudou = m.size !== novo.size;
        for (const id of [...m.keys()]) if (!novo.has(id)) { m.delete(id); mudou = true; }
        for (const [id, v] of novo) if (JSON.stringify(m.get(id)) !== JSON.stringify(v)) { m.set(id, v); mudou = true; }
        if (mudou) avisar(col);
      } catch (e) { console.warn('[ARCCORE] reler ' + col, e); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && usuario && Date.now() - ultimaLeitura > 30000) recarregarTudo(); });

  // ---------------- arquivos ----------------
  const BALDE = 'arquivos';
  const assets = {
    upload: async (file, opts = {}) => {
      await pronto;
      const id = crypto.randomUUID();
      const { error } = await sb.storage.from(BALDE).upload(id, file, { contentType: opts.type || file.type || 'application/octet-stream', upsert: false });
      if (error) throw erro(error, 'upload_failed');
      return { id, sizeBytes: file.size };
    },
    delete: async (id) => { await pronto; const { error } = await sb.storage.from(BALDE).remove([id]); if (error) throw erro(error); },
    url: (id) => '/_blob/' + id,
  };

  // ---------------- downloads ----------------
  const downloads = {
    save: async ({ filename, data }) => {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename || 'arquivo';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    },
  };

  // ---------------- IA (mesma forma que sample.json do Claude) ----------------
  const paraBase64 = (file) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = falha; r.readAsDataURL(file); });
  async function imagensParaEnvio(files) {
    const out = []; let total = 0;
    for (const f of files || []) {
      if (total + f.size < 3 * 1048576) { out.push({ tipo: f.type || 'image/png', dados: await paraBase64(f) }); total += f.size * 1.37; }
      else { const r = await assets.upload(f, { type: f.type }); out.push({ url: `${CFG.url}/storage/v1/object/public/${BALDE}/${r.id}` }); }
    }
    return out;
  }
  function extrairJson(texto) {
    let t = String(texto || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    try { return JSON.parse(t); } catch {}
    const i = t.search(/[[{]/); const fimA = t.lastIndexOf(']'), fimO = t.lastIndexOf('}');
    const f = Math.max(fimA, fimO);
    if (i >= 0 && f > i) { try { return JSON.parse(t.slice(i, f + 1)); } catch {} }
    throw Object.assign(new Error('resposta fora do formato JSON'), { code: 'invalid_json' });
  }
  async function registrarUso(uso) {
    if (!uso) return;
    try {
      const mes = new Date().toISOString().slice(0, 7);
      const ref = db.doc('iauso/' + mes); const atual = (await ref.get()).data() || {};
      await ref.set({ mes, chamadas: (atual.chamadas || 0) + 1, entrada: (atual.entrada || 0) + (uso.input_tokens || 0) + (uso.cache_read_input_tokens || 0) + (uso.cache_creation_input_tokens || 0), saida: (atual.saida || 0) + (uso.output_tokens || 0), em: new Date().toISOString() });
    } catch (e) { console.warn('[ARCCORE] uso da IA', e); }
  }
  // Lotes do Quiz de PDF rodam 2 de cada vez. O servidor pode gastar 1 crédito no início de um lote,
  // então os inícios dos lotes vão um de cada vez (até o servidor responder), para não gastar 2 créditos juntos.
  let filaQuiz = Promise.resolve();
  async function gerarTexto(prompt, opts = {}) {
    await pronto;
    const imagens = await imagensParaEnvio(opts.images);
    const texto0 = typeof prompt === 'string' ? prompt : JSON.stringify(prompt);
    const ehQuiz = texto0.startsWith('você é um professor titular de cirurgia') && acesso?.papel !== 'admin';
    let r, liberar = () => {};
    if (ehQuiz) { const antes = filaQuiz; filaQuiz = new Promise((ok) => { liberar = ok; }); await antes; }
    try {
      r = await fetch('/api/ia', {
        method: 'POST', signal: opts.signal,
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await token() },
        body: JSON.stringify({ prompt: texto0, nivel: opts.modelTier || 'complex', imagens }),
      });
    } catch (e) { throw Object.assign(new Error('sem conexão'), { code: opts.signal?.aborted ? 'cancelled' : 'upstream_error' }); }
    finally { liberar(); if (ehQuiz) atualizarCreditos(); }
    if (!r.ok) {
      let j = {}; try { j = await r.json(); } catch {}
      const code = j.erro || (r.status === 413 ? 'prompt_too_large' : r.status === 401 || r.status === 403 ? 'unauthorized' : 'upstream_error');
      if (code === 'sem_credito') atualizarCreditos();
      throw Object.assign(new Error(j.mensagem || 'erro ' + r.status), { code, msgUser: MSG_PROPRIAS.includes(code) ? j.mensagem : undefined });
    }
    const leitor = r.body.getReader(); const dec = new TextDecoder();
    let resto = '', texto = '', fimOk = false, falha = null, uso = null;
    try {
      for (;;) {
        const { value, done } = await leitor.read(); if (done) break;
        resto += dec.decode(value, { stream: true });
        let i;
        while ((i = resto.indexOf('\n')) >= 0) {
          const linha = resto.slice(0, i); resto = resto.slice(i + 1);
          if (!linha.trim()) continue;
          let o; try { o = JSON.parse(linha); } catch { continue; }
          if (o.t) { texto += o.t; try { opts.onText && opts.onText({ text: texto }); } catch {} }
          if (o.fim) { fimOk = true; uso = o.uso; }
          if (o.erro) falha = o;
        }
      }
    } catch (e) { if (opts.signal?.aborted) throw Object.assign(new Error('cancelado'), { code: 'cancelled' }); throw Object.assign(new Error('conexão interrompida'), { code: 'upstream_error' }); }
    registrarUso(uso);
    atualizarCreditos();
    if (falha) throw Object.assign(new Error(falha.mensagem || falha.erro), { code: falha.erro, msgUser: MSG_PROPRIAS.includes(falha.erro) ? falha.mensagem : undefined });
    if (!fimOk) throw Object.assign(new Error('resposta cortada'), { code: 'upstream_error' });
    return texto;
  }
  // ---------------- créditos da IA (alunos): Engenharia Reversa e Quiz de PDF ----------------
  const MSG_PROPRIAS = ['sem_credito', 'so_engenharia', 'sem_acesso', 'unauthorized', 'api_sem_credito'];
  let saldo = null, buscandoSaldo = false; // saldo = {creditos, questoes, questoesPorCredito}
  async function atualizarCreditos() {
    if (!usuario || acesso?.papel === 'admin' || buscandoSaldo) return;
    buscandoSaldo = true;
    try {
      const r = await fetch('/api/ia', { headers: { authorization: 'Bearer ' + await token() } });
      if (!r.ok) return;
      const j = await r.json(); if (j.creditos == null) return;
      saldo = j; pintarCreditos();
    } catch {} finally { buscandoSaldo = false; }
  }
  function caixaCreditos(id, alvo, txt) {
    let caixa = document.getElementById(id);
    if (!caixa) {
      caixa = document.createElement('p'); caixa.id = id; caixa.className = 'hint';
      caixa.style.cssText = 'margin:10px 0 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap';
      (alvo.parentElement || alvo).insertAdjacentElement('afterend', caixa);
    }
    if (caixa.dataset.txt === txt) return; caixa.dataset.txt = txt;
    caixa.textContent = txt;
    if (CFG.creditos) { const a = document.createElement('a'); a.href = CFG.creditos; a.target = '_blank'; a.rel = 'noopener'; a.className = 'btn sm'; a.textContent = 'Comprar créditos'; caixa.append(a); }
  }
  function pintarCreditos() {
    if (acesso?.papel === 'admin' || !saldo) return;
    const preco = CFG.preco || '15', por = saldo.questoesPorCredito || 10;
    const iam = document.getElementById('iam-go');
    if (iam) caixaCreditos('arc-creditos', iam, `Seus créditos: ${saldo.creditos} · cada geração usa 1 crédito (R$ ${preco}).`);
    const quiz = document.querySelector('.gq-go');
    if (quiz) caixaCreditos('arc-creditos-quiz', quiz, `Seus créditos: ${saldo.creditos}` + (saldo.questoes > 0 ? ` + ${saldo.questoes} questões já pagas` : '') + ` · 1 crédito (R$ ${preco}) gera ${por} questões.`);
  }
  new MutationObserver(() => {
    const falta = (document.getElementById('iam-go') && !document.getElementById('arc-creditos')) || (document.querySelector('.gq-go') && !document.getElementById('arc-creditos-quiz'));
    if (falta) { if (!saldo) atualizarCreditos(); else pintarCreditos(); }
  }).observe(document.documentElement, { childList: true, subtree: true });

  const sample = {
    limits: async () => ({ images: { maxCount: 10 } }),
    text: (prompt, opts) => gerarTexto(prompt, opts),
    json: async (prompt, opts = {}) => extrairJson(await gerarTexto(prompt, opts)),
  };

  const caps = { db, sample, assets, downloads };
  window.claude = { use: async (nome) => { if (nome === 'db') await pronto; return caps[nome] || null; } };
})();
