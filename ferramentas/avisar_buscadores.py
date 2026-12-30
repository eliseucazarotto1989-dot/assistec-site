"""
Avisa os buscadores de que o site tem páginas novas ou mudadas (IndexNow: Bing, Amazon, Yandex e outros; é gratuito e sem cadastro).
Rode DEPOIS de publicar, com o site já no ar:
    python ferramentas/avisar_buscadores.py

Envia só os endereços públicos que estão no sitemap.xml. A chave é o arquivo <32 letras e números>.txt da pasta do site:
ela prova que o aviso vem do dono do site e precisa estar no ar. O Google não usa o IndexNow; ele lê o sitemap.xml sozinho.
"""
import json, os, re, sys, urllib.error, urllib.request

SITE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST, DESTINO = 'assistecrb.net', 'https://api.indexnow.org/indexnow'
RESPOSTAS = {200: 'recebido', 202: 'recebido, falta o buscador conferir a chave', 403: 'a chave ainda não foi aceita; espere uns 2 minutos e rode de novo (na primeira vez foi assim)', 422: 'os endereços não são deste site', 429: 'avisos demais: tente amanhã'}


def main():
    chaves = [a[:-4] for a in os.listdir(SITE) if re.fullmatch(r'[0-9a-f]{32}\.txt', a)]
    if len(chaves) != 1:
        sys.exit(f'Era para existir um arquivo de chave na pasta do site, mas achei {len(chaves)}.')
    with open(os.path.join(SITE, 'sitemap.xml'), encoding='utf-8') as f:
        enderecos = re.findall(r'<loc>(.*?)</loc>', f.read())
    # a chave e a última página da lista precisam estar no ar: senão o buscador visita páginas que ainda não existem
    for url in (f'https://{HOST}/{chaves[0]}.txt', enderecos[-1]):
        try:
            urllib.request.urlopen(url, timeout=30).close()
        except urllib.error.URLError as e:
            sys.exit(f'Não avisei ninguém: {url} ainda não está no ar ({e}). Publique o site e espere uns 2 minutos.')
    corpo = json.dumps({'host': HOST, 'key': chaves[0], 'urlList': enderecos}).encode()
    pedido = urllib.request.Request(DESTINO, data=corpo, headers={'Content-Type': 'application/json; charset=utf-8'})
    try:
        codigo = urllib.request.urlopen(pedido, timeout=60).status
    except urllib.error.HTTPError as e:
        codigo = e.code
    print(f'{len(enderecos)} endereços enviados. Resposta {codigo}: {RESPOSTAS.get(codigo, "resposta desconhecida")}.')
    sys.exit(0 if codigo in (200, 202) else 1)


if __name__ == '__main__':
    main()
