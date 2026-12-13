#!/usr/bin/env python3
"""Monta o backup semanal do ARCCORE no mesmo formato do botão "Baixar backup" do app.

Uso: python3 -I montar_backup.py PASTA_ENTRADA ARQUIVO_SAIDA.json
  PASTA_ENTRADA tem um arquivo por página lida do banco do artifact (db_list com as_file),
  com o nome começando pela coleção: respostas.txt, respostas-2.txt, dias.txt, ...
  O documento config/geral vai num arquivo config-geral.json com o corpo do documento.
O arquivo gerado pode ser restaurado no app em "Restaurar backup".
"""
import datetime as dt, json, os, sys

COLS = ['respostas', 'dias', 'notas', 'destaques', 'cartoes', 'simulados', 'apostilas', 'gerados', 'gquestoes',
        'resumos', 'clquestoes', 'climports', 'iamquestoes', 'iamimports', 'reportes']


def linhas_de_documentos(caminho):
    dec = json.JSONDecoder()
    for linha in open(caminho, encoding='utf-8'):
        i = linha.find('{')
        while i >= 0:
            try:
                obj, _ = dec.raw_decode(linha, i)
            except ValueError:
                i = linha.find('{', i + 1); continue
            if isinstance(obj, dict) and 'id' in obj and isinstance(obj.get('data'), dict):
                yield obj['id'], obj['data']
            break


def main(entrada, saida):
    colecoes = {c: {} for c in COLS}
    docs = {}
    for nome in sorted(os.listdir(entrada)):
        caminho = os.path.join(entrada, nome)
        if nome == 'config-geral.json':
            docs['config/geral'] = json.load(open(caminho, encoding='utf-8')); continue
        col = next((c for c in sorted(COLS, key=len, reverse=True) if nome.startswith(c)), None)
        if not col:
            continue
        for id_, data in linhas_de_documentos(caminho):
            colecoes[col][id_] = data
    total = sum(len(v) for v in colecoes.values()) + len(docs)
    pacote = {'app': 'ARCCORE R+', 'formato': 1, 'versao': 'backup-semanal',
              'em': dt.datetime.now(dt.timezone.utc).isoformat(), 'origem': 'nuvem',
              'total': total, 'colecoes': colecoes, 'docs': docs}
    with open(saida, 'w', encoding='utf-8') as f:
        json.dump(pacote, f, ensure_ascii=False)
    resumo = ', '.join(f'{c} {len(v)}' for c, v in colecoes.items() if v)
    print(f'backup: {total} registros ({resumo})')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
