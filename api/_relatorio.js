// Contas do painel do gestor: transforma as respostas e os dias de estudo de cada aluno em relatórios.
// Sem acesso a rede aqui (só cálculo), para poder testar com dados falsos.
//  - dias/<AAAA-MM-DD>: {feitas, certas, uso (segundos), porBanco: {<banco>: {f, c}}}  -> volume, acerto e tempo
//  - respostas/<banco>-<n>: a ÚLTIMA resposta de cada questão {banco, n, tema, acertou, primeira, tentativas, em, dominada}
//    -> questões diferentes, acerto na 1ª tentativa, temas fortes e fracos

const FUSO_MS = -3 * 3600e3; // horário de Brasília (o app grava o dia pelo relógio do aparelho)
export const diaBR = (d = new Date()) => new Date(new Date(d).getTime() + FUSO_MS).toISOString().slice(0, 10);
const addDias = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export function segundaDe(ymd) { const w = new Date(ymd + 'T12:00:00Z').getUTCDay(); return addDias(ymd, -((w + 6) % 7)); }
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);

export function nomeBanco(id, titulos = {}) {
  if (titulos[id]) return titulos[id];
  if (/^pdf-/.test(id)) return 'Quiz de PDF (questões geradas)';
  if (/^iamspe/.test(id)) return 'Engenharia Reversa (questões geradas)';
  return id;
}
// Banco "geral" agrupa as questões geradas por IA (cada PDF vira um id diferente).
const grupoBanco = (id) => (/^pdf-/.test(id) ? 'pdf' : /^iamspe/.test(id) ? 'iamspe' : id);

// linhas = [{email, colecao, id, dados}] de um aluno só
export function resumoAluno(email, linhas, { hoje = diaBR(), conta = null } = {}) {
  const dias = linhas.filter((l) => l.colecao === 'dias' && /^\d{4}-\d{2}-\d{2}$/.test(l.id));
  const resps = linhas.filter((l) => l.colecao === 'respostas').map((l) => l.dados || {});
  let feitas = 0, certas = 0, uso = 0, diasEstudo = 0, ultimoDia = null, feitas7 = 0, feitas30 = 0, dias30 = 0;
  const porDia = {}; const porBancoDias = {};
  const d7 = addDias(hoje, -6), d30 = addDias(hoje, -29);
  for (const { id, dados: x = {} } of dias) {
    const f = Number(x.feitas) || 0, c = Number(x.certas) || 0, u = Number(x.uso) || 0;
    feitas += f; certas += c; uso += u;
    if (f > 0) { diasEstudo++; if (!ultimoDia || id > ultimoDia) ultimoDia = id; }
    if (id >= d7) feitas7 += f;
    if (id >= d30) { feitas30 += f; if (f > 0) dias30++; }
    porDia[id] = { f, c, u };
    for (const [b, v] of Object.entries(x.porBanco || {})) {
      const g = grupoBanco(b); const o = (porBancoDias[g] ||= { f: 0, c: 0 });
      o.f += Number(v?.f) || 0; o.c += Number(v?.c) || 0;
    }
  }
  const porBanco = {}; const porTema = {};
  let primeiraOk = 0, dominadas = 0, ultimaResp = null;
  for (const r of resps) {
    const g = grupoBanco(String(r.banco || '?'));
    const b = (porBanco[g] ||= { questoes: 0, certasAgora: 0, primeiraOk: 0 });
    b.questoes++; if (r.acertou) b.certasAgora++; if (r.primeira) { b.primeiraOk++; primeiraOk++; }
    if (r.dominada) dominadas++;
    if (r.em && (!ultimaResp || r.em > ultimaResp)) ultimaResp = r.em;
    const tema = String(r.tema || 'Sem tema').split(' — ')[0].trim() || 'Sem tema';
    const t = (porTema[g + '|' + tema] ||= { banco: g, tema, questoes: 0, primeiraOk: 0 });
    t.questoes++; if (r.primeira) t.primeiraOk++;
  }
  for (const [g, v] of Object.entries(porBancoDias)) Object.assign((porBanco[g] ||= { questoes: 0, certasAgora: 0, primeiraOk: 0 }), { tentativas: v.f, certas: v.c });
  const semanas = {};
  for (const [id, v] of Object.entries(porDia)) { const s = segundaDe(id); const o = (semanas[s] ||= { f: 0, c: 0, u: 0, dias: 0 }); o.f += v.f; o.c += v.c; o.u += v.u; if (v.f > 0) o.dias++; }
  const semAtividade = ultimoDia ? Math.round((Date.parse(hoje) - Date.parse(ultimoDia)) / 864e5) : null;
  return {
    email,
    conta,
    feitas, certas, acerto: pct(certas, feitas), uso, diasEstudo, ultimoDia, ultimaResp, semAtividade,
    feitas7, feitas30, dias30,
    questoes: resps.length, acerto1a: pct(primeiraOk, resps.length), primeiraOk, dominadas,
    porBanco, porTema: Object.values(porTema), porDia, semanas,
  };
}

// Quem precisa de atenção (regras simples e explicadas na tela).
export function alertas(a) {
  const l = [];
  if (!a.feitas && !a.questoes) l.push('Ainda não começou');
  else if (a.semAtividade !== null && a.semAtividade >= 7) l.push(`Sem estudar há ${a.semAtividade} dias`);
  if (a.feitas >= 30 && a.acerto !== null && a.acerto < 60) l.push('Acerto abaixo de 60%');
  return l;
}

const linhaTabela = (a) => ({
  email: a.email, feitas: a.feitas, acerto: a.acerto, questoes: a.questoes, acerto1a: a.acerto1a, dominadas: a.dominadas,
  diasEstudo: a.diasEstudo, dias30: a.dias30, feitas7: a.feitas7, uso: a.uso, ultimoDia: a.ultimoDia,
  ultimoLogin: a.conta?.ultimo_login || null, temConta: !!a.conta, alertas: alertas(a),
});

function semanasRecentes(hoje, n) { const l = []; let s = segundaDe(hoje); for (let i = 0; i < n; i++) { l.unshift(s); s = addDias(s, -7); } return l; }

export function relatorioTurma(turma, alunos, { titulos = {}, hoje = diaBR(), semanas = 12 } = {}) {
  const n = alunos.length;
  const ativos = alunos.filter((a) => a.feitas > 0 || a.questoes > 0);
  const tot = alunos.reduce((o, a) => { o.feitas += a.feitas; o.certas += a.certas; o.uso += a.uso; o.questoes += a.questoes; o.primeiraOk += a.primeiraOk; return o; }, { feitas: 0, certas: 0, uso: 0, questoes: 0, primeiraOk: 0 });
  const ativos7 = alunos.filter((a) => a.feitas7 > 0).length;
  // evolução semanal da turma
  const sem = semanasRecentes(hoje, semanas).map((s) => {
    let f = 0, c = 0, u = 0, quem = 0;
    for (const a of alunos) { const x = a.semanas[s]; if (x) { f += x.f; c += x.c; u += x.u; if (x.f > 0) quem++; } }
    return { semana: s, feitas: f, acerto: pct(c, f), uso: u, alunosAtivos: quem };
  });
  // por banco: soma de todos e média dos alunos que usaram
  const bancos = {};
  for (const a of alunos) for (const [g, v] of Object.entries(a.porBanco)) {
    const o = (bancos[g] ||= { banco: g, nome: nomeBanco(g, titulos), alunos: 0, tentativas: 0, certas: 0, questoes: 0, primeiraOk: 0 });
    o.alunos++; o.tentativas += v.tentativas || 0; o.certas += v.certas || 0; o.questoes += v.questoes; o.primeiraOk += v.primeiraOk;
  }
  const porBanco = Object.values(bancos).map((o) => ({ ...o, acerto: pct(o.certas, o.tentativas), acerto1a: pct(o.primeiraOk, o.questoes) }))
    .sort((x, y) => y.tentativas - x.tentativas);
  // temas: junta os alunos; fracos = pelo menos 10 respostas na turma, menor acerto na 1ª tentativa
  const temas = {};
  for (const a of alunos) for (const t of a.porTema) {
    const o = (temas[t.banco + '|' + t.tema] ||= { banco: t.banco, nomeBanco: nomeBanco(t.banco, titulos), tema: t.tema, questoes: 0, primeiraOk: 0, alunos: 0 });
    o.questoes += t.questoes; o.primeiraOk += t.primeiraOk; o.alunos++;
  }
  const listaTemas = Object.values(temas).map((t) => ({ ...t, acerto1a: pct(t.primeiraOk, t.questoes) }));
  const minimo = Math.max(5, Math.min(10, n * 2));
  const comVolume = listaTemas.filter((t) => t.questoes >= minimo);
  const temasFracos = [...comVolume].sort((x, y) => x.acerto1a - y.acerto1a || y.questoes - x.questoes).slice(0, 10);
  const temasFortes = [...comVolume].sort((x, y) => y.acerto1a - x.acerto1a || y.questoes - x.questoes).slice(0, 5);
  const tabela = alunos.map(linhaTabela).sort((x, y) => (y.feitas - x.feitas) || x.email.localeCompare(y.email));
  return {
    turma, hoje, geradoEm: new Date().toISOString(),
    resumo: {
      alunos: n, comecaram: ativos.length, ativos7,
      feitas: tot.feitas, acerto: pct(tot.certas, tot.feitas), questoes: tot.questoes, acerto1a: pct(tot.primeiraOk, tot.questoes), uso: tot.uso,
      mediaFeitas: n ? Math.round(tot.feitas / n) : 0, mediaUso: n ? Math.round(tot.uso / n) : 0,
      atencao: tabela.filter((l) => l.alertas.length).length,
    },
    semanas: sem, porBanco, temasFracos, temasFortes, temasMinimo: minimo, alunos: tabela,
  };
}

export function relatorioAluno(a, turmaRel, { titulos = {}, hoje = diaBR(), semanas = 12, diasGrafico = 60 } = {}) {
  const sem = semanasRecentes(hoje, semanas).map((s) => { const x = a.semanas[s] || { f: 0, c: 0, u: 0, dias: 0 }; return { semana: s, feitas: x.f, acerto: pct(x.c, x.f), uso: x.u, dias: x.dias }; });
  const atividade = []; for (let i = diasGrafico - 1; i >= 0; i--) { const d = addDias(hoje, -i); const x = a.porDia[d]; atividade.push({ dia: d, feitas: x?.f || 0, certas: x?.c || 0 }); }
  const mediaBanco = Object.fromEntries((turmaRel?.porBanco || []).map((b) => [b.banco, b.acerto]));
  const porBanco = Object.entries(a.porBanco).map(([g, v]) => ({
    banco: g, nome: nomeBanco(g, titulos), tentativas: v.tentativas || 0, acerto: pct(v.certas || 0, v.tentativas || 0),
    questoes: v.questoes, acerto1a: pct(v.primeiraOk, v.questoes), certasAgora: v.certasAgora, mediaTurma: mediaBanco[g] ?? null,
  })).sort((x, y) => y.tentativas - x.tentativas || y.questoes - x.questoes);
  const temas = a.porTema.filter((t) => t.questoes >= 3).map((t) => ({ ...t, nomeBanco: nomeBanco(t.banco, titulos), acerto1a: pct(t.primeiraOk, t.questoes) }));
  const fracos = [...temas].sort((x, y) => x.acerto1a - y.acerto1a || y.questoes - x.questoes).slice(0, 10);
  const fortes = [...temas].sort((x, y) => y.acerto1a - x.acerto1a || y.questoes - x.questoes).slice(0, 5);
  const posicao = turmaRel ? turmaRel.alunos.findIndex((l) => l.email === a.email) + 1 : null;
  return {
    hoje, geradoEm: new Date().toISOString(), turma: turmaRel?.turma || null,
    aluno: { ...linhaTabela(a), criado: a.conta?.criado || null, acerto: a.acerto, certas: a.certas },
    turmaMedia: turmaRel ? { acerto: turmaRel.resumo.acerto, acerto1a: turmaRel.resumo.acerto1a, mediaFeitas: turmaRel.resumo.mediaFeitas, mediaUso: turmaRel.resumo.mediaUso, alunos: turmaRel.resumo.alunos } : null,
    posicaoVolume: posicao || null,
    semanas: sem, atividade, porBanco, temasFracos: fracos, temasFortes: fortes,
  };
}
