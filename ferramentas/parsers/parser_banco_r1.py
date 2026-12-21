"""Parser dos PDFs "MED CIR NN — Questões corrigidas e comentadas" (Banco R1).

Uso: python3 ferramentas/parsers/parser_banco_r1.py bancos/banco-r1.json <MED CIR 01.pdf> <MED CIR 02.pdf> ...
Cada PDF tem 500 questões numeradas 001–500; no banco o 2º PDF vira 501–1000, o 3º 1001–1500 e assim por diante
(campo `pdf_origem` guarda o nome do arquivo e `n_original` o número no PDF).
Precisa do pdftotext (poppler). O PDF tem duas colunas: cada página é lida coluna por coluna.
Formato de cada questão:
  QUESTÃO 001 | ID 159128 [| ADAPTADA]
  Tema: <subtema>
  <enunciado>
  A) ... B) ... C) ... D) ...   (algumas questões são abertas, sem alternativas)
  Gabarito: D) <texto>          (nas abertas: a resposta por extenso)
  Comentário: <texto> [1, 2]
Tema do app = "<capítulo> — <subtema>". Itens CERTO/ERRADO viram A) Certo / B) Errado.
As questões abertas (sem alternativas) ficam de fora do banco, porque o app só corrige múltipla escolha; o parser lista quais são.
"""
import json, os, re, subprocess, sys

SAIDA, PDFS = sys.argv[1], sys.argv[2:]
PDF = None

def ler_pdf(PDF, base):
    def texto(p, x=0, w=596):
        return subprocess.run(['pdftotext', '-f', str(p), '-l', str(p), '-x', str(x), '-y', '0', '-W', str(w), '-H', '842', PDF, '-'],
                              capture_output=True, text=True, check=True).stdout

    paginas = int(re.search(r'Pages:\s+(\d+)', subprocess.run(['pdfinfo', PDF], capture_output=True, text=True).stdout).group(1))
    # referências: páginas inteiras (largura toda) a partir de "Referências bibliográficas"
    refs, ini_refs = {}, None
    for p in range(paginas, 0, -1):
        t = texto(p)
        if 'Referências bibliográficas' in t: ini_refs = p; break
    for p in range(ini_refs, paginas + 1):
        t = re.sub(r'\n(?=https?://)', ' ', texto(p))
        for m in re.finditer(r'^\[(\d+)\]\s+(.+?)(?=\n\s*\n|\n\[\d+\]|\Z)', t, re.M | re.S):
            refs[int(m.group(1))] = re.sub(r'\s+', ' ', m.group(2)).strip()

    linhas = []
    for p in range(4, ini_refs):
        for x in (0, 297):
            for l in texto(p, x, 298).split('\n'):
                l = l.strip()
                if re.fullmatch(r'MED CIR \d+ \| QUESTÕES COMENTADAS|REVISÃO TEMÁTICA • DEZ \d{4}|Uso pessoal • edição corrigida|\d{1,3}', l):
                    continue
                linhas.append(l)
    linhas.append('')

    def junta(ls):
        """junta linhas quebradas do PDF num parágrafo só (mantém hifenização simples)"""
        out = ''
        for l in ls:
            if not l: continue
            out = (out[:-1] + l) if out.endswith('-') and not out.endswith(' -') and l[:1].islower() else (out + ' ' + l if out else l)
        return out.strip()

    questoes, capitulo, cur, i = [], None, None, 0
    while i < len(linhas):
        l = linhas[i]
        m = re.match(r'^(\d{2}) (\S.*)$', l)
        if m and not l.startswith('QUESTÃO'):
            # título do capítulo: pode quebrar em 2 linhas antes de "N questões | ..."
            tit = [m.group(2)]; j = i + 1
            while j < len(linhas) and j < i + 4 and not re.match(r'^\d+ questões? \|', linhas[j]):
                tit.append(linhas[j]); j += 1
            if j < len(linhas) and re.match(r'^\d+ questões? \|', linhas[j]):
                capitulo = junta(tit)
                j += 1
                while j < len(linhas) and linhas[j] and not linhas[j].startswith('QUESTÃO'): j += 1  # resto da descrição
                i = j; continue
        m = re.match(r'^QUESTÃO (\d+) \| ID (\d+)(.*)$', l)
        if m:
            cur = {'n': int(m.group(1)), 'id_original': m.group(2), 'adaptada': 'ADAPTADA' in m.group(3), 'cap': capitulo, 'partes': []}
            questoes.append(cur); i += 1; continue
        if cur is not None: cur['partes'].append(l)
        i += 1

    banco = []
    for q in questoes:
        ls = q.pop('partes')
        s = '\n'.join(ls)
        sub = re.search(r'^Tema:\s*(.+)$', s, re.M)
        corpo = s[sub.end():] if sub else s
        gi = re.search(r'^Gabarito:', corpo, re.M); ci = re.search(r'^Comentário:', corpo, re.M)
        antes, gab, com = corpo[:gi.start()], corpo[gi.end():ci.start()], corpo[ci.end():]
        alts, enun, atual = {}, [], None
        for l in antes.split('\n'):
            m = re.match(r'^([A-E])\)\s*(.*)$', l)
            if m and (atual is not None or not alts) and (m.group(1) == chr(65 + len(alts))):
                atual = m.group(1); alts[atual] = [m.group(2)]
            elif atual: alts[atual].append(l)
            else: enun.append(l)
        alts = {k: junta(v) for k, v in alts.items()}
        if [v.rstrip('.').upper() for v in alts.values()] == ['CERTO', 'ERRADO']: alts = {'A': 'Certo', 'B': 'Errado'}
        gab = junta(gab.split('\n')); com = junta(com.split('\n'))
        nums = []
        mr = re.search(r'\s*\[([\d,\s–-]+)\]\s*$', com)
        if mr:
            com = com[:mr.start()].strip()
            for parte in mr.group(1).split(','):
                parte = parte.strip()
                if re.fullmatch(r'\d+[–-]\d+', parte):
                    a, b = map(int, re.split('[–-]', parte)); nums += list(range(a, b + 1))
                elif parte.isdigit(): nums.append(int(parte))
        item = {'n': base + q['n'], 'n_original': q['n'], 'pdf_origem': os.path.basename(PDF), 'enunciado': junta(enun), 'alternativas': alts, 'gabarito': None,
                'tema': f"{q['cap']} — {junta(sub.group(1).split(chr(10))) if sub else q['cap']}",
                'raciocinio': com, 'id_original': q['id_original']}
        if q['adaptada']: item['adaptada'] = True
        if alts:
            mg = re.match(r'^([A-E])\)', gab)
            item['gabarito'] = mg.group(1) if mg else None
        else:
            item['aberta'] = True; item['resposta'] = gab
        if nums: item['evidencias'] = '\n'.join(f"[{k}] {refs.get(k, '(referência não encontrada)')}" for k in nums)
        banco.append(item)
    return banco, len(refs)


banco, nrefs = [], 0
for i, arq in enumerate(PDFS):
    parte, r = ler_pdf(arq, 500 * i); banco += parte; nrefs += r
abertas = [q for q in banco if q.get('aberta')]
banco = [q for q in banco if not q.get('aberta')]
json.dump(banco, open(SAIDA, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(banco), 'questões de múltipla escolha;', nrefs, 'referências;', len({q['tema'].split(' — ')[0] for q in banco}), 'capítulos')
print('abertas, fora do banco:', ', '.join(f"Q{q['n_original']:03d} de {q['pdf_origem']}" for q in abertas))
