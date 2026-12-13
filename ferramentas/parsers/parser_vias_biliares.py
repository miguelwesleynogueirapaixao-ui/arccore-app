import re, json, sys
# Parser do PDF "R+ Cirurgia — Vias Biliares (versão auditada)": Parte I (Perfil/Nível + enunciado + A–E),
# Parte II (QUESTÃO NN — GABARITO: X, Tema/Nível/Perfil, 7 seções) e RELATÓRIO FINAL DE AUDITORIA.
src, out = sys.argv[1], sys.argv[2]
raw = [l.replace('\f', '').rstrip() for l in open(src, encoding='utf-8')]
NOISE = [r'^R\+ CIRURGIA · VIAS BILIARES · 150 QUESTÕES', r'^\d{1,3}$']
L = [l.strip() for l in raw if l.strip() and not any(re.match(p, l.strip()) for p in NOISE)]
BLOCOS = [(1,14,'Anatomia, fisiologia e colelitíase'),(15,36,'Colecistite aguda, formas especiais e complicações'),(37,66,'Colecistectomia segura e lesão iatrogênica'),(67,92,'Coledocolitíase, colangite, pancreatite biliar e esfíncter de Oddi'),(93,114,'Pólipos, adenomiomatose, colangite esclerosante e cistos biliares'),(115,129,'Câncer de vesícula'),(130,150,'Colangiocarcinoma e tumores periampulares')]
def bloco(n): return next(b[2] for b in BLOCOS if b[0] <= n <= b[1])
def join(lines):
    o = ''; prev = ''
    for l in lines:
        if not o: o = l; prev = l; continue
        if re.match(r'^(•|→|Arquivo |“)', l) or (len(prev) < 100 and re.search(r'[.:;!?”")]$', prev)):
            o += '\n' + l
        else: o += ' ' + l
        prev = l
    return o.strip()
p1 = next(i for i, l in enumerate(L) if l == 'PARTE I — QUESTÕES')
p2 = next(i for i, l in enumerate(L) if l == 'PARTE II — GABARITO COMENTADO')
rel = next(i for i, l in enumerate(L) if l == 'RELATÓRIO FINAL DE AUDITORIA')
heads = [i for i in range(p1, p2) if re.match(r'^QUESTÃO \d+$', L[i])] + [p2]
Q = {}
for a, b in zip(heads, heads[1:]):
    n = int(L[a].split()[1]); blk = L[a+1:b]
    assert blk[0].startswith('Perfil:'), (n, blk[0])
    blk = blk[1:]
    ia = next(i for i, l in enumerate(blk) if l.startswith('A) '))
    alts, cur = {}, None
    for l in blk[ia:]:
        m = re.match(r'^([A-E])\) (.*)', l)
        if m and (cur is None or ord(m.group(1)) == ord(cur) + 1): cur = m.group(1); alts[cur] = [m.group(2)]
        else: alts[cur].append(l)
    assert list(alts) == list('ABCDE'), n
    Q[n] = {'n': n, 'enunciado': join(blk[:ia]), 'alternativas': {k: ' '.join(x.strip() for x in v) for k, v in alts.items()}}
heads = [i for i in range(p2, rel) if re.match(r'^QUESTÃO \d+ — GABARITO: [A-E]$', L[i])] + [rel]
SEC = ['1. Raciocínio', '2. Fundamentação', '3. Evidências', '4. Análise', '5. Pegadinhas', '6. Pérola', '7. Resumo']
for a, b in zip(heads, heads[1:]):
    m = re.match(r'^QUESTÃO (\d+) — GABARITO: ([A-E])$', L[a]); n = int(m.group(1)); q = Q[n]
    q['gabarito'] = m.group(2)
    blk = L[a+1:b]
    tl = blk[0]; i = 1
    while not blk[i].startswith('Resposta correta'): tl += ' ' + blk[i]; i += 1
    tm = re.match(r'^Tema: (.*) · Nível: (.*) · Perfil: (.*)$', tl); assert tm, (n, tl)
    t, q['nivel'], q['perfil'] = tm.groups()
    sub = t.split(' — ', 1)[1] if ' — ' in t else t
    q['tema'] = bloco(n) + ' — ' + sub.replace(' — ', ': ')
    idx = [next(j for j in range(len(blk)) if blk[j].startswith(s)) for s in SEC]
    assert idx == sorted(idx), n
    idx.append(len(blk))
    secs = [blk[idx[k]+1:idx[k+1]] for k in range(7)]
    q['raciocinio'] = join(secs[0]); q['apostila'] = join(secs[1]); q['evidencias'] = join(secs[2])
    an, cur = {}, None
    for l in secs[3]:
        mm = re.match(r'^([A-E])\) (.*)', l)
        if mm and mm.group(1) != q['gabarito'] and mm.group(1) not in an and (cur is None or mm.group(1) > cur): cur = mm.group(1); an[cur] = [mm.group(2)]
        elif cur: an[cur].append(l)
    assert len(an) == 4, (n, list(an))
    for k, v in an.items():
        t = ' '.join(x.strip() for x in v); alt = q['alternativas'][k]
        if t.startswith(alt): t = t[len(alt):]
        else:
            j = t.find(' — ', max(0, int(len(alt) * .7)))
            t = t[j:] if j >= 0 else t
        an[k] = re.sub(r'^\s*—\s*', '', t).strip()
    q['analise'] = an
    q['pegadinhas'] = join(secs[4]); q['perola'] = join(secs[5]); q['resumo'] = join(secs[6])
assert sorted(Q) == list(range(1, 151)) and all('gabarito' in q for q in Q.values())
order = ['n','enunciado','alternativas','gabarito','tema','nivel','perfil','raciocinio','apostila','evidencias','analise','pegadinhas','perola','resumo']
qs = [{k: Q[n][k] for k in order} for n in sorted(Q)]
json.dump(qs, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(qs))
