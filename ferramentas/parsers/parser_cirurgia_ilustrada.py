"""Parser do banco "Cirurgia ilustrada" (questões com imagem).

Uso: python3 ferramentas/parsers/parser_cirurgia_ilustrada.py bancos/cirurgia-ilustrada.json bancos/img/cirurgia-ilustrada <PDF 1> [<PDF 2> ...]

Formato do PDF: uma questão por página ("Questão N    Área"), enunciado, imagem com o crédito embaixo
("Imagem: ... ver referência N." ou "Esquema original."), alternativas A) a E); depois "Gabarito",
"Comentários" ("N. Assunto    Resposta X", explicação, "Por que não as outras.", "Dica de prova.", "Fonte:")
e "Referências das imagens".
PDF i (contando de 0) -> n = 100*i + número da questão. As imagens saem como <n>.jpg ou <n>.png.
Sempre passar todos os PDFs, na ordem.
"""
import json, os, re, subprocess, sys, tempfile, glob
from PIL import Image

LARG_MAX = 1400  # px; imagens maiores são reduzidas

def sh(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def junta(ls):
    t = ' '.join(l.strip() for l in ls if l.strip())
    return re.sub(r'\s+', ' ', t).strip()

def paginas(pdf):
    n = int(re.search(r'Pages:\s+(\d+)', sh('pdfinfo', pdf)).group(1))
    return [sh('pdftotext', '-layout', '-f', str(p), '-l', str(p), pdf, '-') for p in range(1, n + 1)]

def limpa(txt):
    out = []
    for l in txt.split('\n'):
        if re.match(r'^\s*Cirurgia: .*com imagem.*\s\d+\s*$', l):  # rodapé
            continue
        out.append(l.rstrip())
    return out

def ler_pdf(pdf, base, pasta_img):
    pags = paginas(pdf)
    qs, pag_de = {}, {}
    for i, t in enumerate(pags):
        ls = limpa(t)
        m = next((re.match(r'^\s*Questão (\d+)\s{2,}(\S.*)$', l) for l in ls if re.match(r'^\s*Questão \d+\s{2,}', l)), None)
        if not m:
            continue
        num = int(m.group(1)); area = m.group(2).strip()
        corpo = ls[ls.index(next(l for l in ls if re.match(r'^\s*Questão %d\s' % num, l))) + 1:]
        ia = next(k for k, l in enumerate(corpo) if re.match(r'^\s*A\) ', l))
        antes = corpo[:ia]
        # crédito da imagem: a linha "Imagem: ..." (pode continuar na linha seguinte) ou "Esquema original."
        kc = next(k for k, l in enumerate(antes) if re.match(r'^\s*(Imagem: |Esquema original)', l))
        kf = kc
        while kf + 1 < len(antes) and antes[kf + 1].strip() and not antes[kf].strip().endswith('.'):
            kf += 1
        if kf + 1 < len(antes) and re.match(r'^\s*Redimensionada', antes[kf + 1].strip()): kf += 1
        credito = junta(antes[kc:kf + 1])
        enun = junta(antes[:kc]); depois = junta(antes[kf + 1:])
        if depois: enun += '\n' + depois
        alts, cur = {}, None
        for l in corpo[ia:]:
            mm = re.match(r'^\s*([A-E])\) (.*)$', l)
            if mm: cur = mm.group(1); alts[cur] = [mm.group(2)]
            elif cur and l.strip(): alts[cur].append(l)
        alts = {L: junta(v) for L, v in alts.items()}
        mref = re.search(r'ver referência (\d+)', credito)
        qs[num] = dict(n=base + num, area=area, enunciado=enun, alternativas=alts, credito=credito, ref=int(mref.group(1)) if mref else None)
        pag_de[i + 1] = num
    # comentários e referências
    tudo = []
    for t in pags: tudo += limpa(t)
    ic = next(k for k, l in enumerate(tudo) if l.strip() == 'Comentários')
    ir = next(k for k, l in enumerate(tudo) if l.strip() == 'Referências das imagens')
    blocos, cur = {}, None
    for l in tudo[ic + 1:ir]:
        mm = re.match(r'^\s*(\d+)\. (.+?)\s{2,}Resposta ([A-E])\s*$', l)
        if mm: cur = int(mm.group(1)); blocos[cur] = dict(assunto=mm.group(2).strip(), gab=mm.group(3), ls=[])
        elif cur: blocos[cur]['ls'].append(l)
    refs, cr = {}, None
    for l in tudo[ir + 1:]:
        mm = re.match(r'^\s*(\d+)\. (.*)$', l)
        if mm and int(mm.group(1)) in qs: cr = int(mm.group(1)); refs[cr] = [mm.group(2)]
        elif re.match(r'^\s*\d+ a \d+', l): cr = None
        elif cr and l.strip(): refs[cr].append(l)
    refs = {k: junta(v) for k, v in refs.items()}
    out = []
    for num in sorted(qs):
        q = qs[num]; b = blocos[num]
        t = junta(b['ls'])
        m = re.match(r'^(.*?) Por que não as outras\. (.*?) Dica de prova\. (.*?) Fonte: (.*)$', t)
        assert m, (num, t[:200])
        expl, porque, dica, fonte = m.groups()
        partes = re.split(r'(?:^|(?<=\. ))([A-E]): ', porque)
        analise = {partes[k]: 'Errada. ' + partes[k + 1].strip()[0].upper() + partes[k + 1].strip()[1:] for k in range(1, len(partes), 2)}
        assert set(analise) | {b['gab']} == set(q['alternativas']) and b['gab'] not in analise, (num, analise.keys())
        evid = '• ' + fonte.strip()
        if q['ref'] and q['ref'] in refs:
            evid += '\n• Imagem: ' + refs[q['ref']]
        ext = None
        for p, nn in pag_de.items():
            if nn == num: pag = p
        arq = extrai_imagem(pdf, pag, q['n'], pasta_img)
        out.append(dict(
            n=q['n'], enunciado=q['enunciado'], alternativas=q['alternativas'], gabarito=b['gab'],
            tema=f"{q['area']} — {b['assunto']}",
            imagem=dict(arquivo=arq, credito=q['credito'] if q['credito'].startswith('Imagem') else 'Esquema original.',
                        tipo='esquema' if q['credito'].startswith('Esquema') else 'clinica'),
            raciocinio=expl.strip(), analise=analise, perola=dica.strip(), evidencias=evid,
            pdf_origem=os.path.basename(pdf), n_original=num))
    return out

def extrai_imagem(pdf, pag, n, pasta):
    with tempfile.TemporaryDirectory() as tmp:
        sh('pdfimages', '-f', str(pag), '-l', str(pag), '-all', pdf, os.path.join(tmp, 'x'))
        fs = sorted(glob.glob(os.path.join(tmp, 'x-*')))
        lista = sh('pdfimages', '-f', str(pag), '-l', str(pag), '-list', pdf).split('\n')[2:]
        tipos = [l.split()[2] for l in lista if l.strip()]
        img = next(f for f, t in zip(fs, tipos) if t == 'image')
        mask = next((f for f, t in zip(fs, tipos) if t == 'smask'), None)
        im = Image.open(img)
        if mask:
            fundo = Image.new('RGB', im.size, 'white'); fundo.paste(im.convert('RGB'), mask=Image.open(mask).convert('L').resize(im.size)); im = fundo
        jpeg = img.endswith('.jpg') and not mask
        if im.width > LARG_MAX:
            im = im.resize((LARG_MAX, round(im.height * LARG_MAX / im.width)), Image.LANCZOS); jpeg_copia = False
        else:
            jpeg_copia = jpeg
        os.makedirs(pasta, exist_ok=True)
        nome = f'{n}.jpg' if jpeg else f'{n}.png'
        dest = os.path.join(pasta, nome)
        if jpeg_copia:
            open(dest, 'wb').write(open(img, 'rb').read())
        elif jpeg:
            im.convert('RGB').save(dest, quality=85)
        else:
            im.convert('RGB').save(dest)
        return dest.replace(os.sep, '/').split('/bancos/')[-1].join(['bancos/', '']) if '/bancos/' in dest else dest

if __name__ == '__main__':
    saida, pasta, pdfs = sys.argv[1], sys.argv[2], sys.argv[3:]
    tudo = []
    for i, pdf in enumerate(pdfs):
        tudo += ler_pdf(pdf, 100 * i, pasta)
    json.dump(tudo, open(saida, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(tudo), 'questões ->', saida)
