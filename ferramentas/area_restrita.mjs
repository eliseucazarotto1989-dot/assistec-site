// Área restrita da equipe (assistecrb.net/pedidos): publica o Montador de Pedidos TRANCADO com senha.
//
// O repositório do site é público, então o montador (que tem a tabela de custo) nunca vai aberto:
// o arquivo é compactado e criptografado (PBKDF2-SHA256 + AES-256-GCM) com a senha da equipe.
// No navegador, a pessoa digita a senha e o montador é aberto ali mesmo (WebCrypto).
//
// Uso normal (dois cliques no "PUBLICAR MONTADOR NA AREA RESTRITA.bat"):
//     node ferramentas/area_restrita.mjs
// Opções de teste (não publicam): --entrada <arquivo> --saida <arquivo> --senha-env <VARIAVEL>
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MONTADOR = resolve(SITE, '..', 'CAVALETTI CATALOGO NOVO', 'Montador de Pedidos Cavaletti.html');
// Conta do Supabase que lê os pedidos do site. Fica só neste PC (fora do repositório) e só entra
// na versão TRANCADA, para o montador da área restrita abrir os pedidos sem pedir outra senha.
const CONTA_ARQ = resolve(SITE, '..', 'CAVALETTI CATALOGO NOVO', 'conta-pedidos-site.json');
const ITERACOES = 1000000;   // deixa cada tentativa de adivinhar a senha bem lenta

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const entrada = opt('--entrada') || MONTADOR;
const saida = opt('--saida') || join(SITE, 'pedidos', 'index.html');
const ANTIGO = join(SITE, 'equipe', 'index.html');   // endereço usado até 26/10/2026
const teste = !!opt('--saida');

function perguntaOculta(texto) {
    return new Promise(res => {
        const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        // ao apagar ou corrigir uma letra, a linha inteira é reescrita: vai só a pergunta e os asteriscos, nunca a senha
        rl._writeToOutput = s => { if (s.includes(texto)) process.stdout.write(texto + '*'.repeat(rl.line.length)); else if (s === '\r\n' || s === '\n') process.stdout.write(s); else process.stdout.write('*'); };
        rl.question(texto, v => { rl.close(); process.stdout.write('\n'); res(v); });
    });
}

function perguntaVisivel(texto) {
    return new Promise(res => { const rl = createInterface({ input: process.stdin, output: process.stdout }); rl.question(texto, v => { rl.close(); res(v); }); });
}

function git(...a) { return execFileSync('git', ['-C', SITE, ...a], { encoding: 'utf8' }).trim(); }

// Buscar e enviar dependem da internet, que às vezes falha por um instante: tenta de novo algumas vezes antes de desistir.
// O erro técnico do git não vai para a tela; só a última linha dele entra na mensagem final, como detalhe.
const TENTATIVAS = 5, ESPERA_MS = 5000;
const espera = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function gitRede(oQue, ...a) {
    for (let i = 1; ; i++) {
        try { return execFileSync('git', ['-C', SITE, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
        catch (e) {
            if (i >= TENTATIVAS) {
                const erro = new Error('sem ligação');
                erro.detalhe = String(e.stderr || e.message || '').trim().split('\n').pop();
                throw erro;
            }
            console.log(`Não consegui ${oQue} (tentativa ${i} de ${TENTATIVAS}). Tentando de novo em ${ESPERA_MS / 1000} segundos…`);
            espera(ESPERA_MS);
        }
    }
}
const comDetalhe = e => e.detalhe ? `\n(detalhe: ${e.detalhe})` : '';

async function main() {
    let senha = opt('--senha-env') ? process.env[opt('--senha-env')] : null;
    if (!senha) {
        console.log('\nÁREA RESTRITA DA EQUIPE — assistecrb.net/pedidos');
        console.log('Escolha a senha da equipe: mínimo 8 caracteres, com letras E números (um símbolo deixa mais forte).\n');
        senha = await perguntaOculta('Senha: ');
        const conf = await perguntaOculta('Repita a senha: ');
        if (senha !== conf) throw new Error('As senhas não são iguais. Nada foi publicado.');
    }
    if (senha.length < 8) throw new Error('Senha curta demais (mínimo 8 caracteres). Nada foi publicado.');
    if (!/[a-zA-Zà-úÀ-Ú]/.test(senha) || !/\d/.test(senha)) throw new Error('A senha precisa ter letras e números. Nada foi publicado.');

    let html = readFileSync(entrada);
    {
        let conta = null;
        if (teste) {
            if (opt('--conta')) conta = JSON.parse(readFileSync(opt('--conta'), 'utf8'));   // só para testar
        } else if (existsSync(CONTA_ARQ)) {
            conta = JSON.parse(readFileSync(CONTA_ARQ, 'utf8'));
            console.log(`Conta dos pedidos do site: ${conta.email} (para trocar, apague o arquivo conta-pedidos-site.json).`);
        } else {
            console.log('\nConta dos pedidos do site (a de administrador no Supabase). Enter vazio para pular.');
            const email = (await perguntaVisivel('E-mail da conta: ')).trim();
            if (email) {
                const s = await perguntaOculta('Senha dessa conta: ');
                conta = { email, senha: s };
                writeFileSync(CONTA_ARQ, JSON.stringify(conta));
                console.log('Conta guardada neste PC.');
            }
        }
        if (conta) {
            const js = `<script>window.PEDIDOS_CONTA=${JSON.stringify(conta).replace(/</g, '\\u003c')};</script>`;
            const t = html.toString('utf8');
            const i = t.search(/<head[^>]*>/i);
            const fim = i < 0 ? 0 : i + t.slice(i).match(/<head[^>]*>/i)[0].length;
            html = Buffer.from(t.slice(0, fim) + js + t.slice(fim), 'utf8');
        }
    }
    const sal = randomBytes(16), iv = randomBytes(12);
    const chave = pbkdf2Sync(senha, sal, ITERACOES, 32, 'sha256');
    const c = createCipheriv('aes-256-gcm', chave, iv);
    const cifrado = Buffer.concat([c.update(gzipSync(html, { level: 9 })), c.final(), c.getAuthTag()]);
    const pagina = readFileSync(join(SITE, 'ferramentas', 'area_restrita.html'), 'utf8')
        .replace('__SAL__', sal.toString('base64'))
        .replace('__IV__', iv.toString('base64'))
        .replace('__ITER__', String(ITERACOES))
        .replace('__DADOS__', cifrado.toString('base64'))
        .replace('__GERADO__', new Date().toLocaleString('pt-BR'));
    if (pagina.includes(html.toString('utf8').slice(0, 200))) throw new Error('Falha de segurança: conteúdo aberto na saída.');
    mkdirSync(dirname(saida), { recursive: true });
    writeFileSync(saida, pagina);
    console.log(`Montador trancado: ${(cifrado.length / 1024).toFixed(0)} KB criptografados.`);
    if (teste) return;

    // publica só este arquivo, e só se o site local estiver igual ao que está no ar
    const MSG = 'Área restrita: montador atualizado (criptografado)';
    const arquivos = ['pedidos/index.html', 'equipe/index.html'];
    try { gitRede('falar com o GitHub', 'fetch', '-q', 'origin'); }
    catch (e) {
        throw new Error('Não consegui falar com o GitHub (a internet pode estar falhando). O arquivo foi gerado, mas NÃO publicado.\n'
            + 'Rode de novo daqui a alguns minutos.' + comDetalhe(e));
    }
    const naoPublicado = +git('rev-list', '--count', 'origin/main..HEAD');
    const atrasado = +git('rev-list', '--count', 'HEAD..origin/main');
    // um envio que falhou da outra vez deixa esperando só gravações deste publicador: essas podem seguir
    const soDaqui = () => git('log', '--format=%s', 'origin/main..HEAD').split('\n').filter(Boolean).every(s => s === MSG)
        && git('diff', '--name-only', 'origin/main..HEAD').split('\n').filter(Boolean).every(a => arquivos.includes(a));
    if (atrasado || (naoPublicado && !soDaqui())) {
        throw new Error('O site no PC está diferente do que está no ar. O arquivo foi gerado, mas NÃO publicado: peça para publicar.');
    }
    // endereço antigo (assistecrb.net/equipe): vira só um redirecionamento, sem o montador
    writeFileSync(ANTIGO, '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="robots" content="noindex">'
        + '<meta http-equiv="refresh" content="0; url=../pedidos/"><title>Área restrita · Assistec</title></head>'
        + '<body><p>A área restrita mudou para <a href="../pedidos/">assistecrb.net/pedidos</a>.</p></body></html>\n');
    git('add', ...arquivos);
    if (git('diff', '--cached', '--name-only', '--', ...arquivos)) git('commit', '-q', '-m', MSG, '--', ...arquivos);
    else if (!naoPublicado) { console.log('Nada mudou desde a última publicação.'); return; }
    try { gitRede('enviar para o site', 'push', '-q', 'origin', 'HEAD:main'); }
    catch (e) {
        throw new Error('O arquivo foi gerado e guardado, mas o envio para o site falhou (a internet pode estar falhando). Ainda NÃO está publicado.\n'
            + 'Rode de novo daqui a alguns minutos: ele termina o envio.' + comDetalhe(e));
    }
    try { git('branch', '-f', 'main', 'HEAD'); } catch { /* main é o ramo atual */ }
    console.log('\nPublicado! Em 1 ou 2 minutos estará em https://assistecrb.net/pedidos/');
}

main().catch(e => { console.error('\nERRO: ' + e.message); process.exitCode = 1; });
