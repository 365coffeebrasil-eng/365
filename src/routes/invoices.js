const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { dbAsync } = require('../db');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');

const router = express.Router();

// Middleware: apenas admin/fiscal pode gerenciar notas
const fiscalOnly = roleMiddleware('administrador', 'fiscal');

// LISTAR notas fiscais
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { companyId, status, page = 1, limit = 20 } = req.query;

    let sql = 'SELECT * FROM invoices WHERE 1=1';
    const params = [];

    if (companyId) {
      sql += ' AND company_id = ?';
      params.push(companyId);
    }

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }

    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, (page - 1) * limit);

    const invoices = await dbAsync.all(sql, params);
    const totalRes = await dbAsync.get('SELECT COUNT(*) as count FROM invoices WHERE 1=1' + (companyId ? ' AND company_id = ?' : ''), companyId ? [companyId] : []);

    res.json({
      ok: true,
      total: totalRes.count,
      page: parseInt(page),
      invoices
    });
  } catch (err) {
    console.error('Erro ao listar notas:', err);
    res.status(500).json({ error: 'Erro ao listar notas fiscais' });
  }
});

// OBTER nota específica
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const invoice = await dbAsync.get('SELECT * FROM invoices WHERE uuid = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ error: 'Nota não encontrada' });
    }

    res.json({ ok: true, invoice });
  } catch (err) {
    console.error('Erro ao buscar nota:', err);
    res.status(500).json({ error: 'Erro ao buscar nota' });
  }
});

// CRIAR/SOLICITAR nota (cliente ou admin)
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      company_id,
      tomador,
      cpf_cnpj,
      endereco,
      cidade,
      estado,
      email,
      servico,
      codigo,
      descricao,
      quantidade,
      valor_unitario,
      valor_total,
      competencia,
      iss,
      retencoes,
      observacoes
    } = req.body;

    if (!company_id || !descricao || !valor_total) {
      return res.status(400).json({ error: 'company_id, descricao e valor_total são obrigatórios' });
    }

    // Verificar se empresa existe
    const company = await dbAsync.get('SELECT id FROM companies WHERE id = ?', [company_id]);
    if (!company) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    const uuid = uuidv4();

    // Status inicial: solicitada
    const result = await dbAsync.run(
      `INSERT INTO invoices (uuid, company_id, tomador, cpf_cnpj, endereco, cidade, estado, email, servico, codigo, descricao, quantidade, valor_unitario, valor_total, competencia, iss, retencoes, observacoes, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid, company_id, tomador || null, cpf_cnpj || null, endereco || null, cidade || null, estado || null, email || null, servico || null, codigo || null, descricao, quantidade || null, valor_unitario || null, valor_total, competencia || null, iss || null, retencoes || null, observacoes || null, 'solicitada', req.user.userId]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, company_id, 'criar', 'invoices', uuid, JSON.stringify({ descricao, valor_total })]
    );

    res.status(201).json({
      ok: true,
      message: 'Nota fiscal solicitada com sucesso',
      id: result.id,
      uuid,
      status: 'solicitada'
    });
  } catch (err) {
    console.error('Erro ao criar nota:', err);
    res.status(500).json({ error: 'Erro ao criar nota fiscal' });
  }
});

// ATUALIZAR status da nota (workflow: solicitada → análise → aprovada → emitida)
router.patch('/:id/status', authMiddleware, fiscalOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const { status, numero, serie, nota_pdf, nota_xml, motivo_rejeicao } = req.body;

    const validStatuses = ['solicitada', 'em_analise', 'correcao_solicitada', 'aprovada', 'emitida', 'cancelada'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Status inválido' });
    }

    const invoice = await dbAsync.get('SELECT * FROM invoices WHERE uuid = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ error: 'Nota não encontrada' });
    }

    const updateFields = [];
    const values = [];

    updateFields.push('status = ?');
    values.push(status);

    if (numero) {
      updateFields.push('numero = ?');
      values.push(numero);
    }

    if (serie) {
      updateFields.push('serie = ?');
      values.push(serie);
    }

    if (nota_pdf) {
      updateFields.push('nota_pdf = ?');
      values.push(nota_pdf);
    }

    if (nota_xml) {
      updateFields.push('nota_xml = ?');
      values.push(nota_xml);
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    await dbAsync.run(
      `UPDATE invoices SET ${updateFields.join(', ')} WHERE uuid = ?`,
      values
    );

    // Se foi aprovada e tem numero, marcar como emitida
    if (status === 'aprovada' && numero) {
      await dbAsync.run(
        'UPDATE invoices SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
        ['emitida', id]
      );
    }

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, invoice.company_id, 'mudar_status_nota', 'invoices', id, invoice.status, status]
    );

    res.json({ ok: true, message: `Nota marcada como ${status}` });
  } catch (err) {
    console.error('Erro ao atualizar status:', err);
    res.status(500).json({ error: 'Erro ao atualizar status' });
  }
});

// EDITAR nota (apenas se está em estado editável)
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const invoice = await dbAsync.get('SELECT * FROM invoices WHERE uuid = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ error: 'Nota não encontrada' });
    }

    // Só permitir edição em estados iniciais
    if (!['solicitada', 'correcao_solicitada'].includes(invoice.status)) {
      return res.status(400).json({ error: 'Nota não pode ser editada neste status' });
    }

    const updateFields = [];
    const values = [];
    const allowedFields = ['tomador', 'cpf_cnpj', 'endereco', 'cidade', 'estado', 'email', 'servico', 'codigo', 'descricao', 'quantidade', 'valor_unitario', 'valor_total', 'competencia', 'iss', 'retencoes', 'observacoes'];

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
      `UPDATE invoices SET ${updateFields.join(', ')} WHERE uuid = ?`,
      values
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, invoice.company_id, 'editar', 'invoices', id, JSON.stringify(invoice), JSON.stringify(updates)]
    );

    res.json({ ok: true, message: 'Nota atualizada com sucesso' });
  } catch (err) {
    console.error('Erro ao editar nota:', err);
    res.status(500).json({ error: 'Erro ao editar nota' });
  }
});

// CANCELAR nota
router.patch('/:id/cancel', authMiddleware, fiscalOnly, async (req, res) => {
  try {
    const { id } = req.params;

    const invoice = await dbAsync.get('SELECT * FROM invoices WHERE uuid = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ error: 'Nota não encontrada' });
    }

    if (invoice.status === 'cancelada') {
      return res.status(400).json({ error: 'Nota já foi cancelada' });
    }

    await dbAsync.run(
      'UPDATE invoices SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['cancelada', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, invoice.company_id, 'cancelar', 'invoices', id, invoice.status, 'cancelada']
    );

    res.json({ ok: true, message: 'Nota cancelada com sucesso' });
  } catch (err) {
    console.error('Erro ao cancelar nota:', err);
    res.status(500).json({ error: 'Erro ao cancelar nota' });
  }
});

module.exports = router;
