require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// Importar banco de dados
const { db, dbAsync } = require('./src/db');

// Importar rotas
const authRoutes = require('./src/routes/auth');
const companiesRoutes = require('./src/routes/companies');
const financialRoutes = require('./src/routes/financial');
const tasksRoutes = require('./src/routes/tasks');
const ticketsRoutes = require('./src/routes/tickets');
const dashboardRoutes = require('./src/routes/dashboard');
const documentsRoutes = require('./src/routes/documents');
const obligationsRoutes = require('./src/routes/obligations');
const invoicesRoutes = require('./src/routes/invoices');

// Middleware
const { authMiddleware } = require('./src/middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;

// ═══════════════════════════════════════════════════════════════
// MIDDLEWARE
// ═══════════════════════════════════════════════════════════════

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(cors());

// ═══════════════════════════════════════════════════════════════
// ROTAS
// ═══════════════════════════════════════════════════════════════

// Autenticação
app.use('/api/auth', authRoutes);

// Clientes
app.use('/api/companies', companiesRoutes);

// Financeiro
app.use('/api/financial', financialRoutes);

// Tarefas
app.use('/api/tasks', tasksRoutes);

// Atendimento
app.use('/api/tickets', ticketsRoutes);

// Dashboard
app.use('/api/dashboard', dashboardRoutes);

// Documentos
app.use('/api/documents', documentsRoutes);

// Obrigações
app.use('/api/obligations', obligationsRoutes);

// Notas Fiscais
app.use('/api/invoices', invoicesRoutes);

// ═══════════════════════════════════════════════════════════════
// STATUS ENDPOINT
// ═══════════════════════════════════════════════════════════════

app.get('/api/status', (req, res) => {
  res.json({
    ok: true,
    version: '2.0.0',
    name: 'Tom Knauf - Plataforma Operacional',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// ═══════════════════════════════════════════════════════════════
// PÁGINA INICIAL
// ═══════════════════════════════════════════════════════════════

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ═══════════════════════════════════════════════════════════════
// TRATAMENTO DE ERROS
// ═══════════════════════════════════════════════════════════════

app.use((err, req, res, next) => {
  console.error('Erro:', err);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

// ═══════════════════════════════════════════════════════════════
// INICIALIZAÇÃO DO SERVIDOR
// ═══════════════════════════════════════════════════════════════

app.listen(PORT, () => {
  console.log(`\n╔════════════════════════════════════════════════╗`);
  console.log(`║ TOM KNAUF - PLATAFORMA OPERACIONAL             ║`);
  console.log(`║ Versão 2.0.0                                   ║`);
  console.log(`║                                                ║`);
  console.log(`║ 🚀 Servidor rodando em: http://localhost:${PORT} ║`);
  console.log(`╚════════════════════════════════════════════════╝\n`);

  // Criar admin padrão se não existir
  createDefaultAdmin();
});

// ═══════════════════════════════════════════════════════════════
// FUNÇÃO: Criar admin padrão
// ═══════════════════════════════════════════════════════════════

async function createDefaultAdmin() {
  try {
    const { hashPassword } = require('./src/utils/auth');
    const { v4: uuidv4 } = require('uuid');

    const adminEmail = 'admin@tomknauf.com.br';
    const existing = await dbAsync.get('SELECT id FROM users WHERE email = ?', [adminEmail]);

    if (!existing) {
      const passwordHash = await hashPassword('admin@123');
      const uuid = uuidv4();

      await dbAsync.run(
        'INSERT INTO users (uuid, email, password_hash, full_name, role, status) VALUES (?, ?, ?, ?, ?, ?)',
        [uuid, adminEmail, passwordHash, 'Administrador', 'administrador', 'ativo']
      );

      console.log('✓ Usuário admin padrão criado');
      console.log('  Email: admin@tomknauf.com.br');
      console.log('  Senha: admin@123');
      console.log('  ⚠️  Mude a senha após o primeiro login!\n');
    }
  } catch (err) {
    console.error('Erro ao criar admin padrão:', err.message);
  }
}
