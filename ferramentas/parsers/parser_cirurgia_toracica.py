import re, json, sys
# Parser do PDF "R+ Cirurgia — Cirurgia Torácica (versão auditada)": Parte I ("QUESTÃO NN Nível · Perfil: X" + enunciado + A–E),
# Parte II ("QUESTÃO NN — GABARITO: X Nível · Perfil: X", linha de tema "Assunto — subtema", 8 seções) e RELATÓRIO FINAL.
# Tema = grande área (GRUPOS) + subtema "Assunto: detalhe" quando o assunto difere da área.
src, out = sys.argv[1], sys.argv[2]
raw = [l.replace('\f', '').replace('​', '').rstrip() for l in open(src, encoding='utf-8')]
NOISE = [r'^R\+ CIRURGIA · CIRURGIA TORÁCICA · 150 QUESTÕES', r'^\d{1,3}$']
L = [l.strip() for l in raw if l.strip() and not any(re.match(p, l.strip()) for p in NOISE)]
GRUPOS = {
 'Câncer de pulmão': ['Câncer de pulmão', 'Carcinoma de pequenas células', 'Nódulo pulmonar', 'Tumores neuroendócrinos', 'Metástases pulmonares', 'Complicações pós-ressecção'],
 'Pleura': ['Pleura', 'Derrame pleural', 'Derrame parapneumônico', 'Derrame pleural maligno', 'Empiema', 'Empiema crônico', 'Exsudato', 'Exsudato linfocítico', 'Pleurodese', 'Drenagem pleural', 'Drenagem torácica'],
 'Pneumotórax': ['Pneumotórax'],
 'Quilotórax': ['Quilotórax'],
 'Traqueia': ['Doenças traqueais', 'Estenose subglótica', 'Estenose traqueal', 'Estenose traqueal pós-intubação', 'Ressecção traqueal', 'Traqueostomia'],
 'Mediastino': ['Mediastino', 'Complicações mediastinais'],
 'Parede torácica': ['Parede torácica', 'Hiperidrose', 'Síndrome do desfiladeiro torácico'],
 'Infecções e hemoptise': ['Abscesso pulmonar', 'Aspergiloma', 'Bronquiectasias', 'Hemoptise', 'Hemoptise maciça', 'Tuberculose', 'Sequestro pulmonar'],
 'Anatomia': ['Anatomia', 'Anatomia cirúrgica'],
}
AREA = {a: g for g, v in GRUPOS.items() for a in v}
def join(lines):
    o = ''; prev = ''
    for l in lines:
        if not o: o = l; prev = l; continue
        if re.search(r'https?://\S+$', o) and ' ' not in l and not re.match(r'^(https?://|•|“)', l):
            o += l; prev = l; continue
        if re.match(r'^(•|→|“|https?://|Apostila |PDF de slide|Ficha Resumo)', l) or (len(prev) < 100 and re.search(r'[.:;!?”")]$', prev)):
            o += '\n' + l
        else: o += ' ' + l
        prev = l
    return o.strip()
p1 = next(i for i, l in enumerate(L) if l == 'PARTE I — QUESTÕES')
p2 = next(i for i, l in enumerate(L) if l == 'PARTE II — GABARITO COMENTADO')
rel = next(i for i, l in enumerate(L) if l == 'RELATÓRIO FINAL DE AUDITORIA')
heads = [i for i in range(p1, p2) if re.match(r'^QUESTÃO \d+ .*Perfil:', L[i])] + [p2]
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
    Q[n] = {'n': n, 'enunciado': join(blk[:ia]), 'alternativas': {k: ' '.join(x.strip() for x in v) for k, v in alts.items()}}
heads = [i for i in range(p2, rel) if re.match(r'^QUESTÃO \d+ — GABARITO: [A-E] ', L[i])] + [rel]
SEC = ['1. Gabarito', '2. Raciocínio', '3. Fundamentação', '4. Evidências', '5. Análise', '6. Pegadinhas', '7. Pérola', '8. Resumo']
for a, b in zip(heads, heads[1:]):
    m = re.match(r'^QUESTÃO (\d+) — GABARITO: ([A-E]) (.*) · Perfil: (.*)$', L[a]); assert m, L[a]
    n = int(m.group(1)); q = Q[n]
    q['gabarito'] = m.group(2); q['nivel'], q['perfil'] = m.group(3), m.group(4)
    blk = [L[a]] + L[a+1:b]
    i1 = next(j for j, l in enumerate(blk) if l.startswith(SEC[0]))
    t = ' '.join(blk[1:i1]).strip()
    ass, sub = (t.split(' — ', 1) + [''])[:2]; g = AREA[ass]
    if not sub: q['tema'] = g + ' — ' + ass
    else:
        sub = sub[0].upper() + sub[1:].replace(' — ', ': ')
        q['tema'] = g + ' — ' + (sub if ass == g else ass + ': ' + sub[0].lower() + sub[1:])
    idx = [next(j for j in range(len(blk)) if blk[j].startswith(s)) for s in SEC]
    assert idx == sorted(idx), n
    idx.append(len(blk))
    secs = [blk[idx[k]+1:idx[k+1]] for k in range(8)]
    assert join(secs[0]).startswith('Resposta correta (' + q['gabarito'] + ')'), n
    q['raciocinio'] = join(secs[1]); q['apostila'] = join(secs[2]); q['evidencias'] = join(secs[3])
    an, cur = {}, None
    for l in secs[4]:
        mm = re.match(r'^([A-E])\) (.*)', l)
        if mm and mm.group(1) != q['gabarito'] and mm.group(1) not in an and (cur is None or mm.group(1) > cur): cur = mm.group(1); an[cur] = [mm.group(2)]
        elif cur: an[cur].append(l)
    assert len(an) == 4, (n, list(an))
    for k, v in an.items():
        t = ' '.join(x.strip() for x in v); alt = q['alternativas'][k]
        if t.startswith(alt): t = t[len(alt):]
        else:
            j = t.find(' Errada.', max(0, int(len(alt) * .7)))
            t = t[j:] if j >= 0 else t
        an[k] = re.sub(r'^\s*[—.]?\s*', '', t).strip()
    q['analise'] = an
    q['pegadinhas'] = join(secs[5]); q['perola'] = join(secs[6]); q['resumo'] = join(secs[7])
assert sorted(Q) == list(range(1, 151)) and all('gabarito' in q for q in Q.values())
order = ['n','enunciado','alternativas','gabarito','tema','nivel','perfil','raciocinio','apostila','evidencias','analise','pegadinhas','perola','resumo']
qs = [{k: Q[n][k] for k in order} for n in sorted(Q)]
json.dump(qs, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(qs))
