// Supabase falso para testar o site próprio sem internet: login, tabela "docs" (no máximo 1.000 linhas por pedido,
// como o de verdade) e Storage. Fica em window.__sb para os testes conferirem o que foi gravado.
(() => {
  const linhas = new Map(); // `${colecao}/${id}` -> {colecao,id,dados}
  const arquivos = new Map();
  const bancos = ['cirurgia-vascular-2', 'cirurgia-colon-reto', 'cirurgia-estomago', 'cirurgia-pancreas', 'tumores-pele-sarcomas', 'vias-biliares', 'uro-oncologia', 'cirurgia-toracica'];
  const em = new Date(Date.now() - 3 * 864e5).toISOString();
  for (const b of bancos) for (let n = 1; n <= 150; n++) linhas.set(`respostas/${b}__${n}`, { colecao: 'respostas', id: `${b}__${n}`, dados: { banco: b, n, tema: 'T', subtema: '', marcada: 'A', gabarito: 'A', acertou: n % 3 !== 0, primeira: true, tentativas: 1, acertos: 1, em } });
  for (let g = 0; g < 30; g++) for (let n = 1; n <= 10; n++) linhas.set(`respostas/pdf-x${g}__${n}`, { colecao: 'respostas', id: `pdf-x${g}__${n}`, dados: { banco: 'pdf-x' + g, n, acertou: true, em } });
  let sessao = sessionStorage.getItem('sb-falso') ? JSON.parse(sessionStorage.getItem('sb-falso')) : null;
  const S = window.__sb = { linhas, arquivos, pedidos: 0, maiorPagina: 0, acessos: new Map(JSON.parse(sessionStorage.getItem('sb-acessos') || '[]')) };
  S.liberar = (email, extra = {}) => { S.acessos.set(email, { ativo: true, papel: 'aluno', ...extra }); sessionStorage.setItem('sb-acessos', JSON.stringify([...S.acessos])); };
  const tabelaAcessos = () => ({
    select: () => ({ maybeSingle: async () => ({ data: sessao ? S.acessos.get(sessao.user.email) || null : null, error: null }) }),
  });
  S.saldo = 3;
  const tabelaCreditos = () => ({ select: () => ({ maybeSingle: async () => ({ data: sessao ? { saldo: S.saldo } : null, error: null }) }) });
  const tabela = () => {
    const f = []; let de = 0, ate = Infinity; let op = 'select', valor = null;
    const q = {
      select: () => q, order: () => q,
      eq: (c, v) => { f.push([c, v]); return q; },
      range: (a, b) => { de = a; ate = b; return q; },
      upsert: (v) => { op = 'upsert'; valor = v; return q; },
      delete: () => { op = 'delete'; return q; },
      then: (ok, falha) => Promise.resolve().then(() => {
        S.pedidos++;
        if (!sessao) return { data: null, error: { message: 'JWT expired' } };
        if (op === 'upsert') { linhas.set(`${valor.colecao}/${valor.id}`, JSON.parse(JSON.stringify(valor))); return { data: null, error: null }; }
        const sel = [...linhas.values()].filter((r) => f.every(([c, v]) => r[c] === v)).sort((a, b) => (a.id < b.id ? -1 : 1));
        if (op === 'delete') { for (const r of sel) linhas.delete(`${r.colecao}/${r.id}`); return { data: null, error: null }; }
        const pag = sel.slice(de, Math.min(ate + 1, de + 1000)); S.maiorPagina = Math.max(S.maiorPagina, pag.length);
        return { data: pag.map((r) => ({ id: r.id, dados: r.dados })), error: null };
      }).then(ok, falha),
    };
    return q;
  };
  window.supabase = {
    createClient: () => ({
      auth: {
        getSession: async () => ({ data: { session: sessao } }),
        signInWithPassword: async ({ email, password }) => {
          if (password !== 'senha-certa') return { data: {}, error: { message: 'Invalid login credentials' } };
          sessao = { access_token: 'tok', user: { id: 'u1', email } }; sessionStorage.setItem('sb-falso', JSON.stringify(sessao));
          return { data: { session: sessao }, error: null };
        },
        signUp: async () => ({ data: {}, error: null }),
        resetPasswordForEmail: async () => ({ data: {}, error: null }),
        updateUser: async () => ({ data: {}, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async () => { sessao = null; sessionStorage.removeItem('sb-falso'); },
      },
      from: (t) => (t === 'acessos' ? tabelaAcessos() : t === 'creditos' ? tabelaCreditos() : tabela()),
      storage: { from: () => ({
        upload: async (id, file) => { arquivos.set(id, file); return { data: { path: id }, error: null }; },
        remove: async (ids) => { ids.forEach((i) => arquivos.delete(i)); return { data: null, error: null }; },
      }) },
    }),
  };
})();
