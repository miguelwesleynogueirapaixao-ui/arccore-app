  // ---------- início: painel de hoje ----------
  function painelHoje() {
    const d = S.dias.get(hoje()) || {}; const feitas = d.feitas || 0; const base = S.cfgG.metaDiaria || 20;
    const atraso = atrasoMeta(); const meta = base + atraso;
    const seq = sequencia();
    const due = S.bancos.map((b) => ({ b, n: devidas(b).length })).filter((x) => x.n);
    const totalDue = due.reduce((a, x) => a + x.n, 0);
    const totalAtras = S.bancos.reduce((a, b) => a + atrasadas(b), 0);
    const metaSel = el('select', { id: 'meta-sel', 'aria-label': 'Meta diária de questões' }, [10, 20, 30, 40, 50, 80, 100].map((v) => el('option', { value: String(v), selected: v === base, text: `Meta: ${v}/dia` })));
    metaSel.addEventListener('change', () => { salvarMeta(parseInt(metaSel.value, 10)); renderInicio(); });
    const ult7 = []; for (let i = 6; i >= 0; i--) { const dd = addDias(hoje(), -i); const f = S.dias.get(dd)?.feitas || 0; ult7.push({ dd, f }); }
    const DS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    return el('div', { class: 'today' },
      el('div', { class: 'tcell' },
        el('span', { class: 'eyebrow', text: 'Hoje' }),
        el('div', { class: 'big' }, el('span', { class: 'num', text: String(feitas) }), el('span', { class: 'of', text: ` / ${meta} questões` })),
        el('div', { class: 'mbar', role: 'img', 'aria-label': `${feitas} de ${meta} questões hoje` }, el('div', { class: feitas >= meta ? 'lvl-hi' : '', style: `width:${Math.min(100, pct(feitas, meta))}%` })),
        el('div', { class: 'trow2' }, el('span', { class: 'sub', text: feitas >= meta ? 'Meta cumprida.' : `Faltam ${meta - feitas}.` }), metaSel),
        atraso ? el('span', { class: 'sub acum' }, `Inclui ${atraso} ${atraso === 1 ? 'questão acumulada' : 'questões acumuladas'} de dias anteriores. `,
          el('button', { class: 'linkbtn', onclick: colocarEmDias, text: 'Colocar em dias' }), ' · ',
          el('button', { class: 'linkbtn', onclick: () => { if (confirm(`Zerar as ${atraso} questões acumuladas? A meta de hoje volta para ${base}.`)) zerarAtraso(); }, text: 'Zerar' })) : null),
      el('div', { class: 'tcell' },
        el('span', { class: 'eyebrow', text: 'Sequência' }),
        el('div', { class: 'big' }, chamaEl(seq, 'big-ch'), el('span', { class: 'num', text: String(seq) }), el('span', { class: 'of', text: seq === 1 ? ' dia seguido' : ' dias seguidos' })),
        el('div', { class: 'week' }, ult7.map(({ dd, f }) => { const [y, m, x] = dd.split('-').map(Number); const wd = new Date(y, m - 1, x).getDay();
          return el('span', { class: 'wd' + (f >= base ? ' full' : f ? ' some' : ''), title: `${fmtCurto(dd)}: ${f} questões` }, DS[wd]); })),
        el('span', { class: 'sub', text: seq && !estudouHoje() ? 'Estude hoje para não apagar a chama.' : 'Cheio: meta cumprida no dia' }),
        (() => { const nv = nivelDe(xpTotal()); return el('button', { class: 'linkbtn gm-lv', onclick: abrirCarreira }, 'Nível: ', el('b', { text: nv.nome }), nv.prox ? ` · faltam ${nv.falta} pts` : ''); })()),
      el('div', { class: 'tcell' },
        el('span', { class: 'eyebrow', text: 'Revisão espaçada' }),
        el('div', { class: 'big' }, el('span', { class: 'num', text: String(totalDue) }), el('span', { class: 'of', text: totalDue === 1 ? ' questão para hoje' : ' questões para hoje' })),
        totalAtras ? el('span', { class: 'sub acum' }, `${totalAtras} ${totalAtras === 1 ? 'ficou' : 'ficaram'} de dias anteriores e continua${totalAtras === 1 ? '' : 'm'} na fila até você revisar. `,
          el('button', { class: 'linkbtn', onclick: colocarEmDias, text: 'Colocar em dias' })) : null,
        totalDue ? el('div', { class: 'actions' }, due.map((x) => el('button', { class: 'btn primary sm', onclick: () => iniciar(x.b.id, 'revisao', 'aleatorio'), text: `${x.b.titulo} (${x.n})` })))
          : el('span', { class: 'sub', text: 'Nada pendente. Erros voltam em 1, 3, 7, 15, 30, 60 e 120 dias, e depois a cada 120.' }),
        (() => { const nc = contaCardsHoje(); return nc ? el('span', { class: 'sub fc-hoje' }, `+ ${nc} ${nc === 1 ? 'flashcard' : 'flashcards'} dos seus erros. `, el('button', { class: 'linkbtn', onclick: () => iniciarCards(filaCards().todos), text: 'Revisar cartões' })) : null; })()),
      el('div', { class: 'tcell' },
        el('span', { class: 'eyebrow', text: 'Caderno de erros' }),
        el('div', { class: 'big' }, el('span', { class: 'num', text: String([...S.notas.values()].filter((n) => banco(n.banco)).length) }), el('span', { class: 'of', text: ' anotações' })),
        el('button', { class: 'btn sm', onclick: () => go('caderno'), text: 'Abrir caderno' })));
  }
