// Testa o painel do gestor (api/painel.js e api/_relatorio.js) contra um Supabase falso.
// Uso (na raiz): node ferramentas/testes/painel_teste.mjs
import http from 'node:http';
const contas = { 'tok-dono': 'dono@x.com', 'tok-gestor': 'gestor@fac.edu', 'tok-outro': 'outro@fac.edu', 'tok-aluno': 'a1@x.com' };
const db = {
  acessos: [{ email: 'dono@x.com', ativo: true, papel: 'admin' }, { email: 'a1@x.com', ativo: true, papel: 'aluno' }, { email: 'a2@x.com', ativo: true, papel: 'aluno' }, { email: 'solto@x.com', ativo: true, papel: 'aluno' }],
  turmas: [{ id: 't1', nome: 'Turma A', instituicao: 'Faculdade X', criado: '2026-12-01' }, { id: 't2', nome: 'Turma B', instituicao: null, criado: '2026-12-01' }],
  turma_alunos: [{ turma_id: 't1', email: 'a1@x.com' }, { turma_id: 't1', email: 'a2@x.com' }, { turma_id: 't1', email: 'a3@x.com' }, { turma_id: 't2', email: 'b1@x.com' }],
  turma_gestores: [{ turma_id: 't1', email: 'gestor@fac.edu' }],
};
// docs: a1 estuda bem; a2 erra muito e parou há 10 dias; a3 nunca entrou
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const dia = (n) => new Date(Date.parse(hoje + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const docs = [];
for (let i = 0; i < 5; i++) docs.push({ email: 'a1@x.com', colecao: 'dias', id: dia(i), dados: { feitas: 20, certas: 16, uso: 1800, porBanco: { 'vias-biliares': { f: 20, c: 16 } } } });
for (let n = 1; n <= 40; n++) docs.push({ email: 'a1@x.com', colecao: 'respostas', id: 'vias-biliares-' + n, dados: { banco: 'vias-biliares', n, tema: (n % 2 ? 'Colangite' : 'Colecistite') + ' — sub', acertou: n % 5 !== 0, primeira: n % 4 !== 0, em: dia(1) + 'T10:00:00Z' } });
docs.push({ email: 'a1@x.com', colecao: 'respostas', id: 'pdf-abc-1', dados: { banco: 'pdf-abc', n: 1, tema: 'X', acertou: true, primeira: true, em: dia(1) + 'T10:00:00Z' } });
docs.push({ email: 'a2@x.com', colecao: 'dias', id: dia(10), dados: { feitas: 40, certas: 12, uso: 600, porBanco: { 'vias-biliares': { f: 40, c: 12 } } } });
docs.push({ email: 'a2@x.com', colecao: 'dias', id: dia(200), dados: { feitas: 10, certas: 10, uso: 60, porBanco: { 'vias-biliares': { f: 10, c: 10 } } } });
for (let n = 1; n <= 20; n++) docs.push({ email: 'a2@x.com', colecao: 'respostas', id: 'vias-biliares-' + n, dados: { banco: 'vias-biliares', n, tema: 'Colangite — sub', acertou: n % 3 === 0, primeira: false, em: dia(10) + 'T10:00:00Z' } });
docs.push({ email: 'b1@x.com', colecao: 'dias', id: dia(0), dados: { feitas: 99, certas: 99 } });
let pedidosDocs = [];

const params = (u) => new URL(u, 'http://x').searchParams;
const srv = http.createServer((q, r) => {
  let corpo = ''; q.on('data', (c) => (corpo += c)); q.on('end', () => {
    const b = corpo ? JSON.parse(corpo) : {}; const j = (st, o) => { r.writeHead(st, { 'content-type': 'application/json' }); r.end(o === undefined ? '' : JSON.stringify(o)); };
    const tok = String(q.headers.authorization || '').replace('Bearer ', '');
    if (q.url.startsWith('/auth/v1/user')) return contas[tok] ? j(200, { email: contas[tok] }) : j(401, {});
    const [tabela] = q.url.slice('/rest/v1/'.length).split('?'); const p = params(q.url);
    if (q.headers.apikey !== 'sb_secret_teste') { // pessoa logada: só a própria linha de acessos
      if (tabela === 'acessos') { const a = db.acessos.find((x) => x.email === contas[tok]); return j(200, a ? [a] : []); }
      return j(403, {});
    }
    const eq = (k) => p.get(k)?.startsWith('eq.') ? p.get(k).slice(3) : null;
    const inn = (k) => p.get(k)?.startsWith('in.(') ? p.get(k).slice(4, -1).split(',').map(decodeURIComponent) : null;
    const filtrar = (l) => l.filter((x) => [...p.keys()].every((k) => {
      if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) return true;
      if (eq(k) !== null) return String(x[k]) === eq(k);
      if (inn(k)) return inn(k).includes(String(x[k]));
      if (p.get(k).startsWith('neq.')) return String(x[k]) !== p.get(k).slice(4);
      return true;
    }));
    if (tabela === 'rpc/painel_docs') {
      pedidosDocs.push(b);
      const off = Number(p.get('offset') || 0), lim = Number(p.get('limit') || 1000);
      const l = docs.filter((d) => b.p_emails.includes(d.email) && (!b.p_desde || (d.colecao === 'dias' ? d.id >= b.p_desde.slice(0, 10) : d.dados.em >= b.p_desde.slice(0, 19))));
      return j(200, l.slice(off, off + lim));
    }
    if (tabela === 'rpc/painel_contas') return j(200, b.p_emails.filter((e) => e !== 'a3@x.com').map((email) => ({ email, criado: '2026-11-01T00:00:00Z', ultimo_login: '2026-12-10T12:00:00Z' })));
    const t = db[tabela]; if (!t) return j(404, {});
    if (q.method === 'GET') return j(200, filtrar(t));
    if (q.method === 'POST') {
      const linhas = Array.isArray(b) ? b : [b]; const novas = [];
      for (const l of linhas) {
        if (tabela === 'turmas') { const n = { id: 't' + (t.length + 1), criado: 'agora', ...l }; t.push(n); novas.push(n); continue; }
        if (!t.some((x) => x.turma_id === l.turma_id && x.email === l.email)) { t.push(l); novas.push(l); }
      }
      return j(201, novas);
    }
    if (q.method === 'PATCH') { for (const x of filtrar(t)) Object.assign(x, b); return j(200); }
    if (q.method === 'DELETE') {
      const sai = new Set(filtrar(t)); db[tabela] = t.filter((x) => !sai.has(x));
      if (tabela === 'turmas') for (const k of ['turma_alunos', 'turma_gestores']) db[k] = db[k].filter((x) => !sai.has(t.find((tt) => tt.id === x.turma_id)));
      return j(200);
    }
    j(405, {});
  });
}).listen(8797);
Object.assign(process.env, { SUPABASE_URL: 'http://localhost:8797', SUPABASE_PUBLISHABLE_KEY: 'k', SUPABASE_SECRET_KEY: 'sb_secret_teste', ARCCORE_PAINEL_LOTE: '25' }); // páginas pequenas para testar a paginação
const painel = (await import('../../api/painel.js')).default;
const chamar = async (tok, query = {}, body) => {
  const res = { s: 0, corpo: null, status(c) { this.s = c; return this; }, json(o) { this.corpo = o; }, setHeader() {} };
  await painel({ method: body ? 'POST' : 'GET', query, body, headers: tok ? { authorization: 'Bearer ' + tok } : {} }, res); return res;
};
const res = [];
const t = async (nome, fn) => { try { const x = await fn(); res.push([nome, x === true, x]); } catch (e) { res.push([nome, false, e.stack]); } };

await t('Sem login → 401', async () => (await chamar(null)).s === 401);
await t('Aluno comum (não gestor) → 403 sem turma', async () => { const r = await chamar('tok-aluno'); return r.s === 403 && r.corpo.erro === 'sem_turma' || JSON.stringify(r); });
await t('Dono vê todas as turmas + "Todos os assinantes" (inclui quem não está em turma, sem o dono)', async () => {
  const r = await chamar('tok-dono'); const ids = r.corpo.turmas.map((x) => x.id); const todos = r.corpo.turmas[0];
  return r.s === 200 && r.corpo.eu.admin && ids.join() === 'todos,t1,t2' && todos.alunos.includes('solto@x.com') && todos.alunos.includes('b1@x.com') && !todos.alunos.includes('dono@x.com') && r.corpo.turmas[1].gestores.join() === 'gestor@fac.edu' || JSON.stringify(r.corpo);
});
await t('Gestor vê só a turma dele, sem a lista de gestores', async () => { const r = await chamar('tok-gestor'); return r.s === 200 && !r.corpo.eu.admin && r.corpo.turmas.length === 1 && r.corpo.turmas[0].id === 't1' && r.corpo.turmas[0].gestores === undefined || JSON.stringify(r.corpo); });
await t('Gestor não abre outra turma nem "Todos os assinantes"', async () => (await chamar('tok-gestor', { turma: 't2' })).s === 403 && (await chamar('tok-gestor', { turma: 'todos' })).s === 403);
await t('Gestor não muda turmas', async () => (await chamar('tok-gestor', {}, { acao: 'alunos', id: 't1', adicionar: 'x@y.com' })).s === 403 && !db.turma_alunos.some((x) => x.email === 'x@y.com'));

let rel;
await t('Relatório da turma (tudo): números da turma', async () => {
  pedidosDocs = []; const r = await chamar('tok-gestor', { turma: 't1' }); rel = r.corpo; const R = rel.resumo;
  return r.s === 200 && R.alunos === 3 && R.comecaram === 2 && R.ativos7 === 1 && R.feitas === 150 && R.acerto === 68 && R.questoes === 61 && pedidosDocs.length >= 3 && pedidosDocs[0].p_desde === null || JSON.stringify([r.s, rel?.resumo, pedidosDocs.length]);
});
await t('Só busca os dados dos alunos da turma (b1 fica de fora)', async () => pedidosDocs.every((p) => !p.p_emails.includes('b1@x.com')));
await t('Alertas: a2 sem estudar há 10 dias e acerto < 60%; a3 sem conta e não começou; a1 em dia', async () => {
  const a = Object.fromEntries(rel.alunos.map((x) => [x.email, x]));
  return a['a2@x.com'].alertas.join('|') === 'Sem estudar há 10 dias|Acerto abaixo de 60%' && a['a3@x.com'].alertas.join() === 'Ainda não começou' && !a['a3@x.com'].temConta && a['a1@x.com'].alertas.length === 0 && rel.resumo.atencao === 2 || JSON.stringify(rel.alunos);
});
await t('Por banco e temas fracos (Quiz de PDF agrupado)', async () => {
  const vb = rel.porBanco.find((b) => b.banco === 'vias-biliares'); const pdf = rel.porBanco.find((b) => b.banco === 'pdf');
  return vb.nome === 'Vias Biliares' && vb.alunos === 2 && pdf?.nome.startsWith('Quiz de PDF') && rel.temasFracos[0].tema === 'Colangite' && rel.temasFracos[0].alunos === 2 || JSON.stringify([rel.porBanco, rel.temasFracos]);
});
await t('Evolução semanal com 12 semanas e a soma das questões', async () => rel.semanas.length === 12 && rel.semanas.reduce((s, x) => s + x.feitas, 0) === 140 || JSON.stringify(rel.semanas));
await t('Período de 30 dias corta dias e respostas antigas', async () => { const r = await chamar('tok-gestor', { turma: 't1', dias: 30 }); return r.corpo.resumo.feitas === 140 && r.corpo.periodo === 30 && !!pedidosDocs.at(-1).p_desde || JSON.stringify(r.corpo.resumo); });
await t('Relatório individual: números, comparação com a turma e atividade de 60 dias', async () => {
  const r = await chamar('tok-gestor', { turma: 't1', aluno: 'A1@x.com' }); const x = r.corpo;
  return r.s === 200 && x.aluno.email === 'a1@x.com' && x.aluno.feitas === 100 && x.aluno.acerto === 80 && x.aluno.questoes === 41 && x.turmaMedia.alunos === 3 && x.atividade.length === 60 && x.atividade.at(-1).feitas === 20
    && x.porBanco[0].mediaTurma === 68 && x.posicaoVolume === 1 && x.temasFracos.length === 2 || JSON.stringify(x).slice(0, 600);
});
await t('Relatório individual de quem não está na turma → 404', async () => (await chamar('tok-gestor', { turma: 't1', aluno: 'b1@x.com' })).s === 404);
await t('Dono: "Todos os assinantes" funciona', async () => { const r = await chamar('tok-dono', { turma: 'todos' }); return r.s === 200 && r.corpo.resumo.alunos === 5 || JSON.stringify(r.corpo.resumo); });
await t('Dono cria turma, põe alunos (sem repetir) e gestor, e o gestor passa a ver', async () => {
  const c = await chamar('tok-dono', {}, { acao: 'criar', nome: ' Turma C ', instituicao: 'Fac Y' }); const id = c.corpo.turma.id;
  const a = await chamar('tok-dono', {}, { acao: 'alunos', id, adicionar: 'Z1@x.com, z2@x.com\nz1@x.com' });
  await chamar('tok-dono', {}, { acao: 'gestores', id, adicionar: ['outro@fac.edu'] });
  const g = await chamar('tok-outro');
  return c.corpo.turma.nome === 'Turma C' && a.corpo.adicionados === 2 && g.s === 200 && g.corpo.turmas[0].alunos.join() === 'z1@x.com,z2@x.com' || JSON.stringify([c.corpo, a.corpo, g.corpo]);
});
await t('E-mail inválido é recusado', async () => { const r = await chamar('tok-dono', {}, { acao: 'alunos', id: 't1', adicionar: 'nao-e-email' }); return r.s === 400 || r.s; });
await t('Dono tira aluno e apaga turma', async () => {
  await chamar('tok-dono', {}, { acao: 'alunos', id: 't1', remover: ['a3@x.com'] });
  await chamar('tok-dono', {}, { acao: 'apagar', id: 't2' });
  const r = await chamar('tok-dono'); return r.corpo.turmas.find((x) => x.id === 't1').alunos.length === 2 && !r.corpo.turmas.some((x) => x.id === 't2') || JSON.stringify(r.corpo.turmas);
});
srv.close();
let f = 0; for (const [n, ok, x] of res) { console.log(`${ok ? 'OK   ' : 'FALHOU'} ${n}${ok ? '' : ' -> ' + x}`); if (!ok) f++; }
console.log(`\n${res.length - f} de ${res.length} testes do painel passaram.`); process.exit(f ? 1 : 0);
