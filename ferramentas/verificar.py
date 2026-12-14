"""Verificação completa antes de publicar. Só publique se terminar com "TUDO CERTO".

Uso (na raiz do repositório): python3 ferramentas/verificar.py
Passos: 1) confere os bancos de questões; 2) monta dist/index.html; 3) confere a sintaxe do JavaScript;
4) roda os testes automáticos num Chrome sem janela (precisa de npm install em ferramentas/testes);
5) monta o site próprio e 6) testa o site com um Supabase falso.
"""
import os, re, subprocess, sys
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def passo(nome, cmd):
    print(f'\n=== {nome} ===', flush=True)
    r = subprocess.run(cmd, cwd=RAIZ)
    if r.returncode != 0:
        print(f'\nPAROU em "{nome}". Corrija antes de publicar.'); sys.exit(1)

passo('1. Bancos de questões', [sys.executable, 'ferramentas/validar_bancos.py'])
passo('2. Montar dist/index.html', [sys.executable, 'ferramentas/montar.py'])
html = open(os.path.join(RAIZ, 'dist', 'index.html'), encoding='utf-8').read()
scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
os.makedirs(os.path.join(RAIZ, 'dist'), exist_ok=True)
for i, js in enumerate(scripts):
    open(os.path.join(RAIZ, 'dist', f'_script{i}.js'), 'w', encoding='utf-8').write(js)
passo('3. Sintaxe do JavaScript', ['node', '-e', 'for (const f of process.argv.slice(1)) new Function(require("fs").readFileSync(f, "utf8")); console.log("sintaxe ok")']
      + [f'dist/_script{i}.js' for i in range(len(scripts))])
for i in range(len(scripts)): os.remove(os.path.join(RAIZ, 'dist', f'_script{i}.js'))
if not os.path.isdir(os.path.join(RAIZ, 'ferramentas', 'testes', 'node_modules')):
    passo('4a. Instalar dependências dos testes', ['npm', 'install', '--silent', '--prefix', 'ferramentas/testes'])
passo('4. Testes automáticos', ['node', 'ferramentas/testes/rodar_testes.js'])
os.environ.setdefault('SUPABASE_URL', 'https://teste.supabase.co'); os.environ.setdefault('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_teste')
passo('5. Montar o site próprio (dist-site/)', ['node', 'site/montar-site.mjs'])
passo('6. Testes do site próprio (login, acesso pago, Supabase, IA)', ['node', 'ferramentas/testes/site_teste.js'])
passo('7. Testes do servidor (quem pode baixar questões e usar a IA)', ['node', 'ferramentas/testes/api_teste.mjs'])
passo('8. Testes do painel do gestor (turmas, relatórios, quem vê o quê)', ['node', 'ferramentas/testes/painel_teste.mjs'])
print('\nTUDO CERTO: pode publicar dist/index.html.')
