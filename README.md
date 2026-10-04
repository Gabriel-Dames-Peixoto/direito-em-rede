# Direito em Rede

Aplicativo extensionista sobre direitos humanos no universo digital. A plataforma reúne conteúdo educativo, um questionário anônimo e um dashboard com indicadores agregados para apoiar a conscientização sobre violações digitais.

O projeto está alinhado ao **ODS 16 - Paz, Justiça e Instituições Eficazes** da Agenda 2030.

## Funcionalidades

- Conteúdo educativo sobre privacidade, liberdade de expressão, segurança e inclusão digital.
- Questionário anônimo dividido em três etapas.
- Registro de experiências sem nome, e-mail, telefone, localização exata ou texto livre.
- Dashboard dinâmico com categorias, hábitos digitais, conhecimento de canais de denúncia e evolução dos relatos.
- Indicação de canais confiáveis de apoio e denúncia.
- Interface responsiva para computador e celular.
- Instalação como PWA pelo navegador.
- Projeto Android nativo gerado com Capacitor.

## Tecnologias

- HTML5, CSS3 e JavaScript.
- Node.js para o servidor HTTP e a API REST.
- MySQL 8 para persistência dos relatos.
- Capacitor para o aplicativo Android.
- Node Test Runner para os testes automatizados.

## Arquitetura

```text
Navegador / aplicativo Android
              |
              v
         API Node.js
              |
              v
            MySQL
```

O navegador e o aplicativo nunca acessam o MySQL diretamente. A senha do banco fica somente no arquivo local `.env`, que não é enviado ao GitHub.

## Executar localmente

### Requisitos

- Node.js 24 ou superior.
- pnpm 10 ou superior.
- MySQL 8 ou superior.

### Instalação

1. Instale as dependências:

```powershell
pnpm install
```

2. Crie o banco executando `database/schema.mysql.sql` no MySQL Workbench.

3. Crie o arquivo local de configuração:

```powershell
Copy-Item .env.example .env
```

4. Preencha `DB_USER` e `DB_PASSWORD` no `.env` com as credenciais do seu MySQL.

5. Inicie o servidor:

```powershell
pnpm start
```

6. Acesse `http://127.0.0.1:3000`.

Para desenvolvimento com reinicialização automática, use `pnpm dev`.

## API

| Método | Endpoint | Finalidade |
| --- | --- | --- |
| `GET` | `/api/health` | Verifica a disponibilidade da aplicação |
| `POST` | `/api/reports` | Registra uma resposta anônima validada |
| `GET` | `/api/dashboard` | Retorna somente indicadores agregados |

A API não possui endpoint para consultar relatos individuais.

## Testes

```powershell
pnpm test
```

Os testes utilizam SQLite em memória para manter o MySQL de desenvolvimento isolado.

## Aplicativo Android

O projeto Android fica na pasta `android/`. Depois de alterar a interface web, sincronize os arquivos:

```powershell
pnpm android:sync
pnpm android:open
```

No emulador Android, configure a API como `http://10.0.2.2:3000`. Em um celular conectado à mesma rede do computador, toque em **Conexão** e informe o IPv4 do computador, como `http://192.168.0.10:3000`. Nesse cenário, configure `HOST=0.0.0.0` no `.env`.

Para gerar um APK, instale o Android Studio com Android SDK e JDK 21 e use **Build > Build APK(s)**. Antes de publicar, hospede a API em HTTPS, desative `cleartext` e `allowMixedContent` no `capacitor.config.json` e remova `usesCleartextTraffic` do manifesto Android.

## Privacidade e ética

- Não são solicitados identificadores diretos.
- Não existe campo de descrição livre que possa receber dados pessoais acidentalmente.
- As opções recebidas pela API são validadas por listas fechadas.
- O dashboard apresenta somente estatísticas coletivas.
- O projeto tem finalidade acadêmica e não substitui denúncia oficial, atendimento jurídico, psicológico ou emergencial.

Mais detalhes estão em `docs/privacidade-e-etica.md`.

## Estrutura do projeto

```text
android/              Projeto nativo Android
database/             Scripts e modelos do banco de dados
docs/                 Arquitetura, privacidade e referências
public/               Interface web e arquivos da PWA
resources/            Recursos visuais do aplicativo Android
test/                 Testes automatizados da API
capacitor.config.json Configuração do empacotamento Android
server.js             Servidor, API e integração com o banco
```
