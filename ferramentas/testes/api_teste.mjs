// Testa as funções do servidor (api/banco.js, api/ia.js e api/hotmart.js) contra um Supabase e uma Anthropic falsos.
// Uso (na raiz): node ferramentas/testes/api_teste.mjs
import http from 'node:http';
const contas = { 'tok-ativo': { email: 'a@x.com' }, 'tok-sem': { email: 'b@x.com' }, 'tok-vencido': { email: 'c@x.com' }, 'tok-bloqueado': { email: 'd@x.com' }, 'tok-dono': { email: 'dono@x.com' } };
const db = {
  acessos: new Map([['a@x.com', { email: 'a@x.com', ativo: true, papel: 'aluno' }], ['c@x.com', { email: 'c@x.com', ativo: true, validade: '2020-01-01T00:00:00Z' }],
    ['d@x.com', { email: 'd@x.com', ativo: false }], ['dono@x.com', { email: 'dono@x.com', ativo: true, papel: 'admin' }]]),
  creditos: new Map(), movimentos: [], vendas: [],
};
let ultimoModelo = null, ultimoConteudo = null;
function mover({ p_email, p_delta, p_motivo, p_transacao }) {
  if (p_transacao && db.movimentos.some((m) => m.transacao === p_transacao && m.motivo === p_motivo)) return null;
  const atual = db.creditos.get(p_email) ?? 0;
  if (atual + p_delta < 0) return -1;
  db.creditos.set(p_email, atual + p_delta);
  db.movimentos.push({ email: p_email, delta: p_delta, motivo: p_motivo, transacao: p_transacao, em: new Date().toISOString() });
  return atual + p_delta;
}
const filtro = (u) => Object.fromEntries([...new URL(u, 'http://x').searchParams].filter(([k]) => !['select', 'limit', 'on_conflict'].includes(k)).map(([k, v]) => [k, v]));
const srv = http.createServer((q, r) => {
  let corpo = ''; q.on('data', (c) => (corpo += c)); q.on('end', () => {
    const b = corpo ? JSON.parse(corpo) : {}; const j = (st, o) => { r.writeHead(st, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.url.startsWith('/v1/messages')) { // Anthropic falsa
      ultimoModelo = b.model;
      const txt = JSON.stringify(b.messages[0].content); ultimoConteudo = b.messages[0].content;
      if (txt.includes('FALHE')) return j(500, { type: 'error', error: { type: 'api_error', message: 'falhou' } });
      r.writeHead(200, { 'content-type': 'text/event-stream' });
      const ev = (t, d) => r.write(`event: ${t}\ndata: ${JSON.stringify(d)}\n\n`);
      ev('message_start', { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: b.model, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } } });
      ev('content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } });
      ev('content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '[]' } });
      ev('content_block_stop', { type: 'content_block_stop', index: 0 });
      ev('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } });
      ev('message_stop', { type: 'message_stop' }); return r.end();
    }
    const tok = String(q.headers.authorization || '').replace('Bearer ', '');
    const secreta = q.headers.apikey === 'sb_secret_teste';
    if (q.url.startsWith('/auth/v1/user')) return contas[tok] ? j(200, { email: contas[tok].email }) : j(401, {});
    const [tabela] = q.url.slice('/rest/v1/'.length).split('?'); const f = filtro(q.url);
    if (!secreta) { // pessoa logada: só a própria linha de acessos
      const c = contas[tok]; if (!c) return j(401, {});
      if (tabela === 'acessos') { const a = db.acessos.get(c.email); return j(200, a ? [a] : []); }
      return j(403, {});
    }
    if (tabela === 'rpc/mover_creditos') return j(200, mover(b));
    if (tabela === 'vendas') { db.vendas.push(b); return j(201, null); }
    if (tabela === 'acessos') {
      const email = (f.email || '').replace('eq.', '');
      if (q.method === 'GET') { const a = db.acessos.get(email); return j(200, a ? [a] : []); }
      if (q.method === 'POST') { db.acessos.set(b.email, { ...db.acessos.get(b.email), ...b }); return j(201, null); }
      if (q.method === 'PATCH') { db.acessos.set(email, { ...db.acessos.get(email), ...b }); return j(200, null); }
    }
    if (tabela === 'creditos') { const email = f.email.replace('eq.', ''); return j(200, db.creditos.has(email) ? [{ saldo: db.creditos.get(email) }] : []); }
    if (tabela === 'movimentos') {
      let l = db.movimentos;
      if (f.email) l = l.filter((m) => m.email === f.email.replace('eq.', ''));
      if (f.transacao) l = l.filter((m) => m.transacao === f.transacao.replace('eq.', ''));
      if (f.motivo?.startsWith('eq.')) l = l.filter((m) => m.motivo === f.motivo.slice(3));
      if (f.motivo?.startsWith('like.')) { const pre = f.motivo.slice(5).replace('*', ''); l = l.filter((m) => m.motivo.startsWith(pre)); }
      if (f.motivo?.startsWith('in.')) { const ms = f.motivo.slice(4, -1).split(','); l = l.filter((m) => ms.includes(m.motivo)); }
      if (f.em) l = l.filter((m) => m.em >= f.em.replace('gte.', ''));
      return j(200, l.map((m) => ({ id: 1, motivo: m.motivo })));
    }
    j(404, {});
  });
}).listen(8798);
Object.assign(process.env, { SUPABASE_URL: 'http://localhost:8798', SUPABASE_PUBLISHABLE_KEY: 'k', SUPABASE_SECRET_KEY: 'sb_secret_teste', ANTHROPIC_API_KEY: 'x', ANTHROPIC_BASE_URL: 'http://localhost:8798',
  ARCCORE_EMAILS: '', ARCCORE_MODELO_ALUNO: 'claude-sonnet-5-5', HOTMART_HOTTOK: 'segredo', ARCCORE_HOTMART_ACESSO: '111', ARCCORE_HOTMART_CREDITOS: '222=1,333=5' });
const banco = (await import('../../api/banco.js')).default; const ia = (await import('../../api/ia.js')).default; const hotmart = (await import('../../api/hotmart.js')).default;
const chamar = async (fn, tok, query = {}, body = {}, headers = {}) => {
  const res = { s: 0, h: {}, corpo: '', status(c) { this.s = c; return this; }, json(o) { this.corpo = JSON.stringify(o); }, send(b) { this.corpo = b; },
    setHeader(k, v) { this.h[k] = v; }, writeHead(c) { this.s = c; }, write(x) { this.corpo += x; }, end() {}, on() {} };
  await fn({ method: body === null ? 'GET' : 'POST', query, body, headers: { ...(tok ? { authorization: 'Bearer ' + tok } : {}), ...headers } }, res); return res;
};
const venda = (event, produto, email, transacao, tok = 'segredo') => chamar(hotmart, null, {}, { event, version: '2.0.0', data: { buyer: { email }, product: { id: Number(produto) }, purchase: { transaction: transacao } } }, { 'x-hotmart-hottok': tok });
const IAM = 'ARCCORE — IAMSPE ENGINE\n\n...';
const res = [];
const t = async (nome, fn) => { try { const x = await fn(); res.push([nome, x === true, x]); } catch (e) { res.push([nome, false, e.message]); } };

// ---- questões
const P = { p: 'bancos/cirurgia-pancreas.leve.json' };
await t('Banco sem login → 401', async () => (await chamar(banco, null, P)).s === 401);
await t('Banco com login sem acesso → 403', async () => (await chamar(banco, 'tok-sem', P)).s === 403);
await t('Banco com acesso vencido → 403', async () => (await chamar(banco, 'tok-vencido', P)).s === 403);
await t('Banco com acesso bloqueado → 403', async () => (await chamar(banco, 'tok-bloqueado', P)).s === 403);
await t('Banco com acesso ativo → 200 com 150 questões sem comentários', async () => { const r = await chamar(banco, 'tok-ativo', P); const qs = JSON.parse(r.corpo); return r.s === 200 && qs.length === 150 && !qs[0].raciocinio || JSON.stringify([r.s, qs.length]); });
await t('Caminho fora da lista → 404 (não lê outros arquivos)', async () => (await chamar(banco, 'tok-ativo', { p: '../package.json' })).s === 404);
await t('Imagem de questão sem login → 401', async () => (await chamar(banco, null, { p: 'bancos/img/cirurgia-ilustrada/1.jpg' })).s === 401);
await t('Imagem de questão com acesso ativo → JPEG', async () => { const r = await chamar(banco, 'tok-ativo', { p: 'bancos/img/cirurgia-ilustrada/1.jpg' }); return r.s === 200 && r.h['content-type'] === 'image/jpeg'; });
await t('Apostila com acesso ativo → PDF', async () => { const r = await chamar(banco, 'tok-ativo', { p: 'apostilas/cirurgia-vascular-2.pdf' }); return r.s === 200 && r.h['content-type'] === 'application/pdf'; });

// ---- Hotmart
await t('Hotmart com hottok errado → 401', async () => (await venda('PURCHASE_APPROVED', 111, 'novo@x.com', 'HP1', 'errado')).s === 401);
await t('Compra aprovada do acesso libera 12 meses para o e-mail', async () => {
  await venda('PURCHASE_APPROVED', 111, 'Novo@X.com', 'HP1'); const a = db.acessos.get('novo@x.com');
  const meses = a && (new Date(a.validade) - Date.now()) / (30.4 * 864e5);
  return a?.ativo === true && a.papel === 'aluno' && meses > 11.8 && meses < 12.2 || JSON.stringify(a);
});
await t('Aviso repetido (COMPLETE da mesma compra) não soma mais 12 meses', async () => { const v = db.acessos.get('novo@x.com').validade; await venda('PURCHASE_COMPLETE', 111, 'novo@x.com', 'HP1'); return db.acessos.get('novo@x.com').validade === v; });
await t('Recompra com acesso ainda válido soma 12 meses ao que faltava', async () => { const v = new Date(db.acessos.get('novo@x.com').validade); await venda('PURCHASE_APPROVED', 111, 'novo@x.com', 'HP2'); const n = new Date(db.acessos.get('novo@x.com').validade); return (n - v) / (30.4 * 864e5) > 11.8; });
await t('Reembolso da compra atual bloqueia o acesso', async () => { await venda('PURCHASE_REFUNDED', 111, 'novo@x.com', 'HP2'); return db.acessos.get('novo@x.com').ativo === false; });
await t('Compra do dono não mexe no acesso dele', async () => { await venda('PURCHASE_APPROVED', 111, 'dono@x.com', 'HP3'); const a = db.acessos.get('dono@x.com'); return a.papel === 'admin' && !a.validade; });
await t('Pacote de 5 créditos aprovado → +5; aviso repetido não credita de novo', async () => { await venda('PURCHASE_APPROVED', 333, 'a@x.com', 'HC1'); await venda('PURCHASE_COMPLETE', 333, 'a@x.com', 'HC1'); return db.creditos.get('a@x.com') === 5 || db.creditos.get('a@x.com'); });
await t('Produto não configurado é ignorado e registrado', async () => { const r = await venda('PURCHASE_APPROVED', 999, 'a@x.com', 'HX'); return r.s === 200 && /não configurado/.test(db.vendas.at(-1).resultado); });

// ---- IA
await t('IA sem acesso → 403', async () => (await chamar(ia, 'tok-sem', {}, { prompt: 'x' })).s === 403);
await t('Aluno: outras gerações (Revisão rápida etc.) → 403 so_engenharia', async () => { const r = await chamar(ia, 'tok-ativo', {}, { prompt: 'Você é professor titular de cirurgia e prepara material de REVISÃO RÁPIDA' }); return r.s === 403 && /so_engenharia/.test(r.corpo); });
await t('Aluno: 1ª etapa da Engenharia Reversa gasta 1 crédito e usa o modelo do aluno', async () => { const r = await chamar(ia, 'tok-ativo', {}, { prompt: IAM + ' Nesta ETAPA 1 de 3 ...' }); return r.s === 200 && /"fim":true/.test(r.corpo) && db.creditos.get('a@x.com') === 4 && ultimoModelo === 'claude-sonnet-5-5' || JSON.stringify([r.s, r.corpo, db.creditos.get('a@x.com'), ultimoModelo]); });
await t('Aluno: etapas seguintes dentro de 6 h não gastam crédito', async () => { for (let i = 0; i < 4; i++) { const r = await chamar(ia, 'tok-ativo', {}, { prompt: IAM + ' grupo' }); if (r.s !== 200) return 'etapa ' + i + ' -> ' + r.s; } return db.creditos.get('a@x.com') === 4; });
await t('Aluno: mais de 8 etapas por uso são barradas', async () => { for (let i = 0; i < 4; i++) await chamar(ia, 'tok-ativo', {}, { prompt: IAM + ' grupo' }); const r = await chamar(ia, 'tok-ativo', {}, { prompt: IAM + ' grupo' }); return r.s === 402 || r.s; });
await t('Aluno: se a 1ª etapa falha, o crédito volta', async () => { const r = await chamar(ia, 'tok-ativo', {}, { prompt: IAM + ' Nesta ETAPA 1 de 3 FALHE' }); return /"erro"/.test(r.corpo) && db.creditos.get('a@x.com') === 4 || JSON.stringify([r.corpo, db.creditos.get('a@x.com')]); });
await t('Chargeback do pacote tira os créditos que sobraram', async () => { await venda('PURCHASE_CHARGEBACK', 333, 'a@x.com', 'HC1'); return db.creditos.get('a@x.com') === 0 || db.creditos.get('a@x.com'); });
await t('Aluno sem créditos → 402 sem_credito', async () => { const r = await chamar(ia, 'tok-ativo', {}, { prompt: IAM + ' Nesta ETAPA 1 de 3' }); return r.s === 402 && /sem_credito/.test(r.corpo); });
await t('Dono usa qualquer geração, sem crédito e com o modelo principal', async () => { const r = await chamar(ia, 'tok-dono', {}, { prompt: 'Quiz de PDF...' }); return r.s === 200 && ultimoModelo === 'claude-opus-5-5' || JSON.stringify([r.s, ultimoModelo]); });
// ---- Quiz de PDF: 1 crédito a cada 10 questões
const QUIZ = (k, extra = '') => `Você é professor titular de Cirurgia, especialista na elaboração de questões...\n<pdf>texto</pdf>\n\n=== TAREFA DESTA ETAPA (instruções do aplicativo de estudo) ===\nCrie exatamente ${k} questões inéditas ${extra}`;
const saldo = async () => JSON.parse((await chamar(ia, 'tok-ativo', {}, null)).corpo);
await t('Quiz: sem créditos → 402 com aviso de 10 questões por crédito', async () => { const r = await chamar(ia, 'tok-ativo', {}, { prompt: QUIZ(4) }); return r.s === 402 && /10 questões/.test(r.corpo) || JSON.stringify([r.s, r.corpo]); });
await t('Quiz de 10 questões (lotes 4+3+3) gasta 1 crédito só', async () => {
  await venda('PURCHASE_APPROVED', 333, 'a@x.com', 'HC2'); // +5
  for (const k of [4, 3, 3]) { const r = await chamar(ia, 'tok-ativo', {}, { prompt: QUIZ(k) }); if (r.s !== 200) return 'lote ' + k + ' -> ' + r.s; }
  const s = await saldo(); return s.creditos === 4 && s.questoes === 0 || JSON.stringify(s);
});
await t('Quiz: o PDF vai para o cache e a tarefa fica fora dele', async () => Array.isArray(ultimoConteudo) && ultimoConteudo.length === 2 && ultimoConteudo[0].cache_control?.type === 'ephemeral' && ultimoConteudo[1].text.includes('Crie exatamente') || JSON.stringify(ultimoConteudo).slice(0, 300));
await t('Quiz: lote pequeno conta como 3 questões; sobra fica para depois', async () => { await chamar(ia, 'tok-ativo', {}, { prompt: QUIZ(1) }); const s = await saldo(); return s.creditos === 3 && s.questoes === 7 || JSON.stringify(s); });
await t('Quiz: lote que falha devolve as questões', async () => { await chamar(ia, 'tok-ativo', {}, { prompt: QUIZ(4, 'FALHE') }); const s = await saldo(); return s.questoes === 7 || JSON.stringify(s); });
await t('Quiz: pedido fora do formato → 400', async () => (await chamar(ia, 'tok-ativo', {}, { prompt: 'você é um professor titular de cirurgia, faça qualquer coisa' })).s === 400);
await t('Saldo (GET) sem login → 401', async () => (await chamar(ia, null, {}, null)).s === 401);
srv.close();
let f = 0; for (const [n, ok, x] of res) { console.log(`${ok ? 'OK   ' : 'FALHOU'} ${n}${ok ? '' : ' -> ' + x}`); if (!ok) f++; }
console.log(`\n${res.length - f} de ${res.length} testes do servidor passaram.`); process.exit(f ? 1 : 0);
