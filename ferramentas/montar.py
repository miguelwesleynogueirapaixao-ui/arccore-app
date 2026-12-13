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
