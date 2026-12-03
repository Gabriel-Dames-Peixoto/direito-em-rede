# Migração gratuita para o GitHub Pages

## Estado

Preparação de código, sem mudança do site em produção. O repositório permanece privado e nenhuma assinatura ou serviço pago foi contratado.

A interface será publicada em https://gabriel-dames-peixoto.github.io/direito-em-rede/.
O formulário e o painel continuarão usando a API existente em https://direito-em-rede.rightcove68.chatgpt.site.

## Pendências antes da publicação

1. Autorizar a mudança de visibilidade do repositório para público se a conta estiver no GitHub Free. Revisar todo o histórico antes de expor o código. Não contratar upgrade.
2. Liberar a origem `https://gabriel-dames-peixoto.github.io` na API atualmente hospedada no Sites. O teste de 03/12/2026 retornou HTTP 204 para OPTIONS, mas sem `Access-Control-Allow-Origin`. O navegador bloqueará a integração enquanto isso não for corrigido.
3. Em Settings > Pages, selecionar GitHub Actions como Source e integrar esta alteração em main. O workflow também pode ser acionado manualmente.
4. Verificar o site no endereço retornado pelo deploy, a instalação da PWA e o carregamento do painel. Testar envio somente em ambiente de teste ou com resposta real voluntária.

## API e banco preservados

O GitHub Pages não executa Node.js, Cloudflare Workers nem bancos de dados.
Não trocar o endereço da API pelo endereço do Pages e não desligar o site atual: ele continua atendendo o formulário, os indicadores e o aplicativo Android.

A alteração de CORS precisa ocorrer no backend que está efetivamente publicado no Sites. Alterar apenas `server.js` deste repositório não atualiza esse Worker.

Para a origem autorizada, as respostas reais e as respostas OPTIONS devem incluir:

```http
Access-Control-Allow-Origin: https://gabriel-dames-peixoto.github.io
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type, Accept
Vary: Origin
```

Preservar as origens já necessárias ao Android e aos testes locais. Não usar credenciais do banco no navegador, nem publicar dados individuais ou exportações do banco.

Nesta preparação, o repositório de origem do Sites não pôde ser aberto: o endpoint Git retornou erro de resolução de nome. Portanto a correção de CORS ainda não foi aplicada nem validada em produção.

## Publicação sem cobrança

O workflow usa um runner padrão e contém uma condição que impede sua execução enquanto o repositório for privado. Não habilitar planos pagos, runners especiais ou outros produtos pagos.

O workflow envia somente `public/` para o Pages. Não há etapa de instalação de dependências ou build: são arquivos HTML, CSS e JavaScript prontos para servir.

## Compatibilidade

- HTML já usa caminhos relativos.
- Manifesto da PWA passa a usar caminhos relativos ao projeto.
- Cache do service worker fica limitado ao escopo deste projeto e não apaga caches de outros sites do mesmo domínio.
- A API continua externa no host exato do GitHub Pages; servidor local e aplicativo Android mantêm o comportamento anterior.

## Referências

- [Disponibilidade e criação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
- [Publicação por GitHub Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
