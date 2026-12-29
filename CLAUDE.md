# Site Assistec Informatica - Guia do Projeto

Site da empresa **Assistec Informatica** de Rodeio Bonito/RS.
Revenda autorizada Cavaletti + assistencia tecnica e venda de informatica.
URL: www.assistecrb.net

## Mapa dos Arquivos

### Paginas HTML
| Arquivo | O que e |
|---------|---------|
| `index.html` | Pagina inicial (showroom): destaques, ambientes, colecoes, orcamento como projeto, informatica |
| `catalogo.html` | Colecoes e busca. `?linha=yon`, `?ambiente=trabalho`, `?ver=ambientes`, `?q=47301`, `&cat=` filtra categoria |
| `produto.html` | Modelo Cavaletti (`?id=`): fotos, configurador (configuracao, estrutura, revestimento, cor, encosto) e "Adicionar ao projeto" |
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
| `styles.css` | Aparencia antiga, so para login.html, tecnico.html e admin.html (internas) |

Ao mudar `showroom.css` ou `showroom.js`, aumentar o numero `?v=` nas 7 paginas publicas (index, catalogo, produto, projeto, privacidade, termos, 404); sem isso o cliente continua vendo a versao antiga.

### JavaScript
| Arquivo | O que e |
|---------|---------|
| `auth.js` | Sistema de autenticacao (login e sessao da equipe) |
| `showroom.js` | Todas as telas publicas: le catalog-data.json, busca, configurador, projeto, mensagem do WhatsApp. Fotos de clientes: lista FOTOS_CLIENTES no topo |

### Dados
| Arquivo | O que e |
|---------|---------|
| `catalog-data.json` | Produtos por modelo, revestimentos e cores. GERADO do catalogo oficial (Montador de Pedidos): nao editar a mao |
| `product-images.json` | Galeria de fotos de cada produto. GERADO junto |
| `sitemap.xml` | Lista de paginas para o Google. GERADO junto (o `robots.txt` aponta para ele) |
| `_config.yml` | Impede o GitHub Pages de publicar este guia como pagina do site |
| `ferramentas/gerar_catalogo.py` | Gera os dois arquivos acima a partir do Montador (so le o montador; nunca leva precos) |
| `ferramentas/conferir_site.py` | Confere se o site esta coerente com o catalogo e sem precos |
| `ferramentas/pedidos_site.sql` | Tabela `pedidos_site` no Supabase (rodar uma vez no SQL Editor): o site so envia; so conta admin le, no Montador (aba "Pedidos") |

### Busca do site e Google (dez/2026)
- A busca (`buscar`, em `showroom.js`) aceita as palavras do cliente. `POR_EXTENSO` desfaz as abreviacoes da tabela da Cavaletti (Girat. = giratoria, s/ Braco = sem braco);
  `CLIENTE_DIZ` liga palavras que o catalogo nao usa (escritorio, recepcao, balcao, rodinha) ao ambiente ou a categoria certa. Palavra nova entra ali.
- O nome das categorias nos dados nao muda (links `&cat=`, admin e postagens dependem dele); o plural certo aparece so na tela (`NOME_CAT`).
- Cada pagina informa ao Google o proprio endereco (`paraOGoogle`): nunca por um `canonical` fixo em `produto.html` ou `catalogo.html`, que servem centenas de paginas.

### Pedidos do site -> Montador
Ao tocar em "Enviar pelo WhatsApp", o site grava nome, telefone e itens (com `codigo`, `descricao`, `revK`/`corC`, `encK`/`encCorC`) em `pedidos_site`.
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
