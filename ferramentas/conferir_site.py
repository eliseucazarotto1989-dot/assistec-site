"""
Confere se o site está coerente com o catálogo oficial (Montador de Pedidos Cavaletti).
Só lê os arquivos; não altera nada.

Uso (dentro da pasta do site):
    python ferramentas/conferir_site.py ["caminho do montador.html"]

Sai com código 1 se encontrar problema. Confere:
  1. o site foi gerado do montador atual (mesma assinatura do arquivo);
  2. todo produto/código do site existe no catálogo, na mesma linha;
  3. o site tem exatamente os modelos que a regra de publicação manda (gerar_catalogo.py: GRUPOS_NO_SITE e ESCOLHIDOS);
     o resto do catálogo fica só no Montador, de propósito;
  4. revestimentos e cores do site são exatamente os do catálogo;
  5. nenhum preço, desconto ou custo aparece nos arquivos públicos do site;
  6. as fotos são as originais da Cavaletti e do modelo certo;
  7. as páginas prontas (modelo/, linha/, ambiente/, llms.txt, sitemap.xml...) são as de hoje e não têm preço;
  8. o horário do rodapé é o mesmo da ficha da loja (index.html), que é o que as IAs leem;
  9. a página da cadeira (pasta monte/) foi feita deste catálogo, tem todas as imagens que usa e não tem preço.
"""
import json, os, re, sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gerar_catalogo as G  # mesmas regras de leitura do gerador
import paginas_prontas as PP

SITE = G.SITE


def pagina_da_cadeira(site, md5):
    """O que está errado na pasta monte/ (dados e imagens que o monte.js usa na página de cada modelo)."""
    pasta, erros = os.path.join(SITE, 'monte'), []
    ler = lambda a: json.load(open(os.path.join(pasta, *a.split('/')), encoding='utf-8'))
    tem = {os.path.relpath(os.path.join(r, a), pasta).replace(os.sep, '/') for r, _, arqs in os.walk(pasta) for a in arqs}
    ids = {p['id'] for p in site['products']}
    if {'origem.json', 'cores.json'} - tem:
        return ['a página da cadeira está sem a pasta monte/: rode ferramentas/gerar_catalogo.py.']
    if ler('origem.json') != {'montador': md5, 'catalogo': G.assinatura(site)}:
        erros.append('a página da cadeira (monte/) não é deste catálogo: rode ferramentas/gerar_catalogo.py.')
    fichas = {a[2:-5] for a in tem if a.startswith('m/')}
    if fichas != ids:
        erros.append('a página da cadeira tem modelo a mais ou a menos: ' + ', '.join(sorted(fichas ^ ids)[:10]))
    cores = ler('cores.json')
    usa = {'origem.json', 'cores.json'} | {f'amostra/{n}.jpg' for c in cores.values() for n in c.get('a', {}).values()}

    def camadas(f):
        """As imagens de uma foto: a parte fixa, uma para cada parte que troca de cor e, quando há, a do encosto em outra cor."""
        if 'p' not in f:
            return {f"foto/{f['ct']}_foto.webp"} if 'ct' in f else set()          # ct: foto que não muda de cor, cortada rente
        n = f"{'braco' if f.get('cena') else 'foto'}/{f.get('u', f['i'])}_"
        return {f'{n}{k}.webp' for k in ['base'] + [q['k'] for q in f['p']] + ['enc'] * bool(f.get('enc')) + ['foto'] * bool(f.get('cena') and f.get('r'))}
    for i in sorted(fichas & ids):
        d = ler(f'm/{i}.json')
        usa.add(f'm/{i}.json')
        usa |= {x + '.webp' for x in re.findall(r'"((?:peca|cad)/[^"]+)"', json.dumps(d, ensure_ascii=False))}
        cenas = []
        if d.get('mb'):
            usa.add(f'braco/{i}.json')
            cenas = ler(f'braco/{i}.json')['cenas'] if f'braco/{i}.json' in tem else []
        for f in d['fotos'] + cenas:
            usa |= camadas(f)
        if d.get('bb'):
            usa.add(f'base/{i}.json')
            for foto, x in (ler(f'base/{i}.json')['f'] if f'base/{i}.json' in tem else {}).items():
                for k, r in x.get('o', {}).items():
                    if 'b' in r:
                        usa |= {f'base/{foto}_{k}{fim}.webp' for fim in ['', '_e'][:1 + bool(r.get('e'))]}
        if d.get('cb'):                                          # apoio de cabeça que entra e sai da foto
            usa.add(f'cab/{i}.json')
            for foto, x in (ler(f'cab/{i}.json')['f'] if f'cab/{i}.json' in tem else {}).items():
                if x.get('b'):
                    usa |= {f'cab/{foto}{fim}.webp' for fim in [''] + ['_' + k for k in x['m']]}
        if d.get('ot'):                                          # outros braços (acessório) montados na foto
            usa.add(f'outro/{i}.json')
            for foto, x in (ler(f'outro/{i}.json')['f'] if f'outro/{i}.json' in tem else {}).items():
                for k, r in x['r'].items():
                    usa |= {f'outro/{foto}_{k}{fim}.webp' for fim in [''] + ['_' + m for m in r['m']] + ['_foto'] * r.get('f', 0)}
    if usa - tem:
        erros.append(f'faltam {len(usa - tem)} arquivos em monte/: ' + ', '.join(sorted(usa - tem)[:10]))
    if tem - usa:
        erros.append(f'sobram {len(tem - usa)} arquivos em monte/ que nenhuma página usa: ' + ', '.join(sorted(tem - usa)[:10]))

    def textos(x):
        """Só o que está escrito (nomes dos campos e textos): as listas de números são medidas da foto."""
        if isinstance(x, dict):
            return [t for k, v in x.items() for t in [k] + textos(v)]
        return [t for v in x for t in textos(v)] if isinstance(x, list) else [x] if isinstance(x, str) else []
    for a in sorted(tem):
        ruim = next((t for t in textos(ler(a)) if re.search(r'R\$|\b(pre[cç]o|price|desconto|custo|acrescer)|\d,\d\d(?!\d)', t, re.I)), None) if a.endswith('.json') else None
        if ruim:
            erros.append(f'monte/{a}: tem preço ou valor no texto')
    return erros


def main():
    caminho = sys.argv[1] if len(sys.argv) > 1 else G.PADRAO
    D, md5 = G.ler_montador(caminho)
    site = json.load(open(os.path.join(SITE, 'catalog-data.json'), encoding='utf-8'))
    erros, avisos = [], []

    # 1) assinatura
    if site['meta'].get('montadorMd5') != md5:
        erros.append('O catálogo mudou depois da última geração do site: rode ferramentas/gerar_catalogo.py.')

    # 2) códigos e linhas
    F = D['fams']
    linha_do_codigo = {}
    for it in D['items']:
        if it[3] and not it[5] and not G.fora_do_site(it[4]):
            linha_do_codigo.setdefault(it[3], set()).add(F[it[0]]['nome'])
    descs = {G.limpa(it[4]) for it in D['items'] if not it[5]}
    for p in site['products']:
        for v in p.get('variacoes', []):
            if v['codigo'] and p['line'] not in linha_do_codigo.get(v['codigo'], ()):
                erros.append(f"{p['id']}: código {v['codigo']} não existe na linha {p['line']} do catálogo")
            if v['descricao'] not in descs:
                erros.append(f"{p['id']}: configuração não existe no catálogo: {v['descricao'][:80]}")

    # 3) cobertura: o site tem exatamente os modelos e os códigos que o gerador publica hoje.
    #    O que vai ou não para o site é decidido em gerar_catalogo.py (GRUPOS_NO_SITE e ESCOLHIDOS):
    #    o resto do catálogo fica só no Montador, de propósito.
    RULES = {f['id']: D['matrix'].get(f['id'], []) for f in F}
    esperado, _ = G.gera(D, md5, falar=False)
    ids_site, ids_esp = {p['id'] for p in site['products']}, {p['id'] for p in esperado['products']}
    if ids_esp - ids_site:
        erros.append(f'{len(ids_esp - ids_site)} modelos deveriam estar no site e não estão: ' + ', '.join(sorted(ids_esp - ids_site)[:20]))
    if ids_site - ids_esp:
        erros.append(f'{len(ids_site - ids_esp)} modelos estão no site, mas pela regra ficam só no Montador: ' + ', '.join(sorted(ids_site - ids_esp)[:20]))
    no_site = {v['codigo'] for p in site['products'] for v in p.get('variacoes', []) if v['codigo']}
    cod_esp = {v['codigo'] for p in esperado['products'] for v in p.get('variacoes', []) if v['codigo']}
    if cod_esp - no_site:
        erros.append(f'{len(cod_esp - no_site)} códigos deveriam estar no site e não estão: ' + ', '.join(sorted(cod_esp - no_site)[:20]))
    if no_site - cod_esp:
        erros.append(f'{len(no_site - cod_esp)} códigos estão no site, mas pela regra ficam só no Montador: ' + ', '.join(sorted(no_site - cod_esp)[:20]))
    cats_site, cats_esp = {p['id']: p['category'] for p in site['products']}, {p['id']: p['category'] for p in esperado['products']}
    dif_cat = sorted(i for i in ids_site & ids_esp if cats_site[i] != cats_esp[i])
    if dif_cat:
        erros.append(f'{len(dif_cat)} modelos com categoria diferente da que o gerador dá: ' + ', '.join(dif_cat[:20]))
    so_montador = esperado['meta'].get('soNoMontador', 0)
    if site['meta'].get('soNoMontador') != so_montador:
        erros.append('O número de modelos que ficam só no Montador mudou: rode ferramentas/gerar_catalogo.py.')

    # 4) revestimentos e cores
    for nome, cores in site['revestimentos'].items():
        if nome.startswith('Plástico '):
            ref = [D['plCores'][k] for k in D['plRows'].get(nome[9:], [])]
        elif nome == 'PP (plástico)':
            ref = D['pp']
        elif nome.startswith('Lâmina do encosto '):
            fid = next((f['id'] for f in F if f['nome'] == nome[18:]), None)
            ref = ((D.get('laminas') or {}).get(fid) or {}).get('cores', [])
        else:
            ref = D['cores'].get('CEC - Stilo' if nome == 'CEC-Stilo' else nome)
        if ref is None:
            erros.append(f'revestimento "{nome}" não existe no catálogo')
            continue
        if [(c['nome'], c['codigo'], c['hex']) for c in cores] != [(c[0], c[1] or '', c[2]) for c in ref]:
            erros.append(f'cores de "{nome}" diferentes do catálogo')
    for p in site['products']:
        fid = next(f['id'] for f in F if f['nome'] == p['line'])
        aceitos = {G.nome_tecido(D['rows'][r]) for r in RULES[fid]}
        for r in p['revestimentos'] + p['telas']:
            if r in site['revestimentos'] and not (r in aceitos or r.startswith(('Plástico ', 'PP', 'Lâmina'))):
                erros.append(f"{p['id']}: {r} não é aceito pela linha {p['line']} no catálogo")

    # 5) nenhum preço nos arquivos públicos
    publicos = ['catalog-data.json', 'product-images.json', 'index.html', 'catalogo.html', 'produto.html', 'projeto.html',
                'privacidade.html', 'termos.html', '404.html', 'login.html', 'showroom.js', 'monte.js']
    for arq in publicos:
        txt = open(os.path.join(SITE, arq), encoding='utf-8').read()
        if arq.endswith('.json'):
            if re.search(r'R\$|"(preco|price|valor|desconto|custo)"\s*:', txt, re.I):
                erros.append(f'{arq}: tem campo de preço ou "R$"')
        elif re.search(r'R\$\s*\d', txt):
            erros.append(f'{arq}: mostra valor em R$')
    precos = {e[3] for it in D['items'] for e in it[7]}
    numeros = set(float(x.replace('.', '').replace(',', '.')) for x in re.findall(r'\b\d{1,3}(?:\.\d{3})*,\d{2}\b', open(os.path.join(SITE, 'catalog-data.json'), encoding='utf-8').read()))
    if numeros & precos:
        erros.append('catalog-data.json tem valores no formato de preço: ' + ', '.join(map(str, sorted(numeros & precos)[:10])))

    # 6) fotos: só originais da Cavaletti, salvas no próprio site, do mesmo modelo
    galeria = json.load(open(os.path.join(SITE, 'product-images.json'), encoding='utf-8'))
    for p in site['products']:
        srcs = [p['image']] + galeria.get(p['id'], []) if p['image'] else galeria.get(p['id'], [])
        for src in srcs:
            if not src.startswith('img/cavaletti/'):
                erros.append(f"{p['id']}: foto fora das originais da Cavaletti: {src[:80]}")
            elif not os.path.exists(os.path.join(SITE, src)):
                erros.append(f"{p['id']}: arquivo de foto não encontrado: {src}")
        mod = p['code'].replace('.', '')
        for f in p.get('fotos', []):
            if mod and mod not in f['legenda'].replace('.', ''):
                erros.append(f"{p['id']}: foto de outro modelo ({f['legenda'][:60]})")
    sem_foto = [p['id'] for p in site['products'] if not p['image']]
    if sem_foto:
        avisos.append(f'{len(sem_foto)} produtos sem foto oficial no site da Cavaletti: ' + ', '.join(sem_foto[:15]) + (' …' if len(sem_foto) > 15 else ''))

    # 7) páginas prontas para os robôs das IAs e os buscadores
    velhas = PP.confere(site)
    if velhas:
        erros.append(f'{len(velhas)} páginas prontas desatualizadas: rode ferramentas/paginas_prontas.py. ' + ', '.join(velhas[:10]))
    prontas = PP.paginas(site)
    for arq, txt in prontas.items():
        valores = {float(x.replace('.', '').replace(',', '.')) for x in re.findall(r'\b\d{1,3}(?:\.\d{3})*,\d{2}\b', txt)}
        if re.search(r'R\$', txt) or valores & precos:
            erros.append(f'{arq}: tem "R$" ou valor no formato de preço')

    # 8) horário: rodapé (Seg–Sex 8h–18h / Sáb 8h–12h) x ficha da loja
    inicio = PP.le('index.html')
    loja = PP.prepara(site)['loja']
    curto = lambda h: h.lstrip('0').replace(':00', 'h').replace(':', 'h')
    for o in loja['openingHoursSpecification']:
        if f"{curto(o['opens'])}–{curto(o['closes'])}" not in inicio:
            erros.append(f"index.html: o horário do rodapé não é o da ficha da loja ({o['opens']}–{o['closes']})")

    # 9) página da cadeira
    erros += pagina_da_cadeira(site, md5)

    print(f"Site: {len(site['products'])} produtos, {len(no_site)} códigos Cavaletti, {len(site['revestimentos'])} revestimentos.")
    print(f'{len(prontas)} arquivos prontos para os robôs das IAs e os buscadores.')
    print(f"Outros {so_montador} modelos do catálogo ficam só no Montador, pela regra aprovada (gerar_catalogo.py).")
    for a in avisos:
        print('AVISO:', a)
    if erros:
        print(f'\n{len(erros)} PROBLEMA(S):')
        for e in erros[:60]:
            print(' -', e)
        sys.exit(1)
    print('\nOK: o site está coerente com o catálogo e não mostra preços.')


if __name__ == '__main__':
    main()
