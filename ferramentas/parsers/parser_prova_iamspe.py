import re, json, sys
# Parser do PDF "ARCCORE IAMSPE 2026 — 60 questões comentadas" (prova real, uma questão por página).
# Página: "QUESTÃO NN | Título", enunciado, A)–E), "GABARITO: X | ...", "RACIOCÍNIO E REVISÃO", "ANÁLISE DAS ALTERNATIVAS",
# caixas "ATENÇÃO — ..." (ressalvas sobre o gabarito) e "PONTO DE PROVA". Referências [n] no fim do PDF.
# Uso: pdftotext <PDF> prova.txt && python3 parser_prova_iamspe.py prova.txt bancos/prova-iamspe-2026.json
src, out = sys.argv[1], sys.argv[2]
NOISE = [r'^IAMSPE 2026 • Gabarito', r'^ARCCORE$', r'^R\+ DE CIRURGIA$', r'^ARCCORE / R\+ DE CIRURGIA', r'^\d{1,2}$']
BLOCOS = [(1, 7, 'Trauma, queimaduras e hérnias'), (8, 14, 'Técnica operatória e cirurgia digestiva'), (15, 20, 'Cirurgia pediátrica'),
          (21, 26, 'Cirurgia plástica'), (27, 33, 'Cirurgia torácica e cardiovascular'), (34, 40, 'Cirurgia vascular'), (41, 47, 'Urologia'),
          (48, 54, 'Cabeça e pescoço'), (55, 60, 'Terapia intensiva e neurocirurgia')]
NOMES = {b for _, _, b in BLOCOS} | {'REFERÊNCIAS'}
raw = [l.replace('\f', '').strip() for l in open(src, encoding='utf-8')]
L = [l for l in raw if l and l not in NOMES and not any(re.match(p, l) for p in NOISE)]
def junta(ls):
    o = ''
    for l in ls:
        if not o: o = l
        elif o.endswith('-') and not o.endswith(' -'): o = o + l
        else: o += ' ' + l
    return re.sub(r'\s+', ' ', o).strip()
# referências
ir = max(i for i, l in enumerate(L) if l == 'Referências selecionadas')
REF, cur = {}, None
for l in L[ir + 1:]:
    m = re.match(r'^\[(\d+)\] (.*)', l)
    if m: cur = int(m.group(1)); REF[cur] = [m.group(2)]
    elif cur: REF[cur].append(l)
def refTxt(k):
    ls = REF[k]; txt, urls = [], []
    for l in ls:
        if re.match(r'^https?://', l) or (urls and not ' ' in l and not txt[-1:] == ['']): (urls.append(l) if re.match(r'^https?://', l) else urls.__setitem__(-1, urls[-1] + l))
        else: txt.append(l)
    return f"• [{k}] {junta(txt)} " + ' '.join(u.rstrip(' ;') for u in urls)
heads = [i for i, l in enumerate(L) if re.match(r'^QUESTÃO \d{2} \|', l) and i < ir]
heads.append(ir)
Q = []
for a, b in zip(heads, heads[1:]):
    blk = L[a:b]
    n = int(blk[0].split()[1])
    ia = next(i for i, l in enumerate(blk) if l.startswith('A) '))
    t1 = blk[0].split('|', 1)[1].strip(); ie = 1
    if len(blk[1]) < 45 and not re.search(r'[.?:]$', blk[1]) and ia > 2: t1 += ' ' + blk[1]; ie = 2
    ig = next(i for i, l in enumerate(blk) if l.startswith('GABARITO: '))
    alts, c = {}, None
    for l in blk[ia:ig]:
        m = re.match(r'^([A-E])\) (.*)', l)
        if m and (c is None or ord(m.group(1)) == ord(c) + 1): c = m.group(1); alts[c] = [m.group(2)]
        else: alts[c].append(l)
    assert list(alts) == list('ABCDE'), n
    gab = blk[ig].split()[1]
    irr = blk.index('RACIOCÍNIO E REVISÃO'); ian = blk.index('ANÁLISE DAS ALTERNATIVAS')
    rac = junta(blk[irr + 1:ian])
    resto = blk[ian + 1:]
    ip = next(i for i, l in enumerate(resto) if l.startswith('PONTO DE PROVA'))
    ats = [i for i, l in enumerate(resto) if l.startswith('ATENÇÃO')]
    fim_an = ats[0] if ats else ip
    an, ck = {}, None
    for l in resto[:fim_an]:
        m = re.match(r'^((?:[A-E](?:, | e ))*[A-E]): (.*)', l)
        if m: ck = re.findall(r'[A-E]', m.group(1)); an[tuple(ck)] = [m.group(2)]
        else: an[tuple(ck)].append(l)
    analise = {}
    for ks, v in an.items():
        t = junta(v); t = t[0].upper() + t[1:]
        for k in ks: analise[k] = t
    assert set(analise) == set('ABCDE'), (n, list(analise))
    ress = []
    for j, i0 in enumerate(ats):
        i1 = ats[j + 1] if j + 1 < len(ats) else (ip if ip > i0 else len(resto))
        t = junta(resto[i0:i1])
        tk = t.split(' '); k = next(i for i, w in enumerate(tk) if re.search(r'[a-zà-ú]', w))
        # o texto da caixa começa com artigo ("O peso", "A EAU orienta") ou letra de alternativa ("C não significa")
        art = [j for j in range(2, k) if tk[j] in ('O', 'A')]
        if art: k = art[-1]
        elif re.match(r'^[A-E]$', tk[k - 1]): k -= 1
        cab = ' '.join(tk[:k]).replace('ATENÇÃO — ', '').replace('ATENÇÃO', '').strip(' —')
        cab = cab[:1] + cab[1:].lower() if cab else 'Atenção'
        ress.append(f"{cab}: {' '.join(tk[k:])}")
    fp = next((i for i in ats if i > ip), len(resto))
    per = junta(resto[ip:fp])[len('PONTO DE PROVA'):].strip()
    refs = sorted({int(x) for x in re.findall(r'\[(\d+)\]', rac + ' ' + ' '.join(analise.values()) + ' ' + ' '.join(ress))})
    rac = re.sub(r'\s*\[\d+\]', '', rac).strip()
    bloco = next(nm for i0, i1, nm in BLOCOS if i0 <= n <= i1)
    q = {'n': n, 'enunciado': junta(blk[ie:ia]), 'alternativas': {k: junta(v) for k, v in alts.items()}, 'gabarito': gab,
         'tema': bloco + ' — ' + t1.replace(' — ', ': '), 'perfil': 'IAMSPE', 'prova': 'IAMSPE 2026',
         'raciocinio': rac, 'analise': analise, 'perola': per}
    if ress: q['ressalva'] = '\n'.join('• ' + r for r in ress)
    if refs: q['evidencias'] = '\n'.join(refTxt(k) for k in refs)
    Q.append(q)
assert [q['n'] for q in Q] == list(range(1, 61)), [q['n'] for q in Q]
json.dump(Q, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(Q), 'questões;', sum('ressalva' in q for q in Q), 'com ressalva;', sum('evidencias' in q for q in Q), 'com referência')
