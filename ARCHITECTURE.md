# ARQUITETURA - PLATAFORMA TOM KNAUF

## 📐 Estrutura Geral

### Stack Tecnológico
- **Backend**: Node.js + Express.js
- **Banco de Dados**: SQLite3 (persistência local, sem dependências)
- **Frontend**: HTML5 + Vanilla JS + Bootstrap 5
- **Autenticação**: JWT + Bcrypt

### Diretórios
```
/src
  /models           - Modelos de dados e operações do banco
  /routes           - Endpoints da API
  /middleware       - Autenticação, autorização, logs
  /utils            - Funções auxiliares
/public
  /css              - Estilos
  /js               - Scripts do frontend
/views              - Templates HTML (se necessário)
```

## 🗄️ Modelo de Dados

### Tabelas Principais
1. **users** - Usuários internos
2. **companies** - Clientes (empresas)
3. **permissions** - Permissões por perfil
4. **accounts_payable** - Contas a pagar
5. **accounts_receivable** - Contas a receber
6. **invoices** - Notas fiscais
7. **documents** - Arquivos e metadados
8. **obligations** - Obrigações
9. **tasks** - Tarefas
10. **tickets** - Atendimentos
11. **notifications** - Notificações
12. **audit_logs** - Auditoria

## 🔐 Segurança

- **Autenticação**: JWT com refresh tokens
- **Autorização**: Middleware que valida permissões server-side
- **Isolamento**: Query WHERE clause garante acesso apenas aos dados do cliente
- **Senhas**: Hash com bcrypt, salt 10

## 📋 Fases de Construção

### Fase 1: Infraestrutura (PRIORIDADE 1)
- [x] Estrutura de pastas
- [ ] Banco de dados SQLite
- [ ] Modelos de dados
- [ ] Autenticação/Autorização
- [ ] Middleware de segurança

### Fase 2: Gestão de Clientes (PRIORIDADE 1)
- [ ] CRUD de clientes
- [ ] Validações
- [ ] Carteira de clientes
- [ ] Integração com outros módulos

### Fase 3: Financeiro (PRIORIDADE 2)
- [ ] Contas a pagar
- [ ] Contas a receber
- [ ] Fluxo de caixa
- [ ] Integrações

### Fase 4: Notas Fiscais (PRIORIDADE 2)
- [ ] Solicitações
- [ ] Emissão (mock)
- [ ] Status
- [ ] Histórico

### Fase 5: Documentos (PRIORIDADE 2)
- [ ] Upload
- [ ] Solicitações
- [ ] Processamento
- [ ] Armazenamento

### Fase 6: Obrigações (PRIORIDADE 3)
- [ ] CRUD
- [ ] Calendário
- [ ] Status
- [ ] Notificações

### Fase 7: Atendimento (PRIORIDADE 3)
- [ ] Tickets
- [ ] Mensagens
- [ ] Histórico
- [ ] Notificações

### Fase 8: Dashboard (PRIORIDADE 1)
- [ ] Indicadores em tempo real
- [ ] Gráficos
- [ ] Ações rápidas

### Fase 9: Portal Cliente (PRIORIDADE 3)
- [ ] Interface cliente
- [ ] Isolamento de dados
- [ ] Funcionalidades permitidas

### Fase 10: Polimento (PRIORIDADE 4)
- [ ] Relatórios
- [ ] Equipe
- [ ] Configurações
- [ ] Auditoria
- [ ] UX/UI

## ✅ Critérios de Aceite

Cada módulo só é considerado completo quando:
1. ✅ Dados persistem no banco
2. ✅ Permissões validadas no backend
3. ✅ Interface atualiza com dados reais
4. ✅ Histórico/auditoria registrado
5. ✅ Nenhum dado fictício
6. ✅ Responsivo (mobile, tablet, desktop)

## 🚀 Próximo Passo

Iniciar **Fase 1: Infraestrutura** com configuração do banco de dados.
