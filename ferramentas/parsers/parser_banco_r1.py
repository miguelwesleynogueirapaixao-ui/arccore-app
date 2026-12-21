"""Parser dos PDFs "MED CIR NN — Questões corrigidas e comentadas" (Banco R1).

Uso: python3 ferramentas/parsers/parser_banco_r1.py bancos/banco-r1.json <MED CIR 01.pdf> <MED CIR 02.pdf> ...
(o MED CIR 07 veio com outro nome de arquivo, ARCCORE_MED_CIR_07_Urologia_Questoes_Comentadas.pdf, e 260 questões; o formato é o mesmo)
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
Acentos que o PDF perdeu ("?" no meio da palavra) são repostos pelo vocabulário do próprio banco.
Também ficam de fora as que dependem de imagem ausente no PDF (SEM_IMAGEM), as com erro técnico (COM_ERRO) e as repetidas
(fica a de menor número), todas da auditoria de 21/12/2026. CORRECOES guarda
consertos pontuais de texto. O "Tema:" que quebra em duas linhas no PDF é juntado (antes, a 2ª linha caía no enunciado).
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
                if re.fullmatch(r'MED CIR \d+ \| [A-ZÀ-Ü ]+|REVISÃO TEMÁTICA • DEZ \d{4}|Uso pessoal • edição corrigida|\d{1,3}', l):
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
        subtema = sub.group(1).strip() if sub else q['cap']
        if sub:
            # o "Tema:" pode quebrar em 2 linhas no PDF; a 2ª linha é curta e vem antes do enunciado
            resto = corpo.lstrip('\n').split('\n')
            if (len(resto) > 2 and len(subtema) >= 30 and 0 < len(resto[0]) <= 30 and not re.search(r'[:?.!]$', resto[0])
                    and not re.match(r'^[A-E]\)', resto[0]) and not re.match(r'^[A-E]\)', resto[1])):
                subtema += ' ' + resto[0]
                corpo = '\n'.join(resto[1:])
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
                'tema': f"{q['cap']} — {subtema}",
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


# Caracteres que o próprio PDF traz quebrados (acento solto, aspas e hífen viraram "?")
PALAVRAS = {'medicac?a?o': 'medicação', 'pro?-cine?tica': 'pró-cinética', 'reforc?ar': 'reforçar', 'orientac?o?es': 'orientações',
            'diete?ticas': 'dietéticas', 'cli?nico': 'clínico', 'endosco?pico': 'endoscópico', 'ressona?ncia': 'ressonância',
            'magne?tica': 'magnética', 'ciru?rgica': 'cirúrgica', 'extra?hepática': 'extra-hepática', 'pós?operatória': 'pós-operatória',
            'AINE?s': 'AINEs', 'Jose? ': 'José ', '?-bloqueador': 'α-bloqueador', '5?-redutase': '5α-redutase'}

def limpar(t):
    for a, b in PALAVRAS.items(): t = t.replace(a, b)
    t = re.sub(r' \?(?= |[,.;:])', ' –', t)  # travessão
    return re.sub(r'(?<![\w?])\?([^?\n]{1,80}?)\?(?!\w)', r'“\1”', t)  # ?texto? -> “texto”

# Auditoria de 21/12/2026: questões que dependem de imagem ou de exame que não está no PDF (ficam fora do banco)
SEM_IMAGEM = {
    700: 'pede o achado do esofagograma ("Foi realizado o seguinte exame:"), que não está no PDF',
    1571: 'o resultado da tomografia não está no PDF e o quadro sem ela aponta para cistite',
    1645: '"alterações apresentadas nas figuras" do ultrassom: sem a imagem não dá para separar apendicite complicada de não complicada',
    1654: 'mesmo caso da 1571: depende do resultado da tomografia, que não está no PDF',
    1655: 'mesmo caso da 1571: a conduta depende da tomografia, que não está no PDF',
    1781: '"Realizou radiografia (abaixo)": a radiografia que decide o diagnóstico não está no PDF',
    1783: 'cópia da 1781, com a mesma radiografia ausente',
    1927: '"radiografia de tórax e eletrocardiograma abaixo" ausentes; sem eles o quadro sugere dissecção de aorta, não o gabarito',
    2302: '"Uma radiografia é solicitada" sem o resultado; é ela que separa as alternativas',
    2389: '"Segue radiografia de abdome": a radiografia não está no PDF',
    2390: 'mesmo caso da 2389, com a mesma radiografia ausente',
    2551: '"(imagem da endoscopia)": é a imagem que separa úlcera, câncer e GIST, e ela não está no PDF',
    2968: 'mesmo caso da 2551: a conduta depende da suspeita tirada da imagem da endoscopia, que não está no PDF',
}
# Auditoria de 21/12/2026: erros técnicos que comprometem a resolução (o Miguel pediu para excluir)
COM_ERRO = {
    2219: 'gabarito D contradiz o próprio comentário (a afirmação falsa é a C)',
    2037: 'nenhuma alternativa totalmente correta (assoalho e teto do canal inguinal trocados)',
    2027: 'alternativas B e E iguais',
    2071: 'alternativas A e E iguais',
}
# Correções de texto que o parser não consegue resolver sozinho
CORRECOES = {
    # "(Child-Pugh C)" quebrou a linha e o "C)" virou alternativa
    123: {'alternativas': {'B': 'Os pacientes com cirrose descompensada (Child-Pugh C) têm maior chance de óbito quando comparados aos pacientes sem cirrose instalada.',
                           'C': 'Tratamentos cirúrgicos são geralmente de primeira linha, uma vez que estes pacientes têm risco elevado para endoscopia digestiva alta em decorrência da função hepática descompensada.'}},
    # MED CIR 07: sinais de < e ≥ que o PDF perdeu
    3190: {'alternativas': {'D': 'diminuições significativas na função renal diferencial ≥10% em exames sequenciais.'},
           'raciocinio': 'A referência diz que as indicações de tratamento cirúrgico em casos de megaureter são as seguintes: pacientes sintomáticos ou com ITUs recorrentes; dilatação sem remissão e progressiva na ultrassonografia; função renal diferencial < 40%; diminuições significativas na função renal diferencial ≥ 5% em exames sequenciais.'},
}

banco, nrefs = [], 0
for i, arq in enumerate(PDFS):
    parte, r = ler_pdf(arq, 500 * i); banco += parte; nrefs += r
abertas = [q for q in banco if q.get('aberta')]
banco = [q for q in banco if not q.get('aberta')]
# Acentos que o PDF perdeu no meio da palavra ("esponta?nea", "situac?a?o"): para cada palavra com "?" entre letras,
# tenta pôr o acento na vogal antes do "?" (ou ç no c) e fica com a forma que mais aparece no resto do banco.
import collections, itertools
_VOC = collections.Counter(w.lower() for q in banco for t in [q['enunciado'], q['raciocinio'], *q['alternativas'].values()]
                           for w in re.findall(r'[A-Za-zÀ-ÿ]+', t))
_ACENTO = {'a': 'áâãà', 'e': 'éê', 'i': 'í', 'o': 'óôõ', 'u': 'úü', 'c': 'ç', 'A': 'ÁÂÃ', 'E': 'ÉÊ', 'I': 'Í', 'O': 'ÓÔÕ', 'U': 'Ú', 'C': 'Ç'}
def _acentuar(m):
    w = m.group(0); partes = w.split('?')
    opcoes = [[p[-1]] + list(_ACENTO.get(p[-1], '')) if p else [''] for p in partes[:-1]]
    melhor, nota = None, 0
    for esc in itertools.product(*opcoes):
        cand = ''.join(p[:-1] + e for p, e in zip(partes[:-1], esc)) + partes[-1]
        if _VOC[cand.lower()] > nota: melhor, nota = cand, _VOC[cand.lower()]
    if melhor: return melhor
    # palavra que não aparece no banco: acento agudo na vogal (ç no c), que é o caso mais comum
    return ''.join(p[:-1] + {'a': 'á', 'e': 'é', 'i': 'í', 'o': 'ó', 'u': 'ú', 'c': 'ç'}.get(p[-1], p[-1]) for p in partes[:-1]) + partes[-1]
def _final(m):
    w = m.group(1)
    cands = [w[:-1] + e for e in _ACENTO.get(w[-1], '')]
    melhor = max(cands, key=lambda c: _VOC[c.lower()], default=None)
    return melhor if melhor and _VOC[melhor.lower()] else m.group(0)
def acentos(t):
    for a, b in PALAVRAS.items(): t = t.replace(a, b)
    t = re.sub(r'(?<!\?)\b([A-Za-zÀ-ÿ]+)\?(?= [a-zà-ÿ])', _final, t)
    t = re.sub(r'\b(SatO|SpO|SaO|PaO|PaCO|CO|O)\?(?=[\s:,.;)])', r'\1₂', t)  # O₂ e CO₂ que o PDF perdeu  # acento perdido no fim ("e?" = é, "Esta?" = Está)
    t = re.sub(r'[A-Za-zÀ-ÿ]+(?:\?[A-Za-zÀ-ÿ]+)+', _acentuar, t)
    t = re.sub(r'\b([Ee]st|[Ll]evant|[Ll]ev|[Pp]rescrev|[Cc]heg)([aeo])\?(?=-)', lambda m: m.group(1) + {'a': 'á', 'e': 'ê', 'o': 'ô'}[m.group(2)], t)  # "leva?-la" 
    t = re.sub(r'(?<=\s)a\?(?=\s)', 'à', t)                # crase solta ("leva-la a? uma")
    return re.sub(r'(?<=\d)\?(?=\d)', '–', t)              # faixa numérica ("40?50 anos")
for q in banco:
    q['enunciado'] = limpar(acentos(q['enunciado'])); q['raciocinio'] = limpar(acentos(q['raciocinio']))
    q['alternativas'] = {k: limpar(acentos(v)) for k, v in q['alternativas'].items()}
    for campo, valor in CORRECOES.get(q['n'], {}).items():
        if campo == 'alternativas': q['alternativas'].update(valor)
        else: q[campo] = valor
retiradas = [q['n'] for q in banco if q['n'] in SEM_IMAGEM]
com_erro = [q['n'] for q in banco if q['n'] in COM_ERRO]
banco = [q for q in banco if q['n'] not in SEM_IMAGEM and q['n'] not in COM_ERRO]
# Questões repetidas (mesmo enunciado e mesmas alternativas): fica só a de menor número
def _norm(t): return re.sub(r'\W+', ' ', t.lower()).strip()
vistas, repetidas, unicas = {}, [], []
for q in banco:
    chave = _norm(q['enunciado']) + '|' + '|'.join(sorted(_norm(v) for v in q['alternativas'].values()))
    if chave in vistas: repetidas.append((q['n'], vistas[chave])); continue
    vistas[chave] = q['n']; unicas.append(q)
banco = unicas
json.dump(banco, open(SAIDA, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(banco), 'questões de múltipla escolha;', nrefs, 'referências;', len({q['tema'].split(' — ')[0] for q in banco}), 'capítulos')
print('com erro técnico, fora do banco:', ', '.join(f"Q{n}" for n in com_erro))
print('repetidas, fora do banco:', len(repetidas), '(' + ', '.join(f"Q{n}=Q{m}" for n, m in repetidas) + ')')
print('dependem de imagem, fora do banco:', ', '.join(f"Q{n}" for n in retiradas))
print('abertas, fora do banco:', ', '.join(f"Q{q['n_original']:03d} de {q['pdf_origem']}" for q in abertas))
