"""Parser do banco "Cirurgia plástica" (PDFs ARCCORE R+ Cirurgia Plástica, um por capítulo do livro).

Uso: python3 ferramentas/parsers/parser_cirurgia_plastica.py bancos/cirurgia-plastica.json bancos/img/cirurgia-plastica <PDF 1> [<PDF 2> ...]
Precisa de PyMuPDF (pip install pymupdf) e Pillow.

Formato do PDF (feito em HTML, os blocos de texto saem na ordem de leitura):
- Parte 1: "Questão NN / Intermediário|Difícil / Assinale a CORRETA|INCORRETA", enunciado, figuras (uma ou duas,
  "A (esquerda) e B (direita)") e alternativas "A) ..." a "E) ...".
- "Gabarito consolidado" (tabela, ignorada).
- "Gabarito comentado": "Questão NN · Gabarito X / Nível / Assunto / Livro: seção, páginas (Figs.)", depois
  "Figura N, seção S, p. P", "Leitura da imagem:", "Fundamentação:", "A ..." a "E ...", "🧠 Conceito:", "⚠️ Pegadinha:".
- Rodapé final: "Fonte:", "Ressalvas:", "Material de estudo pessoal".

Numeração: capítulo C (lido do título "Capítulo C") -> n = 1000*(C-1) + número da questão.
Assim cada PDF novo (outro capítulo) soma ao banco sem mudar os números dos anteriores. Sempre passar todos os PDFs.
Figuras: a região da página com as figuras da questão é renderizada numa imagem só (<n>.jpg), do jeito que o PDF
mostra (A à esquerda, B à direita).
"""
import json, os, re, sys
import pymupdf
from PIL import Image

LARG_MAX = 1400  # px
CREDITO = 'Imagem: A Cirurgia Plástica em Capítulos, vol. 2: Tronco (Boggio R, Calazans D, org.).'

# Nome da área de cada seção do livro (capítulo 1: câncer da mama). Seção sem nome aqui vira "Seção X.Y".
SECOES = {
    '1.2': 'História da reconstrução mamária',
    '1.3': 'Diagnóstico e patologia',
    '1.4': 'Cirurgia oncológica e oncoplastia',
    '1.5': 'Tratamento adjuvante',
    '1.6': 'Momento da reconstrução',
    '1.7': 'Sequelas da cirurgia conservadora',
    '1.8': 'Mastectomias e reconstrução imediata',
    '1.9': 'Expansores e implantes',
    '1.10': 'Matriz dérmica acelular',
    '1.11': 'Retalho TRAM',
    '1.12': 'Retalho de grande dorsal',
    '1.13': 'Retalhos de perfurantes',
    '1.14': 'Retalhos livres abdominais',
    '1.15': 'Reconstrução de resgate',
    '1.16': 'Reconstrução do CAP',
}

RE_Q = re.compile(r'^Questão (\d+)\n(Intermediário|Difícil)\nAssinale a (CORRETA|INCORRETA)')
RE_C = re.compile(r'^Questão (\d+) · Gabarito ([A-E])\n(Intermediário|Difícil)\n(.+?)\nLivro: (.+)$', re.S)
RE_ALT = re.compile(r'^([A-E])\)\s+')
RE_AN = re.compile(r'^([A-E])\s+')


def junta(t):
    t = t.replace('\u2010\n', '').replace('-\n', '-').replace('\u2010', '-')
    t = re.sub(r'\s*\n\s*', ' ', t)
    t = re.sub(r'(🧠|⚠️)\s*', r'\1 ', t)
    return re.sub(r'\s+', ' ', t).strip()


def blocos(p):
    """Blocos de texto (sem cabeçalho e número da página) e imagens, com a posição."""
    out = []
    for b in p.get_text('blocks'):
        x0, y0, x1, y1, txt = b[:5]
        if y1 < 35 or y0 > 805:
            continue
        out.append({'y': y0, 'x': x0, 't': txt.strip()})
    imgs = [{'bbox': pymupdf.Rect(i['bbox'])} for i in p.get_image_info()]
    return out, imgs


def ler_pdf(pdf, pasta_img, banco_id):
    doc = pymupdf.open(pdf)
    m = re.search(r'Capítulo (\d+)', (doc.metadata or {}).get('title', '') + ' ' + doc[0].get_text())
    cap = int(m.group(1)) if m else 1
    base = 1000 * (cap - 1)
    i_cons = next(i for i, p in enumerate(doc) if 'Gabarito consolidado' in p.get_text())
    i_com = next(i for i, p in enumerate(doc) if 'Gabarito comentado' in p.get_text())

    # ---- parte 1: questões e figuras ----
    qs, cur, campo = {}, None, None
    figs = {}  # num -> [(pagina, Rect)]
    for pi in range(i_cons):
        p = doc[pi]
        bl, imgs = blocos(p)
        cabec = []  # (y, num) das questões que começam nesta página
        for b in bl:
            mq = RE_Q.match(b['t'])
            if mq:
                num = int(mq.group(1))
                cur = {'num': num, 'nivel': mq.group(2), 'comando': mq.group(3), 'enun': [], 'alts': {}}
                qs[num] = cur; campo = 'enun'; cabec.append((b['y'], num))
                continue
            if cur is None:
                continue
            ma = RE_ALT.match(b['t'])
            if ma and (campo == 'enun' or campo in 'ABCDE' and ord(ma.group(1)) == ord(campo) + 1):
                campo = ma.group(1); cur['alts'][campo] = [b['t'][ma.end():]]
            elif campo == 'enun':
                cur['enun'].append(b['t'])
            else:
                cur['alts'][campo].append(b['t'])
        for im in imgs:
            dono = None
            for y, num in cabec:
                if y <= im['bbox'].y0:
                    dono = num
            if dono is None:  # figura no alto da página: continua a questão da página anterior
                antes = [n for n in qs if all(n != c[1] for c in cabec)]
                dono = max(antes) if antes else None
            if dono is not None:
                figs.setdefault(dono, []).append((pi, im['bbox']))

    # ---- parte 2: gabarito comentado ----
    com, cc, ult = {}, None, None
    fim = False
    for pi in range(i_com, len(doc)):
        if fim:
            break
        bl, _ = blocos(doc[pi])
        for b in bl:
            t = b['t']
            mc = RE_C.match(t)
            if mc:
                cc = {'gab': mc.group(2), 'assunto': junta(mc.group(4)), 'livro': junta(mc.group(5)),
                      'figuras': [], 'leitura': [], 'fund': [], 'an': {}, 'conceito': [], 'pegadinha': []}
                com[int(mc.group(1))] = cc; ult = None
                continue
            if cc is None:
                continue
            if re.match(r'^(Fonte:|Ressalvas:|Material de estudo)', t):
                fim = True; break
            if t.startswith('Figura '):
                cc['figuras'] += [junta(l) for l in t.split('\n') if l.strip()]
                continue
            if t.startswith('Leitura da imagem:'):
                ult = cc['leitura']; ult.append(t[len('Leitura da imagem:'):]); continue
            if t.startswith('Fundamentação:'):
                ult = cc['fund']; ult.append(t[len('Fundamentação:'):]); continue
            if t.startswith('🧠') or t.startswith('⚠'):
                partes = re.split(r'(?=⚠)', t)
                for pt in partes:
                    if pt.startswith('🧠'):
                        ult = cc['conceito']; ult.append(re.sub(r'^🧠\s*Conceito:\s*', '', pt))
                    elif pt.strip():
                        ult = cc['pegadinha']; ult.append(re.sub(r'^⚠️?\s*Pegadinha:\s*', '', pt))
                continue
            ma = RE_AN.match(t)
            if ma and ma.group(1) not in cc['an'] and (not cc['an'] or ord(ma.group(1)) == ord(max(cc['an'])) + 1):
                ult = cc['an'].setdefault(ma.group(1), []); ult.append(t[ma.end():]); continue
            if ult is not None:
                ult.append(t)

    # ---- monta as questões ----
    os.makedirs(pasta_img, exist_ok=True)
    nome_pdf = os.path.basename(pdf)
    saida = []
    for num in sorted(qs):
        q, c = qs[num], com.get(num)
        if c is None:
            raise SystemExit(f'{nome_pdf}: questão {num} sem gabarito comentado')
        if sorted(q['alts']) != list('ABCDE'):
            raise SystemExit(f'{nome_pdf}: questão {num} com alternativas {sorted(q["alts"])}')
        n = base + num
        enun = junta('\n'.join(q['enun']))
        if q['comando'] == 'INCORRETA' and 'INCORRETA' not in enun.upper():
            enun += ' Assinale a INCORRETA.'
        sec = re.match(r'(\d+\.\d+)', c['livro'])
        area = SECOES.get(sec.group(1), f'Seção {sec.group(1)}') if sec else 'Câncer da mama'
        analise = {}
        for L, ts in c['an'].items():
            tx = junta('\n'.join(ts))
            if L == c['gab'] and re.fullmatch(r'(Correta|Incorreta, é o gabarito)\.?', tx):
                continue
            analise[L] = tx
        leitura = junta('\n'.join(c['leitura']))
        fund = junta('\n'.join(c['fund']))
        raciocinio = fund
        if leitura:
            raciocinio = 'Leitura da imagem: ' + leitura + '\n\n' + fund
        ev = [f'• Livro: {c["livro"]}.'] + [f'• {f}.' for f in c['figuras']]
        ev.append('• Fonte: Boggio R, Calazans D (org.). A Cirurgia Plástica em Capítulos, volume 2: Tronco. '
                  f'Capítulo {cap}.')
        item = {
            'n': n, 'enunciado': enun,
            'alternativas': {L: junta('\n'.join(q['alts'][L])) for L in 'ABCDE'},
            'gabarito': c['gab'],
            'tema': f'{area} — {c["assunto"]}',
            'nivel': 'Intermediária' if q['nivel'] == 'Intermediário' else 'Difícil',
            'raciocinio': raciocinio, 'analise': analise,
            'perola': junta('\n'.join(c['conceito'])),
            'pegadinhas': junta('\n'.join(c['pegadinha'])),
            'evidencias': '\n'.join(ev),
            'pdf_origem': nome_pdf, 'n_original': num, 'capitulo': cap,
        }
        if num in figs:
            arq = os.path.join(pasta_img, f'{n}.jpg')
            salvar_figura(doc, figs[num], arq)
            item['imagem'] = {'arquivo': f'bancos/img/{banco_id}/{n}.jpg', 'credito': CREDITO, 'tipo': 'clinica'}
        saida.append(item)
    return saida


def salvar_figura(doc, lista, arq):
    """Renderiza a região das figuras (por página) e empilha se a questão tiver figuras em duas páginas."""
    partes = []
    for pi in sorted({p for p, _ in lista}):
        r = pymupdf.Rect()
        for p, bb in lista:
            if p == pi:
                r |= bb
        zoom = min(5.0, LARG_MAX / max(r.width, 1))
        pix = doc[pi].get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), clip=r, alpha=False)
        partes.append(Image.frombytes('RGB', (pix.width, pix.height), pix.samples))
    if len(partes) == 1:
        img = partes[0]
    else:
        w = max(i.width for i in partes); h = sum(i.height for i in partes) + 20 * (len(partes) - 1)
        img = Image.new('RGB', (w, h), 'white'); y = 0
        for i in partes:
            img.paste(i, (0, y)); y += i.height + 20
    if img.width > LARG_MAX:
        img = img.resize((LARG_MAX, round(img.height * LARG_MAX / img.width)), Image.LANCZOS)
    img.save(arq, 'JPEG', quality=84)


def main():
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    saida, pasta = sys.argv[1], sys.argv[2]
    banco_id = os.path.basename(os.path.normpath(pasta))
    todas = []
    for pdf in sys.argv[3:]:
        todas += ler_pdf(pdf, pasta, banco_id)
    ns = [q['n'] for q in todas]
    if len(ns) != len(set(ns)):
        raise SystemExit('números repetidos: o mesmo capítulo foi passado duas vezes?')
    todas.sort(key=lambda q: q['n'])
    json.dump(todas, open(saida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{len(todas)} questões, {sum(1 for q in todas if "imagem" in q)} com imagem -> {saida}')


if __name__ == '__main__':
    main()
