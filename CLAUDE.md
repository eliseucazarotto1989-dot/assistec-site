# Site Assistec Informatica - Guia do Projeto

Site da empresa **Assistec Informatica** de Rodeio Bonito/RS.
Revenda autorizada Cavaletti + assistencia tecnica e venda de informatica.
URL: www.assistecrb.net

## Mapa dos Arquivos

### Paginas HTML
| Arquivo | O que e |
|---------|---------|
| `index.html` | Pagina inicial (showroom): destaques, ambientes, colecoes, orcamento como projeto, informatica |
| `catalogo.html` | Colecoes e busca. `?ver=ambientes`, `?q=47301`. Os enderecos antigos (`?linha=yon`, `?ambiente=trabalho`, com `&cat=` para filtrar categoria) continuam abrindo |
| `produto.html` | Base das paginas de modelo: a foto da cadeira para montar (cores, pecas e acessorios, feita pelo `monte.js`) e "Adicionar ao projeto". O endereco antigo (`?id=`) continua abrindo |
| `modelo/`, `linha/`, `ambiente/` | Uma pagina pronta por modelo (`modelo/yon-47301.html`), linha (`linha/yon.html`, com `?cat=` para filtrar categoria) e ambiente (`ambiente/trabalho.html`). GERADAS: nao editar a mao (ver "IAs e buscadores") |
| `projeto.html` | Projeto de orcamento por ambiente (guardado no navegador): pede so nome e telefone, envia pelo WhatsApp (e grava em `pedidos_site` para o Montador) ou gera PDF |
| `login.html` | Entrada com senha, so da equipe (o cadastro de clientes foi encerrado em dez/2026: o site nao pede CPF, CNPJ nem e-mail) |
| `admin.html` | Painel administrativo (gerenciamento de produtos) |
| `tecnico.html` | Painel tecnico interno (base de conhecimento para tecnicos) |
| `privacidade.html` | Politica de Privacidade (LGPD) |
| `termos.html` | Termos de Uso |
| `404.html` | Aviso de pagina que nao existe. Topo e rodape iguais aos das outras paginas, com "/" na frente dos enderecos |

### Estilos
| Arquivo | O que e |
|---------|---------|
| `showroom.css` | Aparencia das paginas publicas (Identidade 2026: marinho #0A1F44, azul #0057D9, ciano #00B4F0, fonte Saira) |
| `monte.css` | Aparencia da pagina da cadeira (`monte.js`). Todas as classes comecam com `mt-` |
| `styles.css` | Aparencia antiga, so para login.html, tecnico.html e admin.html (internas) |

Ao mudar `showroom.css` ou `showroom.js`, aumentar o numero `?v=` nas 7 paginas publicas (index, catalogo, produto, projeto, privacidade, termos, 404); sem isso o cliente continua vendo a versao antiga.
Ao mudar `monte.css` ou `monte.js`, aumentar o `?v=` deles em `produto.html` e `projeto.html`.
Depois rodar `python ferramentas/paginas_prontas.py`: as paginas prontas copiam esse numero, o topo e o rodape.

### JavaScript
| Arquivo | O que e |
|---------|---------|
| `auth.js` | Sistema de autenticacao (login e sessao da equipe) |
| `showroom.js` | Todas as telas publicas: le catalog-data.json, busca, projeto, mensagem do WhatsApp e o configurador antigo (reserva). Fotos de clientes: lista FOTOS_CLIENTES no topo |
| `monte.js` | Pagina da cadeira: cores por parte, pecas, acessorios, baloes, troca do braco, da base, do apoio de cabeca e da prancheta na foto (ver "Pagina da cadeira") |

### Dados
| Arquivo | O que e |
|---------|---------|
| `catalog-data.json` | Produtos por modelo, revestimentos e cores. GERADO do catalogo oficial (Montador de Pedidos): nao editar a mao |
| `product-images.json` | Galeria de fotos de cada produto. GERADO junto |
| `monte/` | Dados e imagens da pagina da cadeira. GERADO junto (os dados); as imagens, ver "Pagina da cadeira" |
| `sitemap.xml` | Lista de paginas para o Google. GERADO junto (o `robots.txt` aponta para ele) |
| `llms.txt` | Resumo do site para as IAs. GERADO junto |
| `d7f6bd9ece4c2adcc2a6c82993351963.txt` | Chave publica que prova aos buscadores que o aviso vem do dono do site. Nao apagar nem renomear |
| `_config.yml` | Impede o GitHub Pages de publicar este guia como pagina do site |
| `ferramentas/gerar_catalogo.py` | Gera `catalog-data.json` e `product-images.json` a partir do Montador (so le o montador; nunca leva precos) e, no fim, os dados de `monte/` e as paginas prontas |
| `ferramentas/paginas_prontas.py` | Gera as paginas prontas, o `sitemap.xml` e o `llms.txt` a partir do `catalog-data.json` e, para pecas e acessorios, de `monte/m/` |
| `ferramentas/conferir_site.py` | Confere se o site esta coerente com o catalogo, sem precos, com as paginas prontas em dia e com a pasta `monte/` completa e deste catalogo |
| `ferramentas/avisar_buscadores.py` | Avisa o Bing e outros buscadores das paginas novas ou mudadas. Rodar depois de publicar, com o site no ar; se responder 403, esperar uns 2 minutos e repetir |
| `ferramentas/pedidos_site.sql` | Tabela `pedidos_site` no Supabase (rodar uma vez no SQL Editor): o site so envia; so conta admin le, no Montador (aba "Pedidos") |

### Pagina da cadeira (dez/2026)
Na pagina de cada modelo o cliente monta a cadeira na foto: a cor de cada parte, o braco, a base, o apoio de cabeca, a prancheta, as outras pecas e os acessorios. O que esta na tela e o que vai no pedido.
- `showroom.js` (`telaProduto`) chama o `monte.js`, que le `monte/m/<id>.json`, `monte/cores.json` e as imagens. Se algum deles nao abrir, aparece o configurador antigo.
  Para desligar tudo de uma vez: tirar as chamadas do `monte.js` de `produto.html` e `projeto.html`, rodar `paginas_prontas.py` e publicar.
- So aparece o que a tabela aceita para aquele modelo. Quando uma escolha obriga outra a mudar, a pagina muda e diz qual e por que.
- Nome e codigo da Cavaletti nunca mudam; a explicacao simples vai ao lado (textos em `textos.py`, so com o que esta em material da Cavaletti).
- As cores saem da propria foto oficial, e as trocas de braco (da tabela e acessorio), de base e de apoio de cabeca sao montagens de fotos oficiais, nada gerado por IA. Os avisos "cor ilustrativa" e "Montagem com fotos oficiais da Cavaletti" ficam sempre.
- Capa estofada (acessorio) no Velo 42.101 e nas Go 34.003, 34.006 e 34.020: a Cavaletti fotografou com e sem, e a escolha troca a foto oficial. Foto que mostra a capa sem ela ter sido escolhida avisa que e acessorio.
- Outros bracos (acessorio): em 55 das 71 cadeiras que aceitam, a foto mostra o braco escolhido. Ele entra no lugar do braco da cadeira, que continua marcado nas pecas, porque e assim que a tabela cobra a troca.
  Os pedacos ficam em `monte/outro/`, e o campo `ot` em `monte/m/` liga. Sem foto oficial: Style, Z e ID em couro (a pagina avisa) e as 14 cadeiras sem foto nenhuma.
  No computador, as opcoes de braco dessas cadeiras ficam numa faixa embaixo da foto (`mt-faixa`); o balao so explica.
  Acessorio que so serve com a estrutura preta ou cinza: a pagina troca a cor, avisa, e devolve a de antes quando ele sai.
- Prancheta na Duo 36.074 e 36.174 e na Start 4.005 e 4.110: a Cavaletti fotografou com e sem, e a escolha troca a foto oficial.
  Na Duo ela faz o papel do braco na pagina (campo `pb` em `monte/m/`): por isso nenhum texto ali fala em braco.
- As ferramentas, os recortes das fotos e os testes ficam so no computador da loja, em `prototipo/` (nao vai para o GitHub): ler o `prototipo/site-novo/LEIA-ME.txt` antes de mexer.
  `gerar_catalogo.py` refaz os dados sozinho. Modelo ou foto nova ainda sem recorte: ele avisa e nao refaz; ate la, o que ja estava no ar continua.
- Testes: `prototipo/site-novo/testes/bateria.sh` (servidor "site-novo", http://localhost:8092, mostra o site da pasta; pedido de teste nao sai dali).

### Busca do site e Google (dez/2026)
- A busca (`buscar`, em `showroom.js`) aceita as palavras do cliente. `POR_EXTENSO` desfaz as abreviacoes da tabela da Cavaletti (Girat. = giratoria, s/ Braco = sem braco);
  `CLIENTE_DIZ` liga palavras que o catalogo nao usa (escritorio, recepcao, balcao, rodinha, cabeceira) ao ambiente, a categoria ou a peca certa. Palavra nova entra ali.
- O nome das categorias nos dados nao muda (links `&cat=`, admin e postagens dependem dele); o plural certo aparece so na tela (`NOME_CAT`).
- Cada pagina informa ao Google o proprio endereco (`paraOGoogle`): nunca por um `canonical` fixo em `produto.html` ou `catalogo.html`, que servem centenas de paginas.

### IAs e buscadores: paginas prontas (dez/2026)
No navegador, as telas sao montadas pelo `showroom.js`. Os robos das IAs (ChatGPT, Claude, Perplexity) nao rodam esse programa e so viam o menu e o rodape.
Por isso cada modelo, linha e ambiente tem uma pagina pronta, com o texto no bloco `.ficha`. O cliente nao ve esse texto: o `showroom.js` poe a tela de sempre no lugar dele.
- Rodar `python ferramentas/paginas_prontas.py` sempre que mudar o topo, o rodape, o `?v=`, a ficha da loja, `AMBIENTES`, `NOME_CAT` ou os dados de `monte/`. O `conferir_site.py` reclama de pagina desatualizada.
- Topo e rodape vem do `produto.html` e do `catalogo.html`. Cada pagina ja traz titulo, resumo, foto da previa do link e `canonical`; o `paraOGoogle` reaproveita.
- Telefone, endereco e horario vem da ficha da loja no `index.html` (`application/ld+json`); o WhatsApp vem de `WHATS` (`showroom.js`).
  Ao mudar um deles, trocar ali e em todas as 7 paginas publicas (textos, rodape e links `wa.me`).
- No `index.html` e no `catalogo.html`, o trecho entre `<!-- pronto -->` e `<!-- /pronto -->` e gerado.
- O texto da pagina inicial esta em dois lugares: `telaInicio`/`placar` (`showroom.js`) e o bloco `.ficha` do `index.html`. Mudou um, mude o outro.
- A ficha do modelo usa `ProductModel`, e nao `Product`, porque a de produto do Google exige preco.

### Pedidos do site -> Montador
Ao tocar em "Enviar pelo WhatsApp", o site grava nome, telefone e itens (com `codigo`, `descricao`, `revK`/`corC`, `encK`/`encCorC` e, da pagina da cadeira, `pecas`, `extras` (acessorios), segunda cor, concha e pintura) em `pedidos_site`.
No Montador, aba "Pedidos Site": a equipe entra com a conta admin do site, clica em "Montar pedido" e o pedido abre com o nome do cliente (`linhaDoSite`).
O Montador guarda varios pedidos (um por cliente) no navegador (`pcPedidos`). Nunca pedir mais dados pessoais no site alem de nome e telefone.

A mensagem do WhatsApp leva tambem um link interno (`assistecrb.net/pedidos/#p=...`, feito por `linkMontador` em `showroom.js`):
so o numero do pedido e os itens, sem nome nem telefone. Abrir o link monta o pedido no Montador (`abrirLinkPedido`) mesmo com o banco fora do ar.
O banco e o Supabase gratuito, que pausa com pouco uso (aconteceu em novembro/2026). O despertador `.github/workflows/manter-supabase-ativo.yml`
chama `ping()` a cada 4 horas, e cada chamada grava a hora na tabela `despertador`. Se pausar, so o dono da conta religa no painel ("Resume project").

### Catalogo fiel (regra)
O catalogo oficial e o Montador de Pedidos (pasta `CAVALETTI CATALOGO NOVO`). O site nunca e editado produto a produto:
quando o catalogo mudar, rode `python ferramentas/gerar_catalogo.py` e depois `python ferramentas/conferir_site.py`.
A Cavaletti nao permite precos no site: nenhum valor e publicado.

### O que vai para o site (regra de publicacao, dez/2026)
O site mostra so parte do catalogo; o Montador continua com tudo. A lista foi aprovada pelo dono modelo a modelo, com foto, em 24/12/2026:
ficam as cadeiras e poltronas giratorias (inclusive as altas, "stool"), as longarinas, as cadeiras e poltronas fixas (inclusive de aproximacao),
as banquetas e bancos, as poltronas de espera com versao giratoria e alguns sofas e poltronas escolhidos um a um.
Ficam so no Montador: os outros sofas, lounges, puffs e poltronas de espera, as mesas, os complementos e as poltronas de auditorio.
- A regra esta em `ferramentas/gerar_catalogo.py`: `grupo_do_modelo` (tipo pela descricao oficial, nunca pela categoria), `GRUPOS_NO_SITE` (tipos publicados) e `ESCOLHIDOS` (modelos avulsos).
  Para por ou tirar um tipo ou um modelo, mude ali e rode gerar + conferir. O `conferir_site.py` reclama se o site tiver modelo a mais ou a menos.
- Antes de mudar o que aparece no site, mostrar ao dono a lista com foto (o que fica e o que sai) e esperar ele dizer que conferiu.
- No `showroom.js`, ambiente sem modelo some sozinho (`ambientesDoSite`), e quem abre um modelo ou linha que saiu ve o aviso com botao do WhatsApp (`naoAchou`).

### Area restrita da equipe (assistecrb.net/pedidos; o antigo /equipe so redireciona)
O Montador de Pedidos (tem a tabela de custo) fica em `pedidos/index.html` **criptografado** com a senha da equipe
(PBKDF2-SHA256 1 milhao de iteracoes; senha minima 8 caracteres com letras e numeros + AES-256-GCM; abre no navegador com WebCrypto). Nunca commitar o montador aberto.
Para publicar/atualizar: dois cliques em `CAVALETTI CATALOGO NOVO/PUBLICAR MONTADOR NA AREA RESTRITA.bat`
(roda `ferramentas/area_restrita.mjs`, pede a senha, gera o arquivo e publica so ele; recusa se o site local estiver diferente do que esta no ar).
Se a internet falhar, ele tenta buscar/enviar ate 5 vezes; se o envio falhar depois de gravar, rodar de novo termina o envio (`gitRede`).
Trocar a senha = rodar de novo com a senha nova. Sem link no menu do site.

### Montador: achar a cadeira do cliente e Dicionario (dez/2026)
As siglas da Cavaletti sao dificeis e a tabela nao traz legenda. Regra: o nome oficial nunca e trocado (e ele que vai no pedido para a Cavaletti);
a explicacao em portugues simples so aparece ao lado. No Montador:
- caixa "Achar a cadeira do cliente" no alto da aba "Montar": cola-se o texto do cliente (etiqueta, nota, mensagem) e ele acha
  modelo e versao (`acharLinha`), aceitando abreviacoes (POLAI = Polaina, 50NY = Rod. 50 Nylon); o que vem depois de " - " e o revestimento;
- explicacao embaixo de cada opcao e aba "Dicionario": vem da lista `DIC` (funcao `explica`). Cada entrada diz a origem:
  'o' = confirmado em material da Cavaletti, 'n' = leitura do proprio nome, 'c' = falta confirmar (aparece com "(?)").
  Nunca marcar como 'o' o que nao foi conferido em material oficial;
- explicacoes escritas pela equipe ficam so no navegador (`pcDic`); siglas sem explicacao aparecem listadas no Dicionario.

### Montador: trava do orcamento, acessorios e segunda cor (dez/2026)
- Nada vai para o cliente pelo preco de custo: `antesDeMandar` (copiar, WhatsApp, e-mail e PDF) abre uma janela enquanto faltar a margem
  ou o desconto a vista comer o lucro, e lista os itens em amarelo. "Copiar pedido" e para a Cavaletti e nao passa pela trava.
- Item do site vira a linha da cadeira (`cadeiraDoSite`) e uma linha para cada acessorio (`acessorios`), ligada a ela por `ac.de`.
  O valor segue a conta da propria tabela (comentario no alto de "ACESSORIOS ESCOLHIDOS NO SITE"): troca = peca nova menos a que vem na cadeira; rodizio conta 5.
- Segunda cor, concha e pintura: `duasFor`, `conchaFor`, `pedeTinta`. O acrescimo sai do aviso da pagina da tabela (`valorDoAviso`), nunca escrito a mao.
- O que a tabela nao deixa certo vai em `aviso` (amarelo, para confirmar). Nunca adivinhar valor.
- Mudar sempre numa copia, com a versao de antes guardada em `backup/` (pasta do Montador). Testes: `backup/ajuste do valor 31-12-2026/testes/`.
  Depois da troca: `gerar_catalogo.py`, `conferir_site.py` e publicar com a senha.

### Imagens
| Arquivo | O que e |
|---------|---------|
| `img/marca/` | Logos da Identidade 2026 (horizontal, vertical, simbolo; cor, azul, branco, preto) |
| `fonts/Saira-VF.ttf` | Fonte da marca (licenca OFL em fonts/OFL.txt) |

## Como Pedir Mudancas (exemplos)

Voce pode pedir alteracoes assim:

### Textos e conteudo
- "Muda o telefone do site para (55) 9999-9999"
- "Troca o texto do banner da pagina inicial para 'Bem-vindo a Assistec'"
- "Adiciona o endereco da loja no rodape"
- "Remove o aviso de site em construcao"

### Visual e cores
- "Muda a cor principal do site para azul"
- "Aumenta o tamanho do logo"
- "Muda a fonte do site"
- "Deixa o botao do WhatsApp maior"

### Produtos
- "Adiciona um novo produto no catalogo"
- "Remove um produto do catalogo"

### Estrutura
- "Adiciona uma nova pagina de servicos"
- "Coloca um mapa do Google na pagina de contato"
- "Adiciona depoimentos de clientes na pagina inicial"

## Informacoes da Empresa

- **Nome:** Assistec Informatica
- **Local:** Rodeio Bonito/RS
- **Telefone:** (55) 3798-1003
- **WhatsApp:** (55) 3798-1003
- **Instagram:** @assistecrb
- **Facebook:** /assistecinf
- **Especialidade:** Revenda Cavaletti + Assistencia tecnica em informatica
