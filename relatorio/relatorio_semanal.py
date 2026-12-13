#!/usr/bin/env python3
"""Relatório semanal de desempenho do ARCCORE R+ de Cirurgia.

Uso: python3 -I relatorio_semanal.py dados.json AAAA-MM-DD saida_dir
  dados.json = {
    "dias": [{"id":"AAAA-MM-DD","feitas":N,"certas":N,"uso":seg,"usoRev":seg,
              "conf":{"certeza":{"f":N,"c":N},...},"porBanco":{"id":{"f":N,"c":N}}}, ...],
    "respostas": [{"banco":"id","tema":"...","acertou":true,"em":"ISO UTC"}, ...],
    "gerados": {"pdf-xxxx":"Título do quiz", ...},
    "meta": 30
  }
  AAAA-MM-DD = último dia da semana do relatório (inclusive). A semana vai da
  segunda-feira dessa data até ela (seg–dom, como no app).
Gera saida_dir/relatorio.html e saida_dir/relatorio.txt e imprime o assunto.
"""
import json, sys, os, datetime as dt
from collections import defaultdict

BANCOS = {
    'cirurgia-vascular-2': 'Vascular II', 'cirurgia-colon-reto': 'Cólon e Reto',
    'cirurgia-estomago': 'Estômago', 'cirurgia-pancreas': 'Pâncreas',
    'tumores-pele-sarcomas': 'Pele e Sarcomas', 'vias-biliares': 'Vias Biliares',
    'uro-oncologia': 'Uro-Oncologia', 'cirurgia-toracica': 'Torácica',
}
APP = 'https://claude.ai/artifact/LK7xZvEbLzo2mfGbtKUmWh'
VERDE = '#0f5e4c'
TZ = dt.timezone(dt.timedelta(hours=-3))  # America/Fortaleza (sem horário de verão)
N_SEMANAS = 6


def d(s):
    return dt.date.fromisoformat(s[:10])


def pct(c, f):
    return round(100 * c / f) if f else None


def hm(seg):
    seg = int(seg or 0)
    h, m = divmod(seg // 60, 60)
    return f'{h}h{m:02d}' if h else f'{m} min'


def br(x):
    return x.strftime('%d/%m')


def seta(delta, unid='', inverso=False):
    if delta is None:
        return ''
    if delta == 0:
        return f'<span style="color:#777">= igual</span>'
    bom = (delta > 0) != inverso
    cor = '#1a7f37' if bom else '#c0392b'
    s = '▲' if delta > 0 else '▼'
    return f'<span style="color:{cor}">{s} {abs(delta)}{unid}</span>'


def seta_t(delta):
    if not delta:
        return '<span style="color:#777">= igual</span>'
    cor = '#1a7f37' if delta > 0 else '#c0392b'
    return f'<span style="color:{cor}">{"▲" if delta > 0 else "▼"} {hm(abs(delta))}</span>'


def main():
    dados = json.load(open(sys.argv[1], encoding='utf-8'))
    fim = d(sys.argv[2])
    out = sys.argv[3]
    os.makedirs(out, exist_ok=True)
    meta = dados.get('meta') or 30
    gerados = dados.get('gerados', {})

    def nome(b):
        return BANCOS.get(b) or gerados.get(b) or b

    ini = fim - dt.timedelta(days=fim.weekday())
    dias = {x['id']: x for x in dados['dias']}

    def semana(i0):
        i1 = i0 + dt.timedelta(days=6)
        r = dict(ini=i0, fim=i1, f=0, c=0, uso=0, rev=0, ativos=0, metas=0,
                 banco=defaultdict(lambda: [0, 0]), conf=defaultdict(lambda: [0, 0]),
                 porDia=[])
        k = i0
        while k <= i1:
            x = dias.get(k.isoformat())
            f = (x or {}).get('feitas', 0)
            r['porDia'].append((k, f, (x or {}).get('certas', 0)))
            if x:
                r['f'] += f
                r['c'] += x.get('certas', 0)
                r['uso'] += x.get('uso', 0) or 0
                r['rev'] += x.get('usoRev', 0) or 0
                if f > 0:
                    r['ativos'] += 1
                if f >= meta:
                    r['metas'] += 1
                for b, v in (x.get('porBanco') or {}).items():
                    r['banco'][b][0] += v.get('f', 0)
                    r['banco'][b][1] += v.get('c', 0)
                for cf, v in (x.get('conf') or {}).items():
                    r['conf'][cf][0] += v.get('f', 0)
                    r['conf'][cf][1] += v.get('c', 0)
            k += dt.timedelta(days=1)
        r['p'] = pct(r['c'], r['f'])
        return r

    sems = [semana(ini - dt.timedelta(days=7 * i)) for i in range(N_SEMANAS)]
    atual, ant = sems[0], sems[1]
    anteriores = [s for s in sems[1:] if s['f'] > 0]
    parcial = fim < atual['fim']

    # histórico por banco antes desta semana (todas as datas)
    hist = defaultdict(lambda: [0, 0])
    for k, x in dias.items():
        if d(k) < ini:
            for b, v in (x.get('porBanco') or {}).items():
                hist[b][0] += v.get('f', 0)
                hist[b][1] += v.get('c', 0)

    # temas da semana (última resposta de cada questão caiu na semana)
    temas = defaultdict(lambda: [0, 0])
    for r in dados.get('respostas', []):
        try:
            loc = dt.datetime.fromisoformat(r['em'].replace('Z', '+00:00')).astimezone(TZ).date()
        except Exception:
            continue
        if ini <= loc <= fim:
            b = r['banco']
            t = gerados.get(b) if b.startswith('pdf-') else f"{nome(b)} · {r.get('tema') or '—'}"
            if b.startswith('pdf-'):
                t = f"Quiz de PDF · {t or b}"
            temas[t][0] += 1
            temas[t][1] += 1 if r.get('acertou') else 0

    # ---------- textos ----------
    nd = (fim - ini).days + 1
    # semana em andamento: compara com os mesmos dias da semana passada
    antf = sum(x[1] for x in ant['porDia'][:nd]); antc = sum(x[2] for x in ant['porDia'][:nd])
    antuso = 0
    for k0 in ant['porDia'][:nd]:
        antuso += (dias.get(k0[0].isoformat()) or {}).get('uso', 0) or 0
    antp = pct(antc, antf)
    vs = 'vs semana passada' if not parcial else f'vs mesmos {nd} dias da semana passada'
    dq = atual['f'] - antf if antf or atual['f'] else None
    dp = (atual['p'] - antp) if atual['p'] is not None and antp is not None else None
    duso = (atual['uso'] - antuso) if (atual['uso'] or antuso) else None
    media_ant_q = round(sum(s['f'] for s in anteriores) / len(anteriores)) if anteriores else None
    media_ant_p = pct(sum(s['c'] for s in anteriores), sum(s['f'] for s in anteriores)) if anteriores else None

    rotulo = f"{br(atual['ini'])} a {br(fim)}" + (' (parcial)' if parcial else '')
    assunto = (f"📊 Relatório semanal ARCCORE ({br(atual['ini'])}–{br(fim)}): "
               f"{atual['f']} questões, {atual['p'] if atual['p'] is not None else '—'}% de acerto")

    destaques = []
    if atual['f'] and media_ant_q is not None:
        if atual['f'] > media_ant_q:
            destaques.append(f"Você fez {atual['f']} questões, acima da sua média das semanas anteriores ({media_ant_q}).")
        else:
            destaques.append(f"Você fez {atual['f']} questões, abaixo da sua média das semanas anteriores ({media_ant_q}).")
    if atual['p'] is not None and media_ant_p is not None:
        dif = atual['p'] - media_ant_p
        if dif >= 2:
            destaques.append(f"Seu acerto subiu para {atual['p']}% (média anterior {media_ant_p}%).")
        elif dif <= -2:
            destaques.append(f"Seu acerto caiu para {atual['p']}% (média anterior {media_ant_p}%). Vale revisar os temas abaixo.")
        else:
            destaques.append(f"Acerto estável em {atual['p']}% (média anterior {media_ant_p}%).")
    melhor = max(atual['porDia'], key=lambda t: t[1])
    if melhor[1]:
        dn = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'][melhor[0].weekday()]
        destaques.append(f"Melhor dia: {dn} {br(melhor[0])}, com {melhor[1]} questões ({pct(melhor[2], melhor[1])}% de acerto).")
    if atual['ativos'] < (fim - ini).days + 1:
        destaques.append(f"Você estudou em {atual['ativos']} de {(fim - ini).days + 1} dias. A meta de {meta}/dia foi batida em {atual['metas']}.")
    else:
        destaques.append(f"Estudou todos os dias. A meta de {meta}/dia foi batida em {atual['metas']}.")

    # ---------- HTML ----------
    S = 'font-family:Arial,Helvetica,sans-serif;color:#1d2b27'
    td = 'padding:6px 8px;border-bottom:1px solid #e6ece9;font-size:14px'
    th = 'padding:6px 8px;border-bottom:2px solid #0f5e4c;font-size:12px;text-align:left;color:#555;text-transform:uppercase'

    def kpi(t, v, extra=''):
        return (f'<td style="padding:10px;border:1px solid #e6ece9;border-radius:8px;width:25%;vertical-align:top">'
                f'<div style="font-size:12px;color:#666">{t}</div>'
                f'<div style="font-size:24px;font-weight:bold;color:{VERDE}">{v}</div>'
                f'<div style="font-size:12px">{extra}</div></td>')

    h = [f'<div style="{S};max-width:640px;margin:auto">']
    h.append(f'<div style="background:{VERDE};color:#fff;padding:16px 20px;border-radius:10px 10px 0 0">'
             f'<div style="font-size:13px;opacity:.85">ARCCORE R+ de Cirurgia</div>'
             f'<div style="font-size:22px;font-weight:bold">Relatório semanal · {rotulo}</div></div>')
    h.append('<div style="padding:16px 4px">')
    h.append('<p style="margin:0 0 12px">Olá, Miguel! Aqui está o seu desempenho da semana e a comparação com as semanas anteriores.</p>')
    h.append('<table style="width:100%;border-collapse:separate;border-spacing:6px"><tr>')
    h.append(kpi('Questões', atual['f'], seta(dq) + ' ' + vs if dq is not None else ''))
    h.append(kpi('Acerto', f"{atual['p']}%" if atual['p'] is not None else '—', seta(dp, ' p.p.') + ' ' + vs if dp is not None else ''))
    h.append(kpi('Dias estudados', f"{atual['ativos']}/{(fim - ini).days + 1}", f"meta batida em {atual['metas']}"))
    h.append(kpi('Tempo de uso', hm(atual['uso']), (seta_t(duso) + ' ' + vs) if duso is not None else ''))
    h.append('</tr></table>')
    if atual['rev']:
        h.append(f'<p style="font-size:13px;color:#555;margin:4px 6px">Tempo em revisões do cronograma: {hm(atual["rev"])}.</p>')

    h.append(f'<h3 style="color:{VERDE};margin:18px 0 6px">Destaques</h3><ul style="margin:0;padding-left:20px">')
    for x in destaques:
        h.append(f'<li style="margin:4px 0">{x}</li>')
    h.append('</ul>')

    # evolução
    h.append(f'<h3 style="color:{VERDE};margin:18px 0 6px">Evolução nas últimas {N_SEMANAS} semanas</h3>')
    h.append(f'<table style="width:100%;border-collapse:collapse"><tr><th style="{th}">Semana</th><th style="{th}">Questões</th>'
             f'<th style="{th}">Acerto</th><th style="{th}">Dias</th><th style="{th}">Tempo</th></tr>')
    mx = max(s['f'] for s in sems) or 1
    for s in sems:
        w = max(2, round(120 * s['f'] / mx)) if s['f'] else 0
        bar = f'<span style="display:inline-block;height:8px;width:{w}px;background:{VERDE};border-radius:4px;margin-right:6px"></span>' if w else ''
        lab = f"{br(s['ini'])}–{br(s['fim'])}" + (' <b>(esta)</b>' if s is atual else '')
        h.append(f'<tr><td style="{td}">{lab}</td><td style="{td}">{bar}{s["f"]}</td>'
                 f'<td style="{td}">{str(s["p"]) + "%" if s["p"] is not None else "—"}</td>'
                 f'<td style="{td}">{s["ativos"]}</td><td style="{td}">{hm(s["uso"]) if s["uso"] else "—"}</td></tr>')
    h.append('</table><p style="font-size:12px;color:#777;margin:4px 0">Tempo de uso só é medido desde 29/11.</p>')

    # por banco
    if atual['banco']:
        h.append(f'<h3 style="color:{VERDE};margin:18px 0 6px">Por banco / quiz nesta semana</h3>')
        h.append(f'<table style="width:100%;border-collapse:collapse"><tr><th style="{th}">Banco</th><th style="{th}">Questões</th>'
                 f'<th style="{th}">Acerto</th><th style="{th}">Antes desta semana</th></tr>')
        for b, (f, c) in sorted(atual['banco'].items(), key=lambda kv: -kv[1][0]):
            hf, hc = hist.get(b, [0, 0])
            p = pct(c, f); hp = pct(hc, hf)
            comp = f"{hp}% ({hf} q) {seta(p - hp, ' p.p.')}" if hp is not None and p is not None else 'primeira semana'
            rot = nome(b) if not b.startswith('pdf-') else f'Quiz de PDF · {nome(b)}'
            h.append(f'<tr><td style="{td}">{rot}</td><td style="{td}">{f}</td><td style="{td}">{p}%</td><td style="{td}">{comp}</td></tr>')
        h.append('</table>')

    # temas
    if temas:
        fortes = sorted([(t, v) for t, v in temas.items()], key=lambda kv: -kv[1][0])[:8]
        fracos = sorted([(t, v) for t, v in temas.items() if v[0] >= 3 and pct(v[1], v[0]) < 80],
                        key=lambda kv: pct(kv[1][1], kv[1][0]))[:5]
        h.append(f'<h3 style="color:{VERDE};margin:18px 0 6px">Temas mais estudados</h3>')
        h.append(f'<table style="width:100%;border-collapse:collapse"><tr><th style="{th}">Tema</th><th style="{th}">Questões</th><th style="{th}">Acerto</th></tr>')
        for t, (f, c) in fortes:
            h.append(f'<tr><td style="{td}">{t}</td><td style="{td}">{f}</td><td style="{td}">{pct(c, f)}%</td></tr>')
        h.append('</table>')
        if fracos:
            h.append(f'<h3 style="color:#c0392b;margin:18px 0 6px">Temas a reforçar</h3><ul style="margin:0;padding-left:20px">')
            for t, (f, c) in fracos:
                h.append(f'<li style="margin:4px 0">{t}: {c}/{f} ({pct(c, f)}%)</li>')
            h.append('</ul>')
        h.append('<p style="font-size:12px;color:#777;margin:4px 0">Temas contam a última resposta de cada questão feita na semana.</p>')

    # confiança
    if atual['conf']:
        nomes = {'certeza': 'Com certeza', 'duvida': 'Na dúvida', 'chute': 'Chute'}
        parts = []
        for k in ('certeza', 'duvida', 'chute'):
            if k in atual['conf'] and atual['conf'][k][0]:
                f, c = atual['conf'][k]
                parts.append(f'{nomes[k]}: {f} ({pct(c, f)}% certas)')
        if parts:
            h.append(f'<h3 style="color:{VERDE};margin:18px 0 6px">Confiança nas respostas</h3><p style="margin:0">{" · ".join(parts)}</p>')

    h.append(f'<p style="margin:22px 0"><a href="{APP}" style="background:{VERDE};color:#fff;padding:10px 18px;border-radius:20px;text-decoration:none;font-weight:bold">Abrir o ARCCORE</a></p>')
    h.append('<p style="font-size:12px;color:#888">Relatório automático enviado toda segunda-feira de manhã com a semana anterior (seg–dom).</p>')
    h.append('</div></div>')
    html = '\n'.join(h)

    # ---------- texto ----------
    t = [f'ARCCORE R+ de Cirurgia · Relatório semanal · {rotulo}', '',
         f"Questões: {atual['f']} ({vs}: {antf})",
         f"Acerto: {atual['p']}% ({vs}: {antp}%)",
         f"Dias estudados: {atual['ativos']}, meta batida em {atual['metas']}",
         f"Tempo de uso: {hm(atual['uso'])} (revisões {hm(atual['rev'])})", '']
    t += ['Destaques:'] + [f'- {x}' for x in destaques] + ['', 'Evolução:']
    for s in sems:
        t.append(f"- {br(s['ini'])}–{br(s['fim'])}: {s['f']} questões, {s['p'] if s['p'] is not None else '—'}%, {s['ativos']} dias")
    t += ['', APP]
    open(os.path.join(out, 'relatorio.html'), 'w', encoding='utf-8').write(html)
    open(os.path.join(out, 'relatorio.txt'), 'w', encoding='utf-8').write('\n'.join(t))
    print(assunto)


if __name__ == '__main__':
    main()
