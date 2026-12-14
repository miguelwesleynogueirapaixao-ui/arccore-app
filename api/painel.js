// Painel do gestor (/painel): relatórios da turma e de cada aluno, a partir do banco de dados do app.
// Quem pode ver:
//  - o dono (papel 'admin' na tabela acessos): todas as turmas, mais "Todos os assinantes"; só ele cria e muda turmas;
//  - o gestor (e-mail em turma_gestores): só as turmas em que foi indicado, sem poder mudar nada.
// Pedidos (sempre com o login no cabeçalho Authorization):
//  GET  /api/painel                                  -> quem sou e as turmas que posso ver
//  GET  /api/painel?turma=<id>&dias=30               -> relatório da turma (dias = período; 0 ou vazio = tudo)
//  GET  /api/painel?turma=<id>&aluno=<email>&dias=30 -> relatório individual (com a média da turma ao lado)
//  POST /api/painel {acao, ...}                      -> só o dono: criar, editar, apagar, alunos, gestores
import fs from 'node:fs'; import path from 'node:path';
import { quemEsta } from './_acesso.js';
import { rest, temChaveSecreta } from './_servidor.js';
import { resumoAluno, relatorioTurma, relatorioAluno, diaBR } from './_relatorio.js';

export const TODOS = 'todos';
const LOTE = Number(process.env.ARCCORE_PAINEL_LOTE) || 1000; // o Supabase devolve no máximo 1.000 linhas por pedido
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const enc = encodeURIComponent;
const lista = (v) => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[\s,;]+/)).map((e) => String(e).trim().toLowerCase()).filter(Boolean))];

let titulosCache = null;
function titulos() {
  if (titulosCache) return titulosCache;
  try {
    const idx = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'bancos', 'index.json'), 'utf8'));
    titulosCache = Object.fromEntries(idx.bancos.map((b) => [b.id, b.titulo || b.id]));
  } catch { titulosCache = {}; }
  titulosCache.pdf = 'Quiz de PDF (questões geradas)'; titulosCache.iamspe = 'Engenharia Reversa (questões geradas)';
  return titulosCache;
}

async function turmasVisiveis(q) {
  let ids = null;
  if (!q.admin) {
    const g = await rest(`turma_gestores?email=eq.${enc(q.email)}&select=turma_id`);
    ids = g.map((x) => x.turma_id);
    if (!ids.length) return [];
  }
  const filtro = ids ? `&id=in.(${ids.map(enc).join(',')})` : '';
  const turmas = await rest(`turmas?select=id,nome,instituicao,criado${filtro}&order=nome`);
  if (!turmas.length) return [];
  const inn = `turma_id=in.(${turmas.map((t) => enc(t.id)).join(',')})`;
  const [al, ge] = await Promise.all([rest(`turma_alunos?${inn}&select=turma_id,email&order=email`), q.admin ? rest(`turma_gestores?${inn}&select=turma_id,email&order=email`) : []]);
  return turmas.map((t) => ({ ...t, alunos: al.filter((x) => x.turma_id === t.id).map((x) => x.email), gestores: q.admin ? ge.filter((x) => x.turma_id === t.id).map((x) => x.email) : undefined }));
}

async function todosAssinantes() {
  const [ac, al] = await Promise.all([rest('acessos?select=email,papel&papel=neq.admin&order=email'), rest('turma_alunos?select=email')]);
  return { id: TODOS, nome: 'Todos os assinantes', instituicao: null, alunos: lista([...ac.map((x) => x.email), ...al.map((x) => x.email)]).sort() };
}

async function buscarTurma(q, id) {
  if (id === TODOS) return q.admin ? todosAssinantes() : null;
  return (await turmasVisiveis(q)).find((t) => t.id === id) || null;
}

export async function dadosAlunos(emails, desde) {
  const linhas = [];
  if (!emails.length) return { linhas, contas: [] };
  for (let off = 0; ; off += LOTE) {
    const pg = await rest(`rpc/painel_docs?limit=${LOTE}&offset=${off}`, { metodo: 'POST', corpo: { p_emails: emails, p_desde: desde } });
    linhas.push(...pg);
    if (pg.length < LOTE) break;
  }
  const contas = await rest('rpc/painel_contas', { metodo: 'POST', corpo: { p_emails: emails } });
  return { linhas, contas };
}

async function montar(turma, dias, so = null) {
  const hoje = diaBR();
  const desde = dias > 0 ? new Date(Date.parse(hoje + 'T03:00:00Z') - (dias - 1) * 864e5).toISOString() : null;
  const { linhas, contas } = await dadosAlunos(turma.alunos, desde);
  const porEmail = new Map(turma.alunos.map((e) => [e, []]));
  for (const l of linhas) porEmail.get(l.email)?.push(l);
  const contaDe = new Map(contas.map((c) => [c.email, c]));
  const resumos = turma.alunos.map((e) => resumoAluno(e, porEmail.get(e), { hoje, conta: contaDe.get(e) || null }));
  const base = { id: turma.id, nome: turma.nome, instituicao: turma.instituicao };
  const rel = relatorioTurma(base, resumos, { titulos: titulos(), hoje });
  rel.periodo = dias > 0 ? dias : 0;
  if (!so) return rel;
  const a = resumos.find((r) => r.email === so);
  const ra = relatorioAluno(a, rel, { titulos: titulos(), hoje });
  ra.periodo = rel.periodo;
  return ra;
}

async function mudar(b) {
  const id = String(b.id || '');
  switch (b.acao) {
    case 'criar': {
      const nome = String(b.nome || '').trim(); if (!nome) throw Object.assign(new Error('Dê um nome à turma.'), { status: 400 });
      const [t] = await rest('turmas', { metodo: 'POST', prefer: 'return=representation', corpo: { nome, instituicao: String(b.instituicao || '').trim() || null } });
      return { turma: t };
    }
    case 'editar': {
      const nome = String(b.nome || '').trim(); if (!nome) throw Object.assign(new Error('Dê um nome à turma.'), { status: 400 });
      await rest(`turmas?id=eq.${enc(id)}`, { metodo: 'PATCH', corpo: { nome, instituicao: String(b.instituicao || '').trim() || null } });
      return {};
    }
    case 'apagar': await rest(`turmas?id=eq.${enc(id)}`, { metodo: 'DELETE' }); return {};
    case 'alunos': case 'gestores': {
      const tabela = b.acao === 'alunos' ? 'turma_alunos' : 'turma_gestores';
      const add = lista(b.adicionar), rem = lista(b.remover);
      const ruins = add.filter((e) => !EMAIL.test(e));
      if (ruins.length) throw Object.assign(new Error('E-mail inválido: ' + ruins.join(', ')), { status: 400 });
      if (add.length) await rest(`${tabela}?on_conflict=turma_id,email`, { metodo: 'POST', prefer: 'resolution=ignore-duplicates', corpo: add.map((email) => ({ turma_id: id, email })) });
      if (rem.length) await rest(`${tabela}?turma_id=eq.${enc(id)}&email=in.(${rem.map(enc).join(',')})`, { metodo: 'DELETE' });
      return { adicionados: add.length, removidos: rem.length };
    }
    default: throw Object.assign(new Error('Ação desconhecida.'), { status: 400 });
  }
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (!temChaveSecreta()) { res.status(503).json({ erro: 'config', mensagem: 'Falta SUPABASE_SECRET_KEY na Vercel.' }); return; }
  const q = await quemEsta(req).catch(() => null);
  if (!q) { res.status(401).json({ erro: 'unauthorized', mensagem: 'Entre de novo.' }); return; }
  try {
    if (req.method === 'POST') {
      if (!q.admin) { res.status(403).json({ erro: 'proibido', mensagem: 'Só o dono pode mudar turmas.' }); return; }
      res.status(200).json({ ok: true, ...(await mudar(req.body || {})) });
      return;
    }
    if (req.method !== 'GET') { res.status(405).json({ erro: 'metodo' }); return; }
    const id = String(req.query.turma || '');
    if (!id) {
      const turmas = await turmasVisiveis(q);
      if (!q.admin && !turmas.length) { res.status(403).json({ erro: 'sem_turma', mensagem: 'Este e-mail não é gestor de nenhuma turma.' }); return; }
      if (q.admin) turmas.unshift(await todosAssinantes());
      res.status(200).json({ eu: { email: q.email, admin: q.admin }, turmas: turmas.map((t) => ({ ...t, alunos: t.alunos })) });
      return;
    }
    const turma = await buscarTurma(q, id);
    if (!turma) { res.status(403).json({ erro: 'proibido', mensagem: 'Você não tem acesso a esta turma.' }); return; }
    const dias = Math.max(0, Math.min(3650, Number(req.query.dias) || 0));
    const aluno = req.query.aluno ? String(req.query.aluno).toLowerCase() : null;
    if (aluno && !turma.alunos.includes(aluno)) { res.status(404).json({ erro: 'aluno', mensagem: 'Este aluno não está na turma.' }); return; }
    res.status(200).json(await montar(turma, dias, aluno));
  } catch (e) {
    console.error('[painel]', e.message);
    res.status(e.status && e.status < 500 ? e.status : 500).json({ erro: 'falha', mensagem: e.message });
  }
}
