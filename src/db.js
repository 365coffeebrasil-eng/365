const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '../tomknauf.db');

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error('Erro ao conectar ao banco:', err);
  else console.log('✓ Banco de dados SQLite conectado');
});

db.configure('busyTimeout', 5000);

// ═══════════════════════════════════════════════════════════════
// INICIALIZAÇÃO DO BANCO - CRIAR TABELAS
// ═══════════════════════════════════════════════════════════════
function initializeDatabase() {
  db.serialize(() => {
    // USERS - Usuários internos da Tom Knauf
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'atendimento',
        status TEXT NOT NULL DEFAULT 'ativo',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // COMPANIES - Clientes (empresas)
    db.run(`
      CREATE TABLE IF NOT EXISTS companies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        razao_social TEXT NOT NULL,
        nome_fantasia TEXT,
        cnpj TEXT UNIQUE NOT NULL,
        regime TEXT,
        status TEXT NOT NULL DEFAULT 'ativo',
        endereco TEXT,
        cidade TEXT,
        estado TEXT,
        cep TEXT,
        email TEXT,
        telefone TEXT,
        responsavel TEXT,
        observacoes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // PERMISSIONS - Permissões por perfil
    db.run(`
      CREATE TABLE IF NOT EXISTS permissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        company_id INTEGER,
        permissoes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (company_id) REFERENCES companies(id)
      )
    `);

    // FINANCIAL_CATEGORIES - Categorias financeiras
    db.run(`
      CREATE TABLE IF NOT EXISTS financial_categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        status TEXT DEFAULT 'ativo',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // ACCOUNTS_PAYABLE - Contas a pagar
    db.run(`
      CREATE TABLE IF NOT EXISTS accounts_payable (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        company_id INTEGER NOT NULL,
        fornecedor TEXT,
        cpf_cnpj TEXT,
        descricao TEXT NOT NULL,
        category_id INTEGER,
        competencia DATE,
        emissao DATE,
        vencimento DATE NOT NULL,
        valor DECIMAL(15,2) NOT NULL,
        forma_pagamento TEXT,
        conta_financeira TEXT,
        documento TEXT,
        observacao TEXT,
        status TEXT NOT NULL DEFAULT 'a_vencer',
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    // ACCOUNTS_RECEIVABLE - Contas a receber
    db.run(`
      CREATE TABLE IF NOT EXISTS accounts_receivable (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        company_id INTEGER NOT NULL,
        pagador TEXT,
        cpf_cnpj TEXT,
        descricao TEXT NOT NULL,
        category_id INTEGER,
        competencia DATE,
        emissao DATE,
        vencimento DATE NOT NULL,
        valor DECIMAL(15,2) NOT NULL,
        forma_recebimento TEXT,
        conta TEXT,
        documento TEXT,
        observacao TEXT,
        status TEXT NOT NULL DEFAULT 'a_receber',
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    // INVOICES - Notas fiscais
    db.run(`
      CREATE TABLE IF NOT EXISTS invoices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        company_id INTEGER NOT NULL,
        numero TEXT,
        serie TEXT,
        tomador TEXT NOT NULL,
        cpf_cnpj TEXT,
        endereco TEXT,
        cidade TEXT,
        estado TEXT,
        email TEXT,
        servico TEXT,
        codigo TEXT,
        descricao TEXT NOT NULL,
        quantidade INTEGER,
        valor_unitario DECIMAL(15,2),
        valor_total DECIMAL(15,2) NOT NULL,
        competencia DATE,
        emissao DATE,
        iss DECIMAL(15,2),
        retencoes DECIMAL(15,2),
        status TEXT NOT NULL DEFAULT 'solicitada',
        nota_pdf TEXT,
        nota_xml TEXT,
        observacoes TEXT,
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    // DOCUMENTS - Arquivos e metadados
    db.run(`
      CREATE TABLE IF NOT EXISTS documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        company_id INTEGER NOT NULL,
        tipo TEXT NOT NULL,
        descricao TEXT,
        competencia DATE,
        arquivo_nome TEXT NOT NULL,
        arquivo_path TEXT NOT NULL,
        tamanho INTEGER,
        status TEXT NOT NULL DEFAULT 'solicitado',
        solicitacao_id INTEGER,
        uploaded_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id),
        FOREIGN KEY (uploaded_by) REFERENCES users(id)
      )
    `);

    // OBLIGATIONS - Obrigações
    db.run(`
      CREATE TABLE IF NOT EXISTS obligations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        company_id INTEGER NOT NULL,
        tipo TEXT NOT NULL,
        competencia DATE,
        vencimento DATE NOT NULL,
        responsavel_id INTEGER,
        observacao TEXT,
        status TEXT NOT NULL DEFAULT 'nao_iniciada',
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id),
        FOREIGN KEY (responsavel_id) REFERENCES users(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    // TASKS - Tarefas internas
    db.run(`
      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        company_id INTEGER,
        titulo TEXT NOT NULL,
        descricao TEXT,
        responsavel_id INTEGER,
        prazo DATE,
        prioridade TEXT NOT NULL DEFAULT 'media',
        status TEXT NOT NULL DEFAULT 'pendente',
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id),
        FOREIGN KEY (responsavel_id) REFERENCES users(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    // TICKETS - Atendimento
    db.run(`
      CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        company_id INTEGER NOT NULL,
        categoria TEXT NOT NULL,
        assunto TEXT NOT NULL,
        descricao TEXT,
        status TEXT NOT NULL DEFAULT 'aberto',
        created_by INTEGER,
        assigned_to INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id),
        FOREIGN KEY (created_by) REFERENCES users(id),
        FOREIGN KEY (assigned_to) REFERENCES users(id)
      )
    `);

    // TICKET_MESSAGES - Mensagens de atendimento
    db.run(`
      CREATE TABLE IF NOT EXISTS ticket_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        ticket_id INTEGER NOT NULL,
        from_user_id INTEGER NOT NULL,
        mensagem TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (ticket_id) REFERENCES tickets(id),
        FOREIGN KEY (from_user_id) REFERENCES users(id)
      )
    `);

    // NOTIFICATIONS - Notificações
    db.run(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        uuid TEXT UNIQUE NOT NULL,
        user_id INTEGER,
        company_id INTEGER,
        tipo TEXT NOT NULL,
        titulo TEXT NOT NULL,
        descricao TEXT,
        lido BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (company_id) REFERENCES companies(id)
      )
    `);

    // AUDIT_LOGS - Auditoria
    db.run(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        company_id INTEGER,
        acao TEXT NOT NULL,
        tabela TEXT NOT NULL,
        registro_id TEXT,
        valor_anterior TEXT,
        valor_novo TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (company_id) REFERENCES companies(id)
      )
    `);

    console.log('✓ Banco de dados inicializado com sucesso');
  });
}

// Exportar funções
const dbAsync = {
  run: (sql, params = []) => new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  }),

  get: (sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  }),

  all: (sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  })
};

// Executar inicialização
initializeDatabase();

module.exports = { db, dbAsync };
