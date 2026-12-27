# Bingo da Família

Bingo de 75 bolas para festas: cada pessoa joga no próprio celular, a TV mostra o sorteio e quem não tem celular também participa. Roda no computador do organizador, **sem instalar dependências**.

## O que faz

- **Celular:** a pessoa entra com o nome, escolhe até 4 cartelas e marca os números.
- **Painel do organizador:** sorteia 1, 5 ou 10 números, mostra quantos faltam para cada pessoa e abre a cartela de quem você tocar.
- **Telão:** animação do sorteio, quadro dos 75 números, QR Code e conferência da cartela vencedora.
- **Sem celular:** com cartela impressa (duas por folha A4) ou acompanhando só pela TV, com o bingo anotado sozinho.
- **Link público opcional:** a família acessa de qualquer internet (Cloudflare Quick Tunnel).
- **Temas:** Natal, Ano Novo, Festa Junina, Aniversário e Neutro, em fundo escuro ou claro.

## Instalação (Windows)

Só é preciso fazer uma vez.

1. **Instale o Node.js:** entre em [nodejs.org](https://nodejs.org), baixe a versão **LTS** (20 ou mais nova) e instale clicando em "Avançar" até o fim.
2. **Baixe o jogo:** nesta página do GitHub, clique no botão verde **Code** e em **Download ZIP**.
3. **Extraia:** clique com o botão direito no arquivo baixado e escolha **Extrair tudo**. Não abra o jogo de dentro do ZIP.
4. **Teste em casa:** abra a pasta e dê dois cliques em `INICIAR BINGO NA INTERNET.bat`.

Quem usa Git pode trocar os passos 2 e 3 por `git clone` com o endereço deste repositório.

Não há mais nada para instalar. O jogo não usa bibliotecas externas.

### Avisos que o Windows pode mostrar

- **"O Windows protegeu o computador":** aparece porque o arquivo veio da internet. Clique em **Mais informações** e em **Executar assim mesmo**.
- **Firewall pedindo permissão para o Node.js:** clique em **Permitir**.

Na primeira vez, o modo internet baixa o programa `cloudflared`, da Cloudflare, direto do [repositório oficial](https://github.com/cloudflare/cloudflared). Usar o link público significa aceitar os [termos da Cloudflare](https://www.cloudflare.com/website-terms/).

## Como iniciar

| Para | Dê dois cliques em |
|---|---|
| Jogar pela internet (só mandar o link) | `INICIAR BINGO NA INTERNET.bat` |
| Jogar pelo Wi-Fi da casa, sem internet | `INICIAR BINGO.bat` |
| Liberar os celulares no firewall (uma vez, só para o Wi-Fi) | `LIBERAR FIREWALL.bat` |

Abre uma janela preta e, em seguida, o painel do organizador no navegador. **Deixe a janela preta aberta** durante o jogo. Para encerrar, feche a janela.

**Linux e macOS:** na pasta do projeto, rode `npm start` (Wi-Fi). Para o link público, instale o `cloudflared` e rode `BINGO_CLOUDFLARED=/caminho/do/cloudflared npm run start:internet`. O QR Code do Wi-Fi e o bloqueio de suspensão só existem no Windows.

## No dia da festa

1. Ligue o notebook na tomada e use a melhor internet disponível.
2. Abra o `.bat` e, no painel, mande o link pelo botão **WhatsApp** (ou abra o telão e mostre o QR Code).
3. Cada um escreve o nome, escolhe a cartela e toca em **Jogar**. Para pegar outra, use **+ Outra cartela**.
4. Sorteie. Quem completar toca em **BINGO!**
5. Depois do ganhador: **Continuar valendo Cartela cheia**, **Começar a próxima rodada** ou **Aceitar mais um ganhador**.

### TV ligada no notebook

Ligue o HDMI, aperte `Windows + P` e escolha **Estender** (não "Duplicar"). Leve a janela do telão para a TV e aperte `F11`. Assim a TV nunca mostra o painel nem a senha.

## Regras

- **Linha (quina):** qualquer fileira deitada, qualquer fileira em pé ou uma das duas diagonais. A casa do meio é livre.
- **Quatro cantos** e **Cartela cheia** também podem ser escolhidas.
- **Ganhadores:** por padrão só 1, quem tocar primeiro. Dá para permitir 2, 3, 5 ou 10 em **Ajustes**.
- **Diminuir o limite de cartelas:** quem tem a mais escolhe com quais fica, e só então pode fazer BINGO. Vale para quem usa celular.
- **Sem celular e sem papel:** o bingo é anotado na hora em que o número sai. Se duas pessoas completarem juntas e houver uma vaga, o jogo sorteia.
- **Quem chega no meio da rodada:** só valem os números sorteados depois que escolher a cartela.

## Quem joga sem celular

No painel, em **Jogadores**, escreva o nome e escolha:

- **Automático:** a pessoa acompanha pela TV, que mostra quanto falta.
- **Com papel:** imprima em **Imprimir cartelas**. Quando a pessoa avisar, toque no nome dela e em **Conferir BINGO**.

## Segurança

- O sorteio e a conferência acontecem no computador, nunca no celular.
- No próprio computador o painel abre direto. Em outros aparelhos, use `/admin` e a senha que aparece na janela preta.
- Voltar com um nome já usado só funciona no mesmo aparelho, ou se o organizador liberar.
- É uma pessoa por aparelho (quem divide o celular entra como "sem celular", pelo painel); pela internet, até 45 por rede. Nomes sósias (letras de outro alfabeto, invisíveis ou enfeitadas) são recusados.
- Depois que todos entrarem, feche a **Entrada de pessoas** em Ajustes.
- Pela internet, quem tiver o link entra. A senha do Wi-Fi não é enviada, e o painel se fecha para fora após 30 senhas erradas.
- O link público é gratuito, muda a cada abertura e não tem garantia de funcionamento.

## Se algo não funcionar

- **Celular não abre (modo Wi-Fi):** confira se está na mesma rede (não no 4G), evite a rede de visitantes e rode `LIBERAR FIREWALL.bat`.
- **O link público não aparece:** confira a internet do notebook.
- **Fechou a janela ou o computador reiniciou:** abra o `.bat` de novo. A partida fica salva em `dados/`.

## Para desenvolver

```
src/
  server.js    rotas e inicialização
  game.js      regras do bingo (sem rede nem disco)
  actions.js   o que jogador e organizador podem fazer
  views.js     o que cada tela recebe
  auth.js      senha do organizador
  storage.js   partida e senha em disco
  network.js   endereços, origem dos pedidos e Wi-Fi
  tunnel.js    link público
  static.js    arquivos das telas
  http.js      leitura e resposta em JSON
  presence.js  quem está online
  config.js    caminhos, portas e opções
public/
  index.html (celular), admin.html, telao.html, imprimir.html
  js/          um arquivo por tela e common.js
  css/         temas, base, jogador, organizador, telao, impressao, enfeites
  vendor/      fontes e gerador de QR Code
test/          regras e servidor
scripts/       impede o computador de dormir
```

`npm test` roda os testes. O servidor carrega os arquivos ao abrir: depois de alterar algo, reinicie.

| Variável | Para quê |
|---|---|
| `PORT` | porta fixa (padrão: 3000, 3001 ou 8080) |
| `BINGO_DATA` | pasta da partida |
| `BINGO_REVEAL_MS` | duração da animação, em milissegundos |
| `BINGO_CLOUDFLARED` | caminho do `cloudflared` |
| `BINGO_NO_AWAKE` | não impede o computador de dormir |

## Licença

Código sob a licença [MIT](LICENSE): pode usar, copiar e modificar.

Fontes e QR Code: veja [LICENCAS-DE-TERCEIROS.md](LICENCAS-DE-TERCEIROS.md).
