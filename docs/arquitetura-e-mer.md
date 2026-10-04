# Arquitetura e modelo de dados

## Visão geral

O Direito em Rede usa uma arquitetura web em três camadas:

1. **Apresentação:** HTML, CSS e JavaScript responsivos, com formulário em etapas e dashboard.
2. **Aplicação:** API HTTP em Node.js, responsável por validar as opções e gerar estatísticas.
3. **Dados:** MySQL 8 na execução do aplicativo e SQLite em memória somente nos testes automatizados.

Não existe rota pública para leitura de relatos individuais. O navegador recebe apenas agregados como contagens, percentuais e séries diárias.

## Fluxo

```mermaid
flowchart LR
    A[Participante] -->|respostas sem identificação| B[Formulário web]
    B -->|POST /api/reports| C[Validação da API]
    C -->|dados válidos| D[(Banco SQL)]
    D -->|contagens agregadas| E[GET /api/dashboard]
    E --> F[Dashboard público]
    C -->|dados pessoais ou inválidos| G[Rejeição 422]
```

## Modelo entidade-relacionamento

O primeiro ciclo possui uma entidade central porque não existem contas de usuário nem cadastros pessoais.

```mermaid
erDiagram
    REPORT {
        string id PK
        string violation_type
        string platform_category
        string age_range
        string internet_period
        json usage_reasons
        json most_used_apps
        string knows_reporting_channels
        string sought_support
        string impact_level
        datetime created_at
    }
```

## Dicionário de dados

| Campo | Finalidade | Proteção de privacidade |
| --- | --- | --- |
| `id` | Identificador técnico aleatório | Não deriva de documento, contato ou dispositivo |
| `violation_type` | Categoria da experiência digital | Lista fechada |
| `platform_category` | Tipo geral de ambiente | Não registra nome de perfil ou plataforma específica |
| `age_range` | Análise por faixa etária | Não armazena data de nascimento |
| `internet_period` | Período de maior uso | Faixas amplas |
| `usage_reasons` | Motivos de uso | Lista fechada com múltipla escolha |
| `most_used_apps` | Categorias de aplicativos | Não registra nomes de usuário |
| `knows_reporting_channels` | Acesso à informação | Resposta categórica |
| `sought_support` | Acesso à rede de apoio | Inclui opção de não informar |
| `impact_level` | Impacto percebido | Não coleta descrição textual |
| `created_at` | Série temporal do dashboard | Horário do servidor, sem localização |

## Endpoints

| Método e rota | Uso |
| --- | --- |
| `GET /api/health` | Verificar funcionamento e política da API |
| `POST /api/reports` | Validar e armazenar uma resposta anônima |
| `GET /api/dashboard` | Retornar somente indicadores agregados |

## Bancos por ambiente

O aplicativo usa o schema MySQL `direito_em_rede`, separado dos bancos de exemplo `world`, `sakila` e do schema de sistema `sys`. O arquivo `database/schema.mysql.sql` documenta a criação da estrutura. Os testes usam SQLite em memória para serem rápidos, isolados e não inserir respostas fictícias no banco real.
