"""Confere todos os bancos de questões antes de publicar.

Uso: python3 ferramentas/validar_bancos.py
Sai com erro (código 1) se algum banco tiver problema grave.
"""
import collections, json, os, re, sys
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = os.path.join(RAIZ, 'bancos')
OBRIG = ['n', 'enunciado', 'alternativas', 'gabarito', 'tema']
erros, avisos = [], []
idx = json.load(open(os.path.join(B, 'index.json'), encoding='utf-8'))
ids = [b['id'] for b in idx['bancos']]
if len(ids) != len(set(ids)):
    erros.append('index.json: id de banco repetido')
for b in idx['bancos']:
    caminho = os.path.join(RAIZ, b['arquivo'])
    if not os.path.exists(caminho):
        erros.append(f"{b['id']}: arquivo {b['arquivo']} não existe"); continue
    try:
        qs = json.load(open(caminho, encoding='utf-8'))
    except Exception as e:
        erros.append(f"{b['id']}: JSON inválido ({e})"); continue
    if b.get('total') != len(qs):
        erros.append(f"{b['id']}: index diz {b.get('total')} questões, arquivo tem {len(qs)}")
    ns = [q.get('n') for q in qs]
    rep = [n for n, c in collections.Counter(ns).items() if c > 1]
    if rep: erros.append(f"{b['id']}: número de questão repetido {rep[:5]}")
    for q in qs:
        falta = [k for k in OBRIG if not q.get(k)]
        if falta: erros.append(f"{b['id']} Q{q.get('n')}: falta {falta}")
        alts = q.get('alternativas') or {}
        if q.get('gabarito') not in alts:
            erros.append(f"{b['id']} Q{q.get('n')}: gabarito {q.get('gabarito')} não é uma alternativa")
        im = q.get('imagem')
        if im is not None:
            arq = (im or {}).get('arquivo') or ''
            if not re.match(r'^bancos/img/[a-z0-9-]+/\d+\.(jpg|png)$', arq):
                erros.append(f"{b['id']} Q{q.get('n')}: imagem com caminho fora do padrão bancos/img/<banco>/<n>.jpg|png ({arq})")
            elif not os.path.exists(os.path.join(RAIZ, arq)):
                erros.append(f"{b['id']} Q{q.get('n')}: imagem {arq} não existe")
            elif not (im or {}).get('credito'):
                avisos.append(f"{b['id']} Q{q.get('n')}: imagem sem crédito")
        if ' — ' not in (q.get('tema') or ''):
            avisos.append(f"{b['id']} Q{q.get('n')}: tema sem ' — Subtema'")
    g = collections.Counter(q.get('gabarito') for q in qs)
    if len(qs) >= 50 and len(set(g.values())) == 1:
        avisos.append(f"{b['id']}: gabarito perfeitamente balanceado {dict(sorted(g.items()))} (padrão previsível)")
for a in avisos[:40]: print('AVISO ', a)
if len(avisos) > 40: print(f'... e mais {len(avisos) - 40} avisos')
for e in erros: print('ERRO  ', e)
print(f"\n{len(idx['bancos'])} bancos conferidos: {len(erros)} erros, {len(avisos)} avisos.")
sys.exit(1 if erros else 0)
