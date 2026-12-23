"""Monta o index.html do app juntando as partes de src/ na ordem de src/ordem.txt.

Uso:  python3 ferramentas/montar.py            -> gera dist/index.html
      python3 ferramentas/montar.py --conferir ARQUIVO  -> diz se o resultado é idêntico a ARQUIVO
"""
import os, sys
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(RAIZ, 'src')

def montar():
    ordem = [l.strip() for l in open(os.path.join(SRC, 'ordem.txt'), encoding='utf-8') if l.strip()]
    return '\n'.join(open(os.path.join(SRC, p), encoding='utf-8').read() for p in ordem)

# v64: cada banco vira dois arquivos em dist/bancos/: <id>.leve.json (o que a primeira tela precisa) e
# <id>.detalhes.json (os comentários, que o app busca logo depois). O bancos/<id>.json completo continua sendo a fonte.
DETALHES = ['raciocinio', 'analise', 'perola', 'resumo', 'apostila', 'evidencias', 'pegadinhas', 'ressalva']

def gerar_bancos():
    import json
    origem = os.path.join(RAIZ, 'bancos'); destino = os.path.join(RAIZ, 'dist', 'bancos')
    os.makedirs(destino, exist_ok=True)
    idx = json.load(open(os.path.join(origem, 'index.json'), encoding='utf-8'))
    compacto = dict(ensure_ascii=False, separators=(',', ':'))
    for b in idx['bancos']:
        qs = json.load(open(os.path.join(RAIZ, b['arquivo']), encoding='utf-8'))
        leve = [{k: v for k, v in q.items() if k not in DETALHES} for q in qs]
        det = [{'n': q['n'], **{k: q[k] for k in DETALHES if k in q}} for q in qs]
        b['leve'] = f"bancos/{b['id']}.leve.json"; b['detalhes'] = f"bancos/{b['id']}.detalhes.json"
        json.dump(leve, open(os.path.join(RAIZ, 'dist', b['leve']), 'w', encoding='utf-8'), **compacto)
        json.dump(det, open(os.path.join(RAIZ, 'dist', b['detalhes']), 'w', encoding='utf-8'), **compacto)
    json.dump(idx, open(os.path.join(destino, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    # v93: imagens das questões (bancos/img/<banco>/<n>.jpg|png) vão junto, para publicar o dist/ inteiro
    import shutil
    img = os.path.join(origem, 'img')
    if os.path.isdir(img):
        shutil.rmtree(os.path.join(destino, 'img'), ignore_errors=True); shutil.copytree(img, os.path.join(destino, 'img'))
    return len(idx['bancos'])

if __name__ == '__main__':
    html = montar()
    if len(sys.argv) > 2 and sys.argv[1] == '--conferir':
        igual = html == open(sys.argv[2], encoding='utf-8').read()
        print('IDÊNTICO' if igual else 'DIFERENTE')
        sys.exit(0 if igual else 1)
    os.makedirs(os.path.join(RAIZ, 'dist'), exist_ok=True)
    destino = os.path.join(RAIZ, 'dist', 'index.html')
    open(destino, 'w', encoding='utf-8').write(html)
    print('gerado', destino, len(html.encode('utf-8')), 'bytes')
    print('bancos divididos em leve + detalhes:', gerar_bancos())
