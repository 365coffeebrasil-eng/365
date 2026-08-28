const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { dbAsync } = require('../db');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');

const router = express.Router();

// Middleware: apenas admin/financeiro pode gerenciar financeiro
const financeOnly = roleMiddleware('administrador', 'financeiro');

// ═══════════════════════════════════════════════════════════════
// CONTAS A PAGAR
// ═══════════════════════════════════════════════════════════════

// LISTAR contas a pagar com filtros
router.get('/payable', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { companyId, status = 'a_vencer', page = 1, limit = 20 } = req.query;

    let sql = 'SELECT * FROM accounts_payable WHERE 1=1';
    const params = [];

    if (companyId) {
      sql += ' AND company_id = ?';
      params.push(companyId);
    }

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }

    sql += ' ORDER BY vencimento ASC LIMIT ? OFFSET ?';
    params.push(limit, (page - 1) * limit);

    const accounts = await dbAsync.all(sql, params);
    const totalRes = await dbAsync.get('SELECT COUNT(*) as count FROM accounts_payable WHERE 1=1' + (companyId ? ' AND company_id = ?' : ''), companyId ? [companyId] : []);

    res.json({
      ok: true,
      total: totalRes.count,
      page: parseInt(page),
      accounts
    });
  } catch (err) {
    console.error('Erro ao listar contas a pagar:', err);
    res.status(500).json({ error: 'Erro ao listar contas a pagar' });
  }
});

// CRIAR conta a pagar
router.post('/payable', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { company_id, fornecedor, cpf_cnpj, descricao, category_id, competencia, emissao, vencimento, valor, forma_pagamento, observacao } = req.body;

    if (!company_id || !descricao || !vencimento || !valor) {
      return res.status(400).json({ error: 'Campos obrigatórios: company_id, descricao, vencimento, valor' });
    }

    // Verificar se empresa existe
    const company = await dbAsync.get('SELECT id FROM companies WHERE id = ?', [company_id]);
    if (!company) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    const uuid = uuidv4();

    // Determinar status baseado na data de vencimento
    const today = new Date();
    const dueDate = new Date(vencimento);
    const status = dueDate > today ? 'a_vencer' : 'vencida';

    const result = await dbAsync.run(
      `INSERT INTO accounts_payable (uuid, company_id, fornecedor, cpf_cnpj, descricao, category_id, competencia, emissao, vencimento, valor, forma_pagamento, observacao, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid, company_id, fornecedor || null, cpf_cnpj || null, descricao, category_id || null, competencia || null, emissao || null, vencimento, valor, forma_pagamento || null, observacao || null, status, req.user.userId]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, company_id, 'criar', 'accounts_payable', uuid, JSON.stringify({ descricao, valor, vencimento })]
    );

    res.status(201).json({
      ok: true,
      message: 'Conta a pagar criada com sucesso',
      id: result.id,
      uuid
    });
  } catch (err) {
    console.error('Erro ao criar conta a pagar:', err);
    res.status(500).json({ error: 'Erro ao criar conta a pagar' });
  }
});

// EDITAR conta a pagar
router.put('/payable/:id', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const account = await dbAsync.get('SELECT * FROM accounts_payable WHERE uuid = ?', [id]);
    if (!account) {
      return res.status(404).json({ error: 'Conta não encontrada' });
    }

    // Construir UPDATE dinâmico
    const updateFields = [];
    const values = [];

    const allowedFields = ['fornecedor', 'cpf_cnpj', 'descricao', 'category_id', 'competencia', 'emissao', 'vencimento', 'valor', 'forma_pagamento', 'observacao'];

    allowedFields.forEach(field => {
      if (updates[field] !== undefined) {
        updateFields.push(`${field} = ?`);
        values.push(updates[field]);
      }
    });

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'Nenhum campo para atualizar' });
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    await dbAsync.run(
      `UPDATE accounts_payable SET ${updateFields.join(', ')} WHERE uuid = ?`,
      values
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, account.company_id, 'editar', 'accounts_payable', id, JSON.stringify(account), JSON.stringify(updates)]
    );

    res.json({ ok: true, message: 'Conta atualizada com sucesso' });
  } catch (err) {
    console.error('Erro ao editar conta a pagar:', err);
    res.status(500).json({ error: 'Erro ao editar conta' });
  }
});

// MARCAR como paga
router.patch('/payable/:id/mark-paid', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { data_pagamento } = req.body;

    const account = await dbAsync.get('SELECT * FROM accounts_payable WHERE uuid = ?', [id]);
    if (!account) {
      return res.status(404).json({ error: 'Conta não encontrada' });
    }

    const payDate = data_pagamento || new Date().toISOString().split('T')[0];

    await dbAsync.run(
      'UPDATE accounts_payable SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['paga', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, account.company_id, 'marcar_paga', 'accounts_payable', id, account.status, 'paga']
    );

    res.json({ ok: true, message: 'Conta marcada como paga' });
  } catch (err) {
    console.error('Erro ao marcar como paga:', err);
    res.status(500).json({ error: 'Erro ao marcar como paga' });
  }
});

// ═══════════════════════════════════════════════════════════════
// CONTAS A RECEBER
// ═══════════════════════════════════════════════════════════════

// LISTAR contas a receber
router.get('/receivable', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { companyId, status = 'a_receber', page = 1, limit = 20 } = req.query;

    let sql = 'SELECT * FROM accounts_receivable WHERE 1=1';
    const params = [];

    if (companyId) {
      sql += ' AND company_id = ?';
      params.push(companyId);
    }

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }

    sql += ' ORDER BY vencimento ASC LIMIT ? OFFSET ?';
    params.push(limit, (page - 1) * limit);

    const accounts = await dbAsync.all(sql, params);
    const totalRes = await dbAsync.get('SELECT COUNT(*) as count FROM accounts_receivable WHERE 1=1' + (companyId ? ' AND company_id = ?' : ''), companyId ? [companyId] : []);

    res.json({
      ok: true,
      total: totalRes.count,
      page: parseInt(page),
      accounts
    });
  } catch (err) {
    console.error('Erro ao listar contas a receber:', err);
    res.status(500).json({ error: 'Erro ao listar contas a receber' });
  }
});

// CRIAR conta a receber
router.post('/receivable', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { company_id, pagador, cpf_cnpj, descricao, category_id, competencia, emissao, vencimento, valor, forma_recebimento, observacao } = req.body;

    if (!company_id || !descricao || !vencimento || !valor) {
      return res.status(400).json({ error: 'Campos obrigatórios: company_id, descricao, vencimento, valor' });
    }

    // Verificar se empresa existe
    const company = await dbAsync.get('SELECT id FROM companies WHERE id = ?', [company_id]);
    if (!company) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    const uuid = uuidv4();

    // Determinar status baseado na data de vencimento
    const today = new Date();
    const dueDate = new Date(vencimento);
    const status = dueDate > today ? 'a_receber' : 'atrasada';

    const result = await dbAsync.run(
      `INSERT INTO accounts_receivable (uuid, company_id, pagador, cpf_cnpj, descricao, category_id, competencia, emissao, vencimento, valor, forma_recebimento, observacao, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid, company_id, pagador || null, cpf_cnpj || null, descricao, category_id || null, competencia || null, emissao || null, vencimento, valor, forma_recebimento || null, observacao || null, status, req.user.userId]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, company_id, 'criar', 'accounts_receivable', uuid, JSON.stringify({ descricao, valor, vencimento })]
    );

    res.status(201).json({
      ok: true,
      message: 'Conta a receber criada com sucesso',
      id: result.id,
      uuid
    });
  } catch (err) {
    console.error('Erro ao criar conta a receber:', err);
    res.status(500).json({ error: 'Erro ao criar conta a receber' });
  }
});

// MARCAR como recebida
router.patch('/receivable/:id/mark-received', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { id } = req.params;

    const account = await dbAsync.get('SELECT * FROM accounts_receivable WHERE uuid = ?', [id]);
    if (!account) {
      return res.status(404).json({ error: 'Conta não encontrada' });
    }

    await dbAsync.run(
      'UPDATE accounts_receivable SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['recebida', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, account.company_id, 'marcar_recebida', 'accounts_receivable', id, account.status, 'recebida']
    );

    res.json({ ok: true, message: 'Conta marcada como recebida' });
  } catch (err) {
    console.error('Erro ao marcar como recebida:', err);
    res.status(500).json({ error: 'Erro ao marcar como recebida' });
  }
});

// ═══════════════════════════════════════════════════════════════
// FLUXO DE CAIXA
// ═══════════════════════════════════════════════════════════════

router.get('/cash-flow', authMiddleware, financeOnly, async (req, res) => {
  try {
    const { companyId, startDate, endDate } = req.query;

    let whereClause = 'WHERE 1=1';
    const params = [];

    if (companyId) {
      whereClause += ' AND company_id = ?';
      params.push(companyId);
    }

    if (startDate) {
      whereClause += ' AND vencimento >= ?';
      params.push(startDate);
    }

    if (endDate) {
      whereClause += ' AND vencimento <= ?';
      params.push(endDate);
    }

    // Contas a pagar
    const payable = await dbAsync.all(`SELECT SUM(valor) as total FROM accounts_payable ${whereClause}`, params);

    // Contas a receber
    const receivable = await dbAsync.all(`SELECT SUM(valor) as total FROM accounts_receivable ${whereClause}`, params);

    // Contas pagas
    const paid = await dbAsync.all(`SELECT SUM(valor) as total FROM accounts_payable WHERE status = 'paga' ${companyId ? 'AND company_id = ?' : ''}`, companyId ? [companyId] : []);

    // Contas recebidas
    const received = await dbAsync.all(`SELECT SUM(valor) as total FROM accounts_receivable WHERE status = 'recebida' ${companyId ? 'AND company_id = ?' : ''}`, companyId ? [companyId] : []);

    res.json({
      ok: true,
      contas_pagar: payable[0]?.total || 0,
      contas_receber: receivable[0]?.total || 0,
      pago: paid[0]?.total || 0,
      recebido: received[0]?.total || 0,
      saldo: (receivable[0]?.total || 0) - (payable[0]?.total || 0)
    });
  } catch (err) {
    console.error('Erro ao calcular fluxo de caixa:', err);
    res.status(500).json({ error: 'Erro ao calcular fluxo de caixa' });
  }
});

module.exports = router;
