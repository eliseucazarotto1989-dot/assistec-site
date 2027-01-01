"""
Páginas prontas: o texto de cada modelo, linha e ambiente já escrito dentro do HTML.

Por quê: no navegador, as telas do site são montadas pelo showroom.js. Os robôs das IAs (ChatGPT, Claude, Perplexity...)
não rodam esse programa: viam só o topo e o rodapé, sem nenhuma cadeira. Com a página pronta, cada modelo tem o seu
endereço, título, foto e texto (e a prévia do link no WhatsApp mostra a cadeira certa).
Para o cliente nada muda: a página pronta carrega o mesmo showroom.js, que põe a tela de sempre no lugar do texto.

Tudo sai do catalog-data.json e, para as peças e os acessórios, de monte/m/<id>.json (os dados da página da cadeira);
nenhum dos dois tem preços. O topo e o rodapé vêm do produto.html e do catalogo.html;
telefone, endereço e horário vêm dos dados da loja no index.html (application/ld+json).

Uso (dentro da pasta do site), quando mudar o topo, o rodapé, os dados da loja ou o número ?v=:
    python ferramentas/paginas_prontas.py
O gerar_catalogo.py já faz isto no fim.

Gera:
    modelo/<id>.html, linha/<linha>.html, ambiente/<id>.html
    index.html e catalogo.html   só o trecho entre <!-- pronto --> e <!-- /pronto -->
    llms.txt                     resumo do site em texto, para agentes de IA
    sitemap.xml                  lista de páginas para o Google e os outros buscadores
"""
import collections, html, json, os, re, sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gerar_catalogo import SITE, norm, slug

URL = 'https://assistecrb.net/'
PASTAS = ('modelo', 'linha', 'ambiente')
AVISO = '<!-- Página gerada por ferramentas/paginas_prontas.py: não edite à mão. -->'
SEM_PRECO = 'O site não mostra preços: os valores são informados pela Assistec no orçamento, sem compromisso.'

# Abreviações da tabela da Cavaletti (as mesmas que a busca do site entende: POR_EXTENSO, no showroom.js)
ABREVIACOES = [('Cad.', 'cadeira'), ('Polt.', 'poltrona'), ('Girat.', 'giratória'), ('Presid.', 'presidente'), ('Secret.', 'secretária'),
               ('Exec.', 'executiva'), ('Execut.', 'executiva'), ('Aprox.', 'aproximação'), ('Audit.', 'auditório'), ('Conj.', 'conjunto'),
               ('Pran.', 'prancheta'), ('Rod.', 'rodízio'), ('Enc.', 'encosto'), ('c/', 'com'), ('s/', 'sem')]


# ---------- utilidades ----------
def e(s):
    return html.escape(str(s or ''), quote=True)


def le(arq):
    with open(os.path.join(SITE, arq), encoding='utf-8') as f:
        return f.read()


def plural(n, um, varios):
    return f'{n:,}'.replace(',', '.') + ' ' + (um if n == 1 else varios)


def troca(texto, padrao, novo, onde):
    """Troca exatamente um trecho; se o modelo da página mudou e o trecho não está mais lá, avisa em vez de gerar errado."""
    saida, n = re.subn(padrao, lambda m: novo, texto, count=1, flags=re.S)
    if n != 1:
        sys.exit(f'{onde}: não achei o trecho {padrao!r}. O arquivo mudou? Ajuste ferramentas/paginas_prontas.py.')
    return saida


def titulo(p):
    """O nome do modelo sem o " - Linha X" (igual ao titulo() do showroom.js)."""
    return re.sub(r'\s+Linha\s+[\wÀ-ú /]+$', '', re.sub(r'\s+-\s+Linha\s+.*$', '', p['name'], flags=re.I), flags=re.I).strip()


url_modelo = lambda p: f"modelo/{p['id']}.html"
url_linha = lambda l: f"linha/{l['slug']}.html"
url_ambiente = lambda a: f"ambiente/{a['id']}.html"


# ---------- o catálogo, com os mesmos nomes e grupos que aparecem na tela ----------
def prepara(dados):
    js = le('showroom.js')
    nome_cat = dict(re.findall(r"'([^']+)': '([^']+)'", re.search(r'const NOME_CAT = \{(.*?)\};', js, re.S)[1]))
    produtos, mapa = dados['products'], {}
    for p in produtos:
        mapa.setdefault(p['line'], []).append(p)
    linhas = []
    for nome, itens in mapa.items():
        cats = [c for c, _ in collections.Counter(p['category'] for p in itens).most_common()]
        linhas.append({'nome': nome, 'slug': slug(nome), 'itens': sorted(itens, key=lambda p: not p['image']),
                       'cats': [nome_cat.get(c, c) for c in cats]})
    ambientes = []
    lista = re.search(r'const AMBIENTES = \[(.*?)\n    \];', js, re.S)[1]
    for i, nome, desc, cats in re.findall(r"\{ id: '(\w+)', nome: '([^']+)', desc: '([^']+)',\s*cats: \[(.*?)\]", lista, re.S):
        itens = [p for p in produtos if p['category'] in re.findall(r"'([^']+)'", cats)]
        if itens:                                        # ambiente sem modelo não aparece no site
            ambientes.append({'id': i, 'nome': nome, 'desc': desc, 'itens': sorted(itens, key=lambda p: not p['image'])})
    loja = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', le('index.html'), re.S)[1])['@graph'][0]
    fone = re.sub(r'^\+55 (\d\d) ', r'(\1) ', loja['telephone'])
    return {'produtos': produtos, 'revest': dados['revestimentos'], 'linhas': sorted(linhas, key=lambda l: norm(l['nome'])),
            'ambientes': ambientes, 'cat': lambda p: nome_cat.get(p['category'], p['category']), 'loja': loja, 'fone': fone,
            'whats': 'https://wa.me/' + re.search(r"const WHATS = '(\d+)'", js)[1],
            'rua': loja['address']['streetAddress'], 'cidade': f"{loja['address']['addressLocality']}/{loja['address']['addressRegion']}"}


def horario(loja):
    """'segunda a sexta, das 8h às 18h; sábado, das 8h às 12h', a partir dos dados da loja."""
    dias = {'Monday': 'segunda', 'Tuesday': 'terça', 'Wednesday': 'quarta', 'Thursday': 'quinta', 'Friday': 'sexta', 'Saturday': 'sábado', 'Sunday': 'domingo'}
    hora = lambda h: h.replace(':00', 'h').replace(':', 'h').lstrip('0')
    partes = []
    for o in loja['openingHoursSpecification']:
        d = o['dayOfWeek'] if isinstance(o['dayOfWeek'], list) else [o['dayOfWeek']]
        partes.append((dias[d[0]] + (' a ' + dias[d[-1]] if len(d) > 1 else '')) + f", das {hora(o['opens'])} às {hora(o['closes'])}")
    return '; '.join(partes)


# ---------- pedaços de texto ----------
def migalha(*partes):
    return '<nav class="migalha" aria-label="Você está em">' + '/'.join(f'<a href="{u}">{e(t)}</a>' if u else f'<span>{e(t)}</span>' for t, u in partes) + '</nav>'


def quem_vende(c):
    return (f'<p>À venda na <a href="index.html">Assistec Informática</a>, revenda autorizada Cavaletti em {e(c["cidade"])} e região: {e(c["rua"])}. '
            f'WhatsApp e telefone <a href="{c["whats"]}">{e(c["fone"])}</a>. Produto original Cavaletti, com garantia de fábrica. {SEM_PRECO}</p>')


def lista(itens):
    return '<ul>\n' + ''.join(f'<li>{i}</li>\n' for i in itens) + '</ul>'


def item_modelo(p, c, com_linha=False):
    return (f'<a href="{url_modelo(p)}">{e(titulo(p))}</a>' + (f', linha {e(p["line"])}' if com_linha else '')
            + f' (modelo {e(p["code"])}): {e(c["cat"](p).lower())}, {plural(len(p["variacoes"]), "configuração", "configurações")}')


def cores(nome, c):
    """'Vinil: Preto (132), Azul (140)...', com o mesmo rótulo que o configurador usa."""
    rotulo = re.sub(r'^Lâmina do encosto .*', 'Lâmina', nome)
    return f'<b>{e(rotulo)}</b>: ' + ', '.join(e(x['nome'] + (f" ({x['codigo']})" if x['codigo'] else '')) for x in c['revest'].get(nome, []))


def pecas_e_acessorios(p):
    """O que a página da cadeira deixa escolher além do revestimento: peças, cor da estrutura, segunda cor e acessórios.
    Mesmos nomes, códigos e explicações da tela (monte/m/<id>.json, feito por gerar_monte.py)."""
    arq = f"monte/m/{p['id']}.json"
    if not os.path.exists(os.path.join(SITE, arq)):
        return []
    d, linhas, blocos = json.loads(le(arq)), [], []

    def item(x, nome=''):
        b = d.get('bx', {}).get(x.get('b'))                     # a explicação dos braços e do apoio de cabeça é uma só, no balão da foto e aqui
        texto = ' '.join(t for t in ([x.get('e') or b['c']] + [m[1] for m in b['f']] if b else [x.get('e', '')]) + [x.get('ob', '')] if t)
        return e(nome or x['t']) + (f" (código Cavaletti {e(x['c'])})" if x.get('c') else '') + (f': {e(texto)}' if texto else '')

    def opcoes(titulo, itens):
        textos = [item(x) for x in itens]
        return f'<b>{e(titulo)}</b>: ' + ', '.join(textos) if all(': ' not in t for t in textos) else f'<b>{e(titulo)}</b>:\n' + lista(textos)
    linhas += [f'<b>{e(f["n"])}</b>, em todas as configurações: {item(f)}' for f in d.get('fixo', []) if f['k'] not in ('est', 'cor')]
    for f, quando in [(f, 'à escolha') for f in d['fac']] + [(f, 'conforme a configuração') for f in d.get('au', []) if f['k'] != 'tipo']:
        itens = [x for x in f['o'] if x['t']]
        if f['k'] not in ('est', 'cor') and itens:              # a estrutura vem logo abaixo, com as cores
            linhas.append(opcoes(f"{f['n']}, {quando}", itens))
    for x in d['pt']:
        if x['k'] == 'e' and len(x['o']) > 1:
            linhas.append(f'<b>{e(x["n"])}, cor à escolha</b>: ' + ', '.join(e(o['n'] + (f" ({o['cod']})" if o.get('cod') else '')) for o in x['o']))
        if x.get('dois'):
            a, b = x['dois']['a'].lower(), x['dois']['b'].lower()
            linhas.append(f'<b>Duas cores</b>: {e(a)} em uma cor e {e(b)} em outra, do mesmo revestimento' + (', na versão Revestida Duas Cores' if 'se' in x['dois'] else ''))
    if linhas:
        blocos += ['<h2>Peças e opções</h2>', lista(linhas)]
    if d.get('aces'):
        oficial = lambda x: x['t'] + ' (' + ' ou '.join(dict.fromkeys(x['de'].values())) + ')' if 'de' in x else x['d']
        blocos += ['<h2>Acessórios</h2>', lista(f'<b>{e(g["g"])}</b>:\n' + lista(item(x, oficial(x)) for x in g['i']) for g in d['aces'])]
    return blocos


# ---------- texto de cada tipo de página ----------
def texto_modelo(p, l, c):
    fotos = ''.join(f'<figure><img src="{e(f["src"])}" alt="{e(p["name"])}" loading="lazy"><figcaption>{e(f["legenda"])}</figcaption></figure>\n' for f in p['fotos'])
    confs = [e(v['descricao']) + (f' (código Cavaletti {e(v["codigo"])})' if v['codigo'] else '')
             + (f'; estrutura: {e(", ".join(v["estruturas"]))}' if v['estruturas'] else '') for v in p['variacoes']]
    texto = ' '.join(v['descricao'] for v in p['variacoes'])
    abrev = [f'{a} = {b}' for a, b in ABREVIACOES if re.search(r'(?<![\wÀ-ú])' + re.escape(a), texto)]
    blocos = [migalha(('Início', 'index.html'), ('Coleções', 'catalogo.html'), (p['line'], url_linha(l)), ('Modelo ' + p['code'], '')),
              f'<h1 class="display">{e(titulo(p))}</h1>',
              f'<p>Modelo {e(p["code"])} da linha {e(p["line"])}, da Cavaletti. Categoria: {e(c["cat"](p))}. {plural(len(confs), "configuração", "configurações")}.</p>',
              quem_vende(c), fotos.strip(),
              '<h2>Configurações e códigos Cavaletti</h2>', lista(confs)]
    if abrev:
        blocos.append(f'<p>Abreviações da tabela: {e("; ".join(abrev))}.</p>')
    if p['revestimentos']:
        blocos += ['<h2>Revestimentos e cores</h2>', lista(cores(r, c) for r in p['revestimentos'])]
    if p['telas']:
        blocos += ['<h2>Encosto e cores</h2>', lista(cores(r, c) for r in p['telas'])]
    blocos += pecas_e_acessorios(p)
    blocos += ['<h2>Como pedir</h2>',
               '<p>No navegador, esta página mostra a foto da cadeira para montar: escolha a cor de cada parte, as peças e os acessórios, adicione ao pedido e envie pelo WhatsApp. '
               'O pedido de orçamento pede só nome e telefone. As cores na tela são ilustrativas: confirme na amostra antes de fechar.</p>']
    outros = [x for x in l['itens'] if x['id'] != p['id']]
    if outros:
        blocos += [f'<h2>Mais da linha {e(p["line"])}</h2>', lista(item_modelo(x, c) for x in outros)]
    return '\n'.join(b for b in blocos if b)


def texto_linha(l, c):
    usados = list(dict.fromkeys(re.sub(r'^Lâmina do encosto .*', 'Lâmina', r) for p in l['itens'] for r in p['revestimentos'] + p['telas']))
    blocos = [migalha(('Início', 'index.html'), ('Coleções', 'catalogo.html'), (l['nome'], '')),
              f'<h1 class="display">Linha {e(l["nome"])}, da Cavaletti</h1>',
              f'<p>{plural(len(l["itens"]), "modelo", "modelos")}: {e(", ".join(l["cats"]).lower())}.</p>', quem_vende(c),
              '<h2>Modelos</h2>', lista(item_modelo(p, c) for p in l['itens'])]
    if usados:
        blocos += ['<h2>Revestimentos usados na linha</h2>', f'<p>{e(", ".join(usados))}. As cores de cada um estão na página do modelo.</p>']
    return '\n'.join(blocos + ['<p><a href="catalogo.html">Ver todas as linhas Cavaletti</a></p>'])


def texto_ambiente(a, c):
    return '\n'.join([migalha(('Início', 'index.html'), ('Ambientes', 'catalogo.html?ver=ambientes'), (a['nome'], '')),
                      f'<h1 class="display">{e(a["nome"])}</h1>', f'<p>{e(a["desc"])} {plural(len(a["itens"]), "modelo", "modelos")} Cavaletti.</p>', quem_vende(c),
                      '<h2>Modelos</h2>', lista(item_modelo(p, c, True) for p in a['itens'])])


def lista_ambientes(c):
    return lista(f'<a href="{url_ambiente(a)}">{e(a["nome"])}</a>: {e(a["desc"])} {plural(len(a["itens"]), "modelo", "modelos")}.' for a in c['ambientes'])


def texto_inicio(c):
    loja = c['loja']
    return '\n'.join([
        '<h2>Contato e horário</h2>',
        lista([f'Loja: {e(c["rua"])}, {e(c["cidade"])}, CEP {e(loja["address"]["postalCode"])}',
               f'WhatsApp e telefone: <a href="{c["whats"]}">{e(c["fone"])}</a>',
               f'E-mail: <a href="mailto:{e(loja["email"])}">{e(loja["email"])}</a>',
               f'Horário: {e(horario(loja))}']),
        '<h2>Cadeiras Cavaletti</h2>',
        f'<p>São {plural(len(c["produtos"]), "modelo", "modelos")} em {plural(len(c["linhas"]), "linha", "linhas")} no site, com configurações, códigos, revestimentos e cores. '
        f'Produto original Cavaletti, com garantia de fábrica. {SEM_PRECO} A loja trabalha com a linha Cavaletti completa: o que não estiver no site, pergunte pelo WhatsApp.</p>',
        '<h3>Por ambiente</h3>', lista_ambientes(c),
        '<h3>Por linha</h3>', lista(f'<a href="{url_linha(l)}">Linha {e(l["nome"])}</a>: {plural(len(l["itens"]), "modelo", "modelos")} ({e(", ".join(l["cats"]).lower())})' for l in c['linhas'])])


def texto_catalogo(c):
    blocos = ['<article class="wrap ficha">', migalha(('Início', 'index.html'), ('Coleções', '')),
              f'<h1 class="display">Coleções Cavaletti</h1>',
              f'<p>{plural(len(c["linhas"]), "linha", "linhas")} e {plural(len(c["produtos"]), "modelo", "modelos")}.</p>', quem_vende(c),
              '<p>Procura sofá, mesa ou outro modelo Cavaletti que não está aqui? Trabalhamos com a linha completa: pergunte pelo WhatsApp.</p>',
              '<h2 id="ambientes">Por ambiente</h2>', lista_ambientes(c)]
    for l in c['linhas']:
        blocos += [f'<h2><a href="{url_linha(l)}">Linha {e(l["nome"])}</a></h2>', lista(item_modelo(p, c) for p in l['itens'])]
    return '\n'.join(blocos + ['</article>'])


# ---------- dados estruturados (schema.org): os mesmos fatos, em formato de ficha ----------
def ld(*blocos):
    return '<script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@graph': list(blocos)}, ensure_ascii=False).replace('<', '\\u003c') + '</script>'


def ld_migalha(*partes):
    return {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': t, 'item': URL + u} for i, (t, u) in enumerate(partes, 1)]}


def ld_loja(c):
    return {k: c['loja'][k] for k in ('@type', '@id', 'name', 'url', 'image', 'telephone', 'address', 'openingHoursSpecification')}


def ld_modelo(p, c):
    # ProductModel (ficha do modelo), e não Product: a ficha de produto do Google exige preço, que o site não pode mostrar
    d = {'@type': 'ProductModel', '@id': URL + url_modelo(p) + '#modelo', 'name': titulo(p), 'model': p['code'], 'mpn': p['code'],
         'brand': {'@type': 'Brand', 'name': 'Cavaletti'}, 'category': c['cat'](p), 'url': URL + url_modelo(p),
         'description': f"{titulo(p)}, modelo {p['code']} da linha {p['line']} da Cavaletti, em {plural(len(p['variacoes']), 'configuração', 'configurações')}. "
                        f"Vendido pela Assistec Informática, revenda autorizada em {c['cidade']}."}
    if p['fotos']:
        d['image'] = [URL + f['src'] for f in p['fotos']]
    props = [('Linha', [p['line']]), ('Estrutura', p['estruturas']), ('Revestimento', p['revestimentos']), ('Encosto', p['telas'])]
    d['additionalProperty'] = [{'@type': 'PropertyValue', 'name': n, 'value': ', '.join(re.sub(r'^Lâmina do encosto .*', 'Lâmina', x) for x in v)} for n, v in props if v]
    return d


def ld_lista(nome, endereco, itens):
    return {'@type': 'CollectionPage', '@id': URL + endereco, 'url': URL + endereco, 'name': nome, 'mainEntity': {
        '@type': 'ItemList', 'numberOfItems': len(itens),
        'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': titulo(p), 'url': URL + url_modelo(p)} for i, p in enumerate(itens, 1)]}}


# ---------- montagem ----------
def pagina(base, arq_base, endereco, nome, resumo, imagem, atributos, texto, estruturados):
    """Uma página pronta: o topo e o rodapé do arquivo-base, com o endereço, o título e o texto desta página.
    O <base href="/"> faz os endereços relativos do topo, do rodapé e do showroom.js valerem também dentro das pastas."""
    t = troca(base, r'<!DOCTYPE html>', '<!DOCTYPE html>\n' + AVISO, arq_base)
    t = troca(t, r'<meta charset="UTF-8">', '<meta charset="UTF-8">\n    <base href="/">', arq_base)
    t = troca(t, r'<title>.*?</title>', f'<title>{e(nome)}</title>', arq_base)
    t = troca(t, r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(resumo)}">\n    <link rel="canonical" href="{URL}{endereco}">', arq_base)
    t = troca(t, r'<meta property="og:title" content="[^"]*">', f'<meta property="og:title" content="{e(nome)}">\n    <meta property="og:url" content="{URL}{endereco}">', arq_base)
    t = troca(t, r'<meta property="og:description" content="[^"]*">', f'<meta property="og:description" content="{e(resumo)}">', arq_base)
    if imagem:
        t = troca(t, r'<meta property="og:image" content="[^"]*">', f'<meta property="og:image" content="{URL}{e(imagem)}">', arq_base)
    t = troca(t, r'</head>', f'    {estruturados}\n</head>', arq_base)
    t = troca(t, r'<body data-pagina="(\w+)">', f'<body {atributos}>', arq_base)
    t = troca(t, r'href="#contato"', f'href="{endereco}#contato"', arq_base)
    return troca(t, r'(?<=<main id="app" aria-live="polite">).*?(?=</main>)', f'\n<article class="wrap ficha">\n{texto}\n</article>\n    ', arq_base)


def resumo_txt(c):
    """llms.txt: o site inteiro em um texto só, para agentes de IA que procuram esse arquivo."""
    loja = c['loja']
    l = [f"# {loja['name']}", '', f"> {loja['description']}", '',
         f"- Loja: {c['rua']}, {c['cidade']}, CEP {loja['address']['postalCode']}", f"- WhatsApp e telefone: {c['fone']} ({c['whats']})",
         f"- E-mail: {loja['email']}", f'- Horário: {horario(loja)}', f'- {SEM_PRECO}',
         f"- O site mostra {len(c['produtos'])} modelos em {len(c['linhas'])} linhas. A loja trabalha com a linha Cavaletti completa: o que não estiver aqui, pergunte pelo WhatsApp.",
         '', '## Páginas', '', f'- [Início]({URL}): a loja, os serviços de informática e como pedir orçamento',
         f'- [Coleções]({URL}catalogo.html): todas as linhas e modelos. A busca aceita modelo, código Cavaletti, cor ou uso: {URL}catalogo.html?q=47301',
         f'- [Monte seu pedido]({URL}projeto.html): junta os modelos escolhidos por ambiente e envia o pedido de orçamento pelo WhatsApp', '', '## Ambientes', '']
    l += [f"- [{a['nome']}]({URL}{url_ambiente(a)}): {a['desc']} {plural(len(a['itens']), 'modelo', 'modelos')}." for a in c['ambientes']]
    l += ['', '## Linhas e modelos', '',
          'A página de cada modelo traz as configurações com o código Cavaletti, os revestimentos e as cores, as peças (braço, base, mecanismo, rodízio) e os acessórios. '
          'No navegador, a foto da cadeira muda conforme a escolha do cliente; as cores na tela são ilustrativas.']
    for x in c['linhas']:
        l += ['', f"### [Linha {x['nome']}]({URL}{url_linha(x)})", '']
        l += [f"- [{titulo(p)}]({URL}{url_modelo(p)}): modelo {p['code']}, {c['cat'](p).lower()}, {plural(len(p['variacoes']), 'configuração', 'configurações')}" for p in x['itens']]
    return '\n'.join(l) + '\n'


def mapa_do_site(c):
    """Os endereços que os buscadores devem conhecer: os mesmos que cada página informa como o seu (paraOGoogle, no showroom.js)."""
    ends = ['', 'catalogo.html', 'catalogo.html?ver=ambientes'] + [url_ambiente(a) for a in c['ambientes']] \
        + [url_linha(l) for l in c['linhas']] + sorted(url_modelo(p) for p in c['produtos'])
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' \
        + ''.join(f'<url><loc>{URL}{x}</loc></url>\n' for x in ends) + '</urlset>\n'


def paginas(dados):
    """Tudo o que esta ferramenta gera: {arquivo: conteúdo}. Não grava nada (o conferir_site.py usa para comparar)."""
    c, prod, cat, saida = prepara(dados), le('produto.html'), le('catalogo.html'), {}
    inicio, colecoes = ('Início', ''), ('Coleções', 'catalogo.html')
    for l in c['linhas']:
        nome = f"Linha {l['nome']} · Cavaletti · Assistec"
        resumo = (f"Linha {l['nome']} da Cavaletti: {plural(len(l['itens']), 'modelo', 'modelos')} ({', '.join(l['cats']).lower()}). "
                  'Monte o pedido de orçamento na Assistec, revenda autorizada em Rodeio Bonito/RS.')
        saida[url_linha(l)] = pagina(cat, 'catalogo.html', url_linha(l), nome, resumo, l['itens'][0]['image'], f'data-pagina="catalogo" data-linha="{l["slug"]}"', texto_linha(l, c),
                                     ld(ld_migalha(inicio, colecoes, ('Linha ' + l['nome'], url_linha(l))), ld_lista(nome, url_linha(l), l['itens']), ld_loja(c)))
        for p in l['itens']:
            nome = f"{titulo(p)} · Linha {p['line']} · Cavaletti · Assistec"
            resumo = (f"{titulo(p)} da linha {p['line']} (modelo {p['code']}) Cavaletti: configure estrutura, revestimento e cor e peça o orçamento à Assistec, "
                      'revenda autorizada em Rodeio Bonito/RS.')
            saida[url_modelo(p)] = pagina(prod, 'produto.html', url_modelo(p), nome, resumo, p['image'], f'data-pagina="produto" data-id="{p["id"]}"', texto_modelo(p, l, c),
                                          ld(ld_migalha(inicio, colecoes, ('Linha ' + l['nome'], url_linha(l)), (titulo(p), url_modelo(p))), ld_modelo(p, c), ld_loja(c)))
    for a in c['ambientes']:
        nome = f"{a['nome']} · Cavaletti · Assistec"
        resumo = f"{a['nome']}: {plural(len(a['itens']), 'modelo', 'modelos')} Cavaletti. {a['desc']} Peça o orçamento à Assistec, revenda autorizada em Rodeio Bonito/RS."
        saida[url_ambiente(a)] = pagina(cat, 'catalogo.html', url_ambiente(a), nome, resumo, a['itens'][0]['image'], f'data-pagina="catalogo" data-ambiente="{a["id"]}"', texto_ambiente(a, c),
                                        ld(ld_migalha(inicio, ('Ambientes', 'catalogo.html?ver=ambientes'), (a['nome'], url_ambiente(a))), ld_lista(nome, url_ambiente(a), a['itens']), ld_loja(c)))
    for arq, texto in (('index.html', texto_inicio(c)), ('catalogo.html', texto_catalogo(c))):
        saida[arq] = troca(le(arq), r'(?<=<!-- pronto -->).*?(?=<!-- /pronto -->)', '\n' + texto + '\n', arq)
    saida['llms.txt'] = resumo_txt(c)
    saida['sitemap.xml'] = mapa_do_site(c)
    return saida


def sobras(esperadas):
    """Páginas geradas antes para modelos, linhas ou ambientes que saíram do site."""
    achadas = [f'{pasta}/{a}' for pasta in PASTAS if os.path.isdir(os.path.join(SITE, pasta)) for a in sorted(os.listdir(os.path.join(SITE, pasta))) if a.endswith('.html')]
    return [a for a in achadas if a not in esperadas and AVISO in le(a)]


def confere(dados):
    """O que está diferente do que esta ferramenta geraria hoje (lista vazia = tudo certo)."""
    novas = paginas(dados)
    dif = [a for a, t in novas.items() if not os.path.exists(os.path.join(SITE, a)) or le(a) != t]
    return dif + sobras(novas)


def grava(dados):
    novas, mudou = paginas(dados), 0
    for arq, texto in novas.items():
        caminho = os.path.join(SITE, arq)
        if os.path.exists(caminho) and le(arq) == texto:
            continue
        os.makedirs(os.path.dirname(caminho), exist_ok=True)
        with open(caminho, 'w', encoding='utf-8', newline='\n') as o:
            o.write(texto)
        mudou += 1
    velhas = sobras(novas)
    for arq in velhas:
        os.remove(os.path.join(SITE, arq))
    print(f'Páginas prontas: {len(novas)} arquivos ({mudou} gravados agora, {len(velhas)} retirados).')


if __name__ == '__main__':
    grava(json.loads(le('catalog-data.json')))
