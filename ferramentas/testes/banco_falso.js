try { localStorage.setItem('questr-tour', '1'); } catch {}
// Banco falso que imita a API do banco do artifact: teto de 1.000 por consulta, where ==/in/not-in, onSnapshot.
// Já vem com 1.500 respostas (8 bancos x 150 + 300 de quizzes gerados) para testar o fim do teto.
(() => {
  const store = new Map(); // path -> data
  const LIM = 1000;
  window.__store = store; window.__writes = 0; window.__erros = [];
  // 1.500 respostas falsas: 8 bancos principais x 150 + 300 de quizzes gerados
  const bancos = ['cirurgia-vascular-2', 'cirurgia-colon-reto', 'cirurgia-estomago', 'cirurgia-pancreas', 'tumores-pele-sarcomas', 'vias-biliares', 'uro-oncologia', 'cirurgia-toracica'];
  const em = new Date(Date.now() - 3 * 864e5).toISOString();
  for (const b of bancos) for (let n = 1; n <= 150; n++) store.set(`respostas/${b}__${n}`, { banco: b, n, tema: 'T', subtema: '', marcada: 'A', gabarito: 'A', acertou: n % 3 !== 0, primeira: true, tentativas: 1, acertos: 1, em });
  for (let g = 0; g < 30; g++) for (let n = 1; n <= 10; n++) store.set(`respostas/pdf-x${g}__${n}`, { banco: 'pdf-x' + g, n, acertou: true, em });
  const colDe = (p) => p.split('/').slice(0, -1).join('/');
  const snapDoc = (p) => ({ id: p.split('/').pop(), exists: store.has(p), data: () => store.get(p), metadata: {} });
  function query(col, filtros = [], lim = 100) {
    const run = () => {
      if (lim > LIM) throw { code: 'invalid_argument', message: 'limit > 1000' };
      const docs = [...store.keys()].filter((p) => colDe(p) === col).sort().filter((p) => filtros.every(([f, op, v]) => {
        const x = store.get(p)[f];
        if (op === '==') return x === v; if (op === 'in') return v.includes(x); if (op === 'not-in') return x !== undefined && !v.includes(x); return true;
      })).slice(0, lim);
      return { docs: docs.map(snapDoc), size: docs.length, empty: !docs.length, metadata: {}, docChanges: () => docs.map((p) => ({ type: 'added', doc: snapDoc(p) })) };
    };
    return {
      where: (f, op, v) => query(col, [...filtros, [f, op, v]], lim),
      limit: (n) => query(col, filtros, n),
      orderBy: () => query(col, filtros, lim),
      get: async () => run(),
      onSnapshot: (next, err) => { setTimeout(() => { try { next(run()); } catch (e) { window.__erros.push(col + ':' + e.code); err && err(e); } }, 5); return () => {}; },
      doc: (id) => docRef(col + '/' + (id || Math.random().toString(36).slice(2))),
    };
  }
  function docRef(p) {
    return {
      id: p.split('/').pop(), path: p,
      get: async () => snapDoc(p),
      set: async (d) => { window.__writes++; store.set(p, JSON.parse(JSON.stringify(d))); },
      update: async (d) => { store.set(p, { ...store.get(p), ...d }); },
      delete: async () => { store.delete(p); },
      onSnapshot: (next) => { setTimeout(() => next(snapDoc(p)), 5); return () => {}; },
      collection: (c) => query(p + '/' + c),
    };
  }
  const db = { collection: (c) => query(c), doc: (p) => docRef(p) };
  window.__baixados = [];
  const downloads = { save: async ({ filename, data }) => { window.__baixados.push({ filename, texto: await data.text() }); } };
  window.claude = { use: async (n) => (n === 'db' ? db : n === 'downloads' ? downloads : null) };
})();
