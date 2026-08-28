# Tom Knauf - Plataforma Operacional

Uma plataforma completa de gestão operacional para administração de clientes, financeiro, documentos, notas fiscais, obrigações e atendimento.

## 🚀 Quick Start

### Instalação

```bash
npm install
npm start
```

O servidor iniciará em `http://localhost:3000`

### Dados Padrão de Login

```
Email: admin@tomknauf.com.br
Senha: admin@123
```

**⚠️ IMPORTANTE**: Mude a senha após o primeiro login!

---

## 📋 Status do Projeto

### ✅ Fases Concluídas

#### Fase 1: Infraestrutura Base ✅
- [x] Banco de dados SQLite com esquema completo
- [x] Autenticação JWT
- [x] Middleware de autorização por roles
- [x] API REST básica

#### Fase 2: Módulos Principais ✅
- [x] **Clientes** - CRUD com validação de CNPJ
- [x] **Financeiro** - Contas a pagar/receber, Fluxo de caixa
- [x] **Tarefas** - CRUD com prioridades e status
- [x] **Atendimento** - Tickets com histórico de mensagens
- [x] **Dashboard** - Indicadores em tempo real

#### Fase 3: Frontend Dashboard ✅
- [x] Interface com Bootstrap 5
- [x] Dashboard com dados reais
- [x] Próximos vencimentos
- [x] Gerenciamento de clientes
- [x] Autenticação e logout

#### Fase 4: Documentos e Obrigações ✅
- [x] Upload de documentos (50MB max)
- [x] Gerenciamento de ciclo de documentos
- [x] Obrigações com calendário
- [x] Status automáticos por data

#### Fase 5: Notas Fiscais ✅
- [x] Workflow completo de nota fiscal
- [x] Ciclo: solicitação → análise → aprovação → emissão
- [x] Cancelamento com auditoria

### 📅 Próximas Fases

#### Fase 6: Portal Cliente (IN PROGRESS)
- [ ] Interface separada para cliente
- [ ] Visualização de dados próprios apenas
- [ ] Isolamento de dados no backend
- [ ] Funcionalidades permitidas

#### Fase 7: Relatórios e Configurações
- [ ] Relatórios por clientes, financeiro, documentos
- [ ] Equipe e gerenciamento de usuários
- [ ] Configurações gerais
- [ ] Auditoria

#### Fase 8: Polimento
- [ ] UX/UI avançada
- [ ] Performance otimizada
- [ ] Testes
- [ ] Documentação de deployment

---

## 🔌 Endpoints da API

### Autenticação

```
POST   /api/auth/register          Registrar novo usuário
POST   /api/auth/login             Login
GET    /api/auth/profile           Perfil do usuário autenticado
POST   /api/auth/logout            Logout
```

### Clientes

```
GET    /api/companies              Listar clientes
POST   /api/companies              Criar cliente
GET    /api/companies/:id          Obter cliente
PUT    /api/companies/:id          Editar cliente
PATCH  /api/companies/:id/status   Mudar status (ativo/inativo)
```

### Financeiro

```
GET    /api/financial/payable      Listar contas a pagar
POST   /api/financial/payable      Criar conta a pagar
PUT    /api/financial/payable/:id  Editar conta a pagar
PATCH  /api/financial/payable/:id/mark-paid  Marcar como paga

GET    /api/financial/receivable   Listar contas a receber
POST   /api/financial/receivable   Criar conta a receber
PATCH  /api/financial/receivable/:id/mark-received  Marcar como recebida

GET    /api/financial/cash-flow    Fluxo de caixa agregado
```

### Tarefas

```
GET    /api/tasks                  Listar tarefas
POST   /api/tasks                  Criar tarefa
PUT    /api/tasks/:id              Editar tarefa
PATCH  /api/tasks/:id/complete     Marcar como concluída
PATCH  /api/tasks/:id/reopen       Reabrir tarefa
DELETE /api/tasks/:id              Deletar tarefa
```

### Atendimento (Tickets)

```
GET    /api/tickets                Listar tickets
GET    /api/tickets/:id            Obter ticket com mensagens
POST   /api/tickets                Criar ticket
POST   /api/tickets/:id/messages   Adicionar mensagem
PATCH  /api/tickets/:id/status     Mudar status do ticket
```

### Dashboard

```
GET    /api/dashboard              Resumo de indicadores
GET    /api/dashboard/upcoming     Próximos vencimentos
```

### Documentos

```
GET    /api/documents              Listar documentos
POST   /api/documents/upload       Upload de documento
GET    /api/documents/:uuid/download  Baixar documento
PATCH  /api/documents/:uuid/status Mudar status
DELETE /api/documents/:uuid        Deletar documento
```

### Obrigações

```
GET    /api/obligations            Listar obrigações
POST   /api/obligations            Criar obrigação
PUT    /api/obligations/:id        Editar obrigação
PATCH  /api/obligations/:id/complete  Marcar como concluída
PATCH  /api/obligations/:id/reopen    Reabrir obrigação
```

### Notas Fiscais

```
GET    /api/invoices               Listar notas
GET    /api/invoices/:id           Obter nota
POST   /api/invoices               Criar/solicitar nota
PUT    /api/invoices/:id           Editar nota
PATCH  /api/invoices/:id/status    Mudar status
PATCH  /api/invoices/:id/cancel    Cancelar nota
```

---

## 🗄️ Modelo de Dados

### Tabelas Principais

```
users                   - Usuários internos
companies               - Clientes (empresas)
permissions             - Permissões por usuário/perfil
financial_categories    - Categorias financeiras
accounts_payable        - Contas a pagar
accounts_receivable     - Contas a receber
invoices                - Notas fiscais
documents               - Arquivos
obligations             - Obrigações
tasks                   - Tarefas
tickets                 - Atendimento
ticket_messages         - Histórico de mensagens
notifications           - Notificações
audit_logs              - Auditoria completa
```

---

## 🔒 Segurança

### Autenticação
- JWT com expiração em 7 dias
- Senhas com hash bcrypt (salt 10)
- Refresh tokens planejado para Fase 7

### Autorização
- Validação de permissões no backend
- Roles: administrador, financeiro, fiscal, atendimento, cliente
- Isolamento de dados por cliente

### Auditoria
- Toda operação registra: usuário, ação, data, valores anterior/novo
- Rastreamento completo de alterações
- Logs não são deletáveis

---

## 📂 Estrutura de Pastas

```
/src
  /db.js                 - Inicialização SQLite
  /middleware
    /auth.js             - JWT, roles, isolamento
  /routes
    /auth.js             - Autenticação
    /companies.js        - Clientes
    /financial.js        - Contas a pagar/receber
    /tasks.js            - Tarefas
    /tickets.js          - Atendimento
    /dashboard.js        - Dashboard
    /documents.js        - Upload/download
    /obligations.js      - Obrigações
    /invoices.js         - Notas fiscais
  /utils
    /auth.js             - Hash/JWT

/public
  /index.html            - Login + Dashboard
  /css/style.css         - Estilos Bootstrap
  /js/app.js             - Frontend logic

/uploads                 - Arquivos de clientes

ARCHITECTURE.md          - Arquitetura detalhada
server.js               - Express setup
package.json            - Dependencies
```

---

## 💾 Banco de Dados

SQLite3 armazenado em `tomknauf.db`. Criar backup regularmente:

```bash
cp tomknauf.db tomknauf.db.backup
```

---

## ✅ Princípios Implementados

- ✅ Nenhum dado fictício
- ✅ Nenhum botão decorativo
- ✅ Persistência real no banco
- ✅ Permissões validadas no backend
- ✅ Isolamento de dados por cliente
- ✅ Responsividade mobile/tablet/desktop
- ✅ Auditoria completa
- ✅ Status automáticos por data
- ✅ Histórico de alterações

---

## 🚀 Deployment

No Replit, o servidor inicia automaticamente. Em produção:

```bash
# Usar uma porta específica
PORT=8080 npm start

# Usar um processo manager como PM2
pm2 start server.js -n "tomknauf"
```

---

## 📞 Suporte

Para bugs ou sugestões, abra uma issue no GitHub.

---

**Versão**: 2.0.0  
**Última atualização**: Agosto 2026  
**Desenvolvido com**: Node.js, Express, SQLite3
