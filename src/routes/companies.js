const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { dbAsync } = require('../db');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');

const router = express.Router();

// Middleware: apenas admin/financeiro/fiscal pode gerenciar clientes
const adminOnly = roleMiddleware('administrador', 'fiscal', 'financeiro');

// LISTAR clientes com filtros
router.get('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { status = 'ativo', search = '' } = req.query;

    let sql = 'SELECT * FROM companies WHERE status = ?';
    const params = [status];

    if (search) {
      sql += ' AND (razao_social LIKE ? OR cnpj LIKE ? OR nome_fantasia LIKE ?)';
      const searchTerm = `%${search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    sql += ' ORDER BY razao_social ASC';

    const companies = await dbAsync.all(sql, params);

    res.json({ ok: true, total: companies.length, companies });
  } catch (err) {
    console.error('Erro ao listar clientes:', err);
    res.status(500).json({ error: 'Erro ao listar clientes' });
  }
});

// OBTER cliente específico
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const company = await dbAsync.get('SELECT * FROM companies WHERE uuid = ?', [id]);

    if (!company) {
      return res.status(404).json({ error: 'Cliente não encontrado' });
    }

    res.json({ ok: true, company });
  } catch (err) {
    console.error('Erro ao buscar cliente:', err);
    res.status(500).json({ error: 'Erro ao buscar cliente' });
  }
});

// CRIAR novo cliente
router.post('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const {
      razao_social,
      nome_fantasia,
      cnpj,
      regime,
      endereco,
      cidade,
      estado,
      cep,
      email,
      telefone,
      responsavel,
      observacoes
    } = req.body;

    // Validações obrigatórias
    if (!razao_social || !cnpj) {
      return res.status(400).json({ error: 'Razão social e CNPJ são obrigatórios' });
    }

    // Verificar CNPJ duplicado (entre ativos)
    const existing = await dbAsync.get(
      'SELECT id FROM companies WHERE cnpj = ? AND status = ?',
      [cnpj, 'ativo']
    );

    if (existing) {
      return res.status(400).json({ error: 'CNPJ já cadastrado' });
    }

    const uuid = uuidv4();

    const result = await dbAsync.run(
      `INSERT INTO companies (uuid, razao_social, nome_fantasia, cnpj, regime, endereco, cidade, estado, cep, email, telefone, responsavel, observacoes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid, razao_social, nome_fantasia || null, cnpj, regime || null, endereco || null, cidade || null, estado || null, cep || null, email || null, telefone || null, responsavel || null, observacoes || null]
    );

    // Registrar na auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?)',
      [req.user.userId, 'criar', 'companies', uuid, JSON.stringify({ razao_social, cnpj })]
    );

    res.status(201).json({
      ok: true,
      message: 'Cliente criado com sucesso',
      company: {
        id: result.id,
        uuid,
        razao_social,
        cnpj,
        status: 'ativo'
      }
    });
  } catch (err) {
    console.error('Erro ao criar cliente:', err);
    res.status(500).json({ error: 'Erro ao criar cliente' });
  }
});

// EDITAR cliente
router.put('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { razao_social, nome_fantasia, regime, endereco, cidade, estado, cep, email, telefone, responsavel, observacoes } = req.body;

    const company = await dbAsync.get('SELECT * FROM companies WHERE uuid = ?', [id]);
    if (!company) {
      return res.status(404).json({ error: 'Cliente não encontrado' });
    }

    // Construir UPDATE dinâmico
    const updates = [];
    const values = [];

    if (razao_social !== undefined) { updates.push('razao_social = ?'); values.push(razao_social); }
    if (nome_fantasia !== undefined) { updates.push('nome_fantasia = ?'); values.push(nome_fantasia); }
    if (regime !== undefined) { updates.push('regime = ?'); values.push(regime); }
    if (endereco !== undefined) { updates.push('endereco = ?'); values.push(endereco); }
    if (cidade !== undefined) { updates.push('cidade = ?'); values.push(cidade); }
    if (estado !== undefined) { updates.push('estado = ?'); values.push(estado); }
    if (cep !== undefined) { updates.push('cep = ?'); values.push(cep); }
    if (email !== undefined) { updates.push('email = ?'); values.push(email); }
    if (telefone !== undefined) { updates.push('telefone = ?'); values.push(telefone); }
    if (responsavel !== undefined) { updates.push('responsavel = ?'); values.push(responsavel); }
    if (observacoes !== undefined) { updates.push('observacoes = ?'); values.push(observacoes); }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Nenhum campo para atualizar' });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    await dbAsync.run(
      `UPDATE companies SET ${updates.join(', ')} WHERE uuid = ?`,
      values
    );

    // Registrar na auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, 'editar', 'companies', id, JSON.stringify(company), JSON.stringify(req.body)]
    );

    res.json({ ok: true, message: 'Cliente atualizado com sucesso' });
  } catch (err) {
    console.error('Erro ao editar cliente:', err);
    res.status(500).json({ error: 'Erro ao editar cliente' });
  }
});

// ATIVAR/INATIVAR cliente
router.patch('/:id/status', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['ativo', 'inativo'].includes(status)) {
      return res.status(400).json({ error: 'Status inválido' });
    }

    const company = await dbAsync.get('SELECT status FROM companies WHERE uuid = ?', [id]);
    if (!company) {
      return res.status(404).json({ error: 'Cliente não encontrado' });
    }

    await dbAsync.run('UPDATE companies SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?', [status, id]);

    // Registrar na auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, 'mudar_status', 'companies', id, company.status, status]
    );

    res.json({ ok: true, message: `Cliente ${status === 'ativo' ? 'ativado' : 'inativado'} com sucesso` });
  } catch (err) {
    console.error('Erro ao mudar status:', err);
    res.status(500).json({ error: 'Erro ao mudar status' });
  }
});

module.exports = router;
