import re, json, sys
src, out = sys.argv[1], sys.argv[2]
raw = [l.rstrip() for l in open(src, encoding='utf-8')]
NOISE = [r'^Edição auditada · .* material educacional$', r'^\d{1,3}$', r'^ARCCORE — R\+ DE CIRURGIA$', r'^ESTÔMAGO · 150 QUESTÕES R\+ / TE-CBC$']
L = [l.strip() for l in raw if l.strip() and not any(re.match(p, l.strip()) for p in NOISE)]
BLOCOS = [(1,12,'Anatomia e fisiologia'),(13,30,'H. pylori e doença ulcerosa péptica'),(31,48,'Complicações agudas da úlcera péptica'),(49,64,'Cirurgia da úlcera e complicações pós-gastrectomia'),(65,71,'Síndrome de Zollinger-Ellison'),(72,107,'Adenocarcinoma gástrico'),(108,121,'Câncer gástrico precoce e junção esofagogástrica'),(122,137,'Tumor estromal gastrointestinal (GIST)'),(138,143,'Tumores neuroendócrinos gástricos'),(144,150,'Linfomas gástricos')]
NOMES = {b[2] for b in BLOCOS}
def bloco(n): return next(b[2] for b in BLOCOS if b[0] <= n <= b[1])
# remove block headings
L2 = []
for l in L:
    if l in NOMES or re.match(r'^(Questões|Comentários) \d{3}–\d{3}$', l): continue
    L2.append(l)
L = L2
def join(lines):
    o = ''; prev = ''
    for l in lines:
        if not o: o = l; prev = l; continue
        if prev.endswith('‐'): o = o[:-1] + l
        elif re.match(r'^(•|→|[✓◆◇] |\[R\d+\]|[A-Za-z_À-ú0-9.\-]+\.pdf · |“)', l) or (len(prev) < 100 and re.search(r'[.:;!?”")]$', prev)):
            o += '\n' + l
        else: o += ' ' + l
        prev = l
    return o.strip()
p1 = next(i for i, l in enumerate(L) if l == 'PARTE I — QUESTÕES 01 A 150')
p2 = next(i for i, l in enumerate(L) if l == 'PARTE II — GABARITO COMENTADO 01 A 150')
rel = max(i for i, l in enumerate(L) if l == 'RELATÓRIO FINAL DE AUDITORIA')
heads = [i for i in range(p1, p2) if re.match(r'^QUESTÃO \d{3}$', L[i])] + [p2]
Q = {}
for a, b in zip(heads, heads[1:]):
    n = int(L[a].split()[1]); blk = L[a+1:b]
    ia = next(i for i, l in enumerate(blk) if l.startswith('A) '))
    alts, cur = {}, None
    for l in blk[ia:]:
        m = re.match(r'^([A-E])\) (.*)', l)
        if m and (cur is None or ord(m.group(1)) == ord(cur) + 1): cur = m.group(1); alts[cur] = [m.group(2)]
        else: alts[cur].append(l)
    assert list(alts) == list('ABCDE'), n
    Q[n] = {'n': n, 'enunciado': join(blk[:ia]), 'alternativas': {k: join(v).replace('\n', ' ') for k, v in alts.items()}}
heads = [i for i in range(p2, rel) if re.match(r'^QUESTÃO \d{3}$', L[i]) and L[i+1].startswith('GABARITO ')] + [rel]
SEC = ['1. GABARITO', '2. RACIOCÍNIO', '3. FUNDAMENTAÇÃO', '4. EVIDÊNCIAS', '5. ANÁLISE', '6. PEGADINHAS', '7. PÉROLA', '8. RESUMO']
for a, b in zip(heads, heads[1:]):
    n = int(L[a].split()[1]); q = Q[n]
    q['gabarito'] = re.match(r'^GABARITO ([A-E])$', L[a+1]).group(1)
    blk = L[a+2:b]
    i1 = next(j for j, l in enumerate(blk) if l.startswith(SEC[0]))
    tl = ' '.join(blk[:i1])
    tm = re.match(r'^(.*) · nível (.*)$', tl); assert tm, (n, tl)
    q['tema'] = bloco(n) + ' — ' + tm.group(1).strip()
    q['nivel'] = tm.group(2).strip().capitalize()
    q['perfil'] = 'R+/TE-CBC'
    idx = [next(j for j in range(len(blk)) if blk[j].startswith(s)) for s in SEC]
    assert idx == sorted(idx), n
    idx.append(len(blk))
    secs = [blk[idx[k]+1:idx[k+1]] for k in range(8)]
    g = join(secs[0])
    assert g.startswith(q['gabarito'] + ')'), (n, g[:40])
    q['raciocinio'] = join(secs[1]); q['apostila'] = join(secs[2]); q['evidencias'] = join(secs[3])
    an, cur = {}, None
    for l in secs[4]:
        mm = re.match(r'^([A-E])\) (.*)', l)
        if mm and mm.group(1) != q['gabarito'] and mm.group(1) not in an and (cur is None or mm.group(1) > cur): cur = mm.group(1); an[cur] = [mm.group(2)]
        elif cur: an[cur].append(l)
    q['analise'] = {k: join(v).replace('\n', ' ') for k, v in an.items()}
    assert len(an) == 4, (n, list(an))
    q['pegadinhas'] = join(secs[5]); q['perola'] = join(secs[6]); q['resumo'] = join(secs[7])
assert sorted(Q) == list(range(1, 151))
order = ['n','enunciado','alternativas','gabarito','tema','nivel','perfil','raciocinio','apostila','evidencias','analise','pegadinhas','perola','resumo']
qs = [{k: Q[k][k2] if False else Q[k][k2] for k2 in order} for k in sorted(Q)] if False else [{k2: Q[k][k2] for k2 in order} for k in sorted(Q)]
json.dump(qs, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(qs))
