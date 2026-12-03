# Migração gratuita para o GitHub Pages

## Estado

Preparação de código, sem mudança do site em produção. O repositório permanece privado e nenhuma assinatura ou serviço pago foi contratado.

A interface será publicada em https://gabriel-dames-peixoto.github.io/direito-em-rede/.
O formulário e o painel continuarão usando a API existente em https://direito-em-rede.rightcove68.chatgpt.site.

## Pendências antes da publicação

1. Tornar o repositório público, conforme autorização do responsável, para publicar sem upgrade.
2. Em Settings > Pages, selecionar GitHub Actions como Source e integrar esta alteração em main. Se o push ocorrer antes da configuração, executar o workflow manualmente.
3. Conferir o endereço retornado pelo deploy, a PWA, os indicadores públicos e o link para a Área do responsável.

## API e banco preservados

O GitHub Pages não executa Node.js, Cloudflare Workers nem bancos de dados.
Não trocar o endereço da API pelo endereço do Pages e não desligar o site atual: ele continua atendendo o formulário, os indicadores e o aplicativo Android.
O rodapé do Pages aponta para a Área do responsável no site atual. O login, os registros individuais e o relatório em PDF continuam no Sites.

A alteração de CORS precisa ocorrer no backend que está efetivamente publicado no Sites. Alterar apenas `server.js` deste repositório não atualiza esse Worker.

Para a origem autorizada, as respostas reais e as respostas OPTIONS devem incluir:

```http
Access-Control-Allow-Origin: https://gabriel-dames-peixoto.github.io
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type, Accept
Vary: Origin
```

Preservar as origens já necessárias ao Android e aos testes locais. Não usar credenciais do banco no navegador, nem publicar dados individuais ou exportações do banco.

Na versão 8 do Sites, o servidor recebeu a configuração de CORS para as chamadas do GitHub Pages e do Android. A verificação em produção confirmou o preflight, o painel público com os dados existentes e a exigência de login para consultar os registros individuais.

## Proteção do questionário

A API Node.js limita as tentativas de envio por origem de rede e por processo. As chaves do limite ficam apenas em memória e são descartadas a cada janela. Em instalações atrás de proxy, o limite vê o IP da conexão direta; ajuste o controle na borda antes de usar essa versão em produção.

O formulário rejeita o preenchimento de um campo invisível usado por alguns robôs. O servidor Node.js limita o tamanho do envio e rejeita campos inesperados. Essas medidas reduzem o spam automático, mas não distinguem uma pessoa que escolheu suas respostas de outra que usou IA como ajuda.

A versão 8 do Worker do Sites já limita tentativas de envio por origem de rede e por instância, sem gravar IP ou os contadores no banco. O Node.js deste repositório é usado para desenvolvimento e não executa no GitHub Pages.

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
