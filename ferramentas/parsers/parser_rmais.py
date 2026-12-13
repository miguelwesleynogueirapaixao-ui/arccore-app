import re, json, sys
src, out = sys.argv[1], sys.argv[2]
L = [l.rstrip() for l in open(src, encoding='utf-8')]
L = [l for l in L if l.strip() and not re.match(r'^R\+ CIRURGIA · CÓLON E RETO', l)]
def join(lines):
    o = ''; prev = ''
    for l in lines:
        l = l.strip()
        if not o: o = l; prev = l; continue
        if l.startswith('•') or l.startswith('Arquivo ') or (l.startswith('“') and prev.startswith('Arquivo ')) or (len(prev) < 108 and re.search(r'[.:;!?”")]$', prev)):
            o += '\n' + l
        else:
            o += ' ' + l
        prev = l
    return o.strip()
p2 = next(i for i, l in enumerate(L) if l.startswith('PARTE II'))
rel = next(i for i, l in enumerate(L) if l.startswith('RELATÓRIO FINAL'))
p1 = next(i for i, l in enumerate(L) if l.startswith('PARTE I —'))
# Parte I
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
    Q[n] = {'n': n, 'enunciado': join(blk[:ia]), 'alternativas': {k: ' '.join(x.strip() for x in v) for k, v in alts.items()}}
# Parte II
heads = [i for i in range(p2, rel) if re.match(r'^QUESTÃO \d+ — GABARITO: [A-E]$', L[i])] + [rel]
SEC = ['1. Raciocínio', '2. Fundamentação', '3. Evidências', '4. Análise', '5. Pegadinhas', '6. Pérola', '7. Resumo']
for a, b in zip(heads, heads[1:]):
    m = re.match(r'^QUESTÃO (\d+) — GABARITO: ([A-E])$', L[a]); n = int(m.group(1)); q = Q[n]
    q['gabarito'] = m.group(2)
    blk = L[a+1:b]
    tl = blk[0]; i = 1
    while not blk[i].startswith('Resposta correta'): tl += ' ' + blk[i]; i += 1
    tm = re.match(r'^Tema: (.*) · Nível: (.*) · Perfil: (.*)$', tl)
    q['tema'], q['nivel'], q['perfil'] = tm.groups()
    idx = []
    for s in SEC:
        idx.append(next(j for j in range(len(blk)) if blk[j].startswith(s)))
    assert idx == sorted(idx), n
    idx.append(len(blk))
    secs = [blk[idx[k]+1:idx[k+1]] for k in range(7)]
    q['raciocinio'] = join(secs[0])
    q['apostila'] = join(secs[1])
    q['evidencias'] = join(secs[2])
    an, cur = {}, None
    for l in secs[3]:
        mm = re.match(r'^([A-E])\) (.*)', l)
        if mm and mm.group(1) != q['gabarito'] and mm.group(1) not in an: cur = mm.group(1); an[cur] = [mm.group(2)]
        elif cur: an[cur].append(l)
    for k, v in an.items():
        t = ' '.join(x.strip() for x in v); alt = q['alternativas'][k]
        if t.startswith(alt): t = t[len(alt):]
        else:
            j = t.find(' — ', max(0, int(len(alt) * .7)))
            t = t[j:] if j >= 0 else t
        an[k] = re.sub(r'^\s*—\s*', '', t).strip()
    q['analise'] = an
    q['pegadinhas'] = join(secs[4]); q['perola'] = join(secs[5]); q['resumo'] = join(secs[6])
qs = [Q[k] for k in sorted(Q)]
order = ['n','enunciado','alternativas','gabarito','tema','nivel','perfil','raciocinio','apostila','evidencias','analise','pegadinhas','perola','resumo']
qs = [{k: q[k] for k in order} for q in qs]
json.dump(qs, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(qs))
