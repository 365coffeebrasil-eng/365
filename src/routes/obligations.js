const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { dbAsync } = require('../db');
const { authMiddleware, roleMiddleware } = require('../middleware/auth');

const router = express.Router();

// Middleware: apenas admin/fiscal pode gerenciar obrigações
const obligationOnly = roleMiddleware('administrador', 'fiscal');

// LISTAR obrigações
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { companyId, status, tipo, page = 1, limit = 20 } = req.query;

    let sql = 'SELECT * FROM obligations WHERE 1=1';
    const params = [];

    if (companyId) {
      sql += ' AND company_id = ?';
      params.push(companyId);
    }

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }

    if (tipo) {
      sql += ' AND tipo = ?';
      params.push(tipo);
    }

    sql += ' ORDER BY vencimento ASC LIMIT ? OFFSET ?';
    params.push(limit, (page - 1) * limit);

    const obligations = await dbAsync.all(sql, params);
    const totalRes = await dbAsync.get('SELECT COUNT(*) as count FROM obligations WHERE 1=1' + (companyId ? ' AND company_id = ?' : ''), companyId ? [companyId] : []);

    res.json({
      ok: true,
      total: totalRes.count,
      page: parseInt(page),
      obligations
    });
  } catch (err) {
    console.error('Erro ao listar obrigações:', err);
    res.status(500).json({ error: 'Erro ao listar obrigações' });
  }
});

// CRIAR obrigação
router.post('/', authMiddleware, obligationOnly, async (req, res) => {
  try {
    const { company_id, tipo, competencia, vencimento, responsavel_id, observacao } = req.body;

    if (!company_id || !tipo || !vencimento) {
      return res.status(400).json({ error: 'company_id, tipo e vencimento são obrigatórios' });
    }

    // Verificar se empresa existe
    const company = await dbAsync.get('SELECT id FROM companies WHERE id = ?', [company_id]);
    if (!company) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    const uuid = uuidv4();

    // Determinar status baseado na data
    const today = new Date();
    const dueDate = new Date(vencimento);
    let status = 'nao_iniciada';
    if (dueDate < today) {
      status = 'atrasada';
    }

    const result = await dbAsync.run(
      `INSERT INTO obligations (uuid, company_id, tipo, competencia, vencimento, responsavel_id, observacao, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid, company_id, tipo, competencia || null, vencimento, responsavel_id || null, observacao || null, status, req.user.userId]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, company_id, 'criar', 'obligations', uuid, JSON.stringify({ tipo, vencimento })]
    );

    res.status(201).json({
      ok: true,
      message: 'Obrigação criada com sucesso',
      id: result.id,
      uuid
    });
  } catch (err) {
    console.error('Erro ao criar obrigação:', err);
    res.status(500).json({ error: 'Erro ao criar obrigação' });
  }
});

// EDITAR obrigação
router.put('/:id', authMiddleware, obligationOnly, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const obligation = await dbAsync.get('SELECT * FROM obligations WHERE uuid = ?', [id]);
    if (!obligation) {
      return res.status(404).json({ error: 'Obrigação não encontrada' });
    }

    const updateFields = [];
    const values = [];
    const allowedFields = ['tipo', 'competencia', 'vencimento', 'responsavel_id', 'observacao'];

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
      `UPDATE obligations SET ${updateFields.join(', ')} WHERE uuid = ?`,
      values
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, obligation.company_id, 'editar', 'obligations', id, JSON.stringify(obligation), JSON.stringify(updates)]
    );

    res.json({ ok: true, message: 'Obrigação atualizada com sucesso' });
  } catch (err) {
    console.error('Erro ao editar obrigação:', err);
    res.status(500).json({ error: 'Erro ao editar obrigação' });
  }
});

// MARCAR como concluída
router.patch('/:id/complete', authMiddleware, obligationOnly, async (req, res) => {
  try {
    const { id } = req.params;

    const obligation = await dbAsync.get('SELECT * FROM obligations WHERE uuid = ?', [id]);
    if (!obligation) {
      return res.status(404).json({ error: 'Obrigação não encontrada' });
    }

    await dbAsync.run(
      'UPDATE obligations SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['concluida', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, obligation.company_id, 'concluir', 'obligations', id, obligation.status, 'concluida']
    );

    res.json({ ok: true, message: 'Obrigação concluída' });
  } catch (err) {
    console.error('Erro ao concluir obrigação:', err);
    res.status(500).json({ error: 'Erro ao concluir obrigação' });
  }
});

// REABRIR obrigação
router.patch('/:id/reopen', authMiddleware, obligationOnly, async (req, res) => {
  try {
    const { id } = req.params;

    const obligation = await dbAsync.get('SELECT * FROM obligations WHERE uuid = ?', [id]);
    if (!obligation) {
      return res.status(404).json({ error: 'Obrigação não encontrada' });
    }

    await dbAsync.run(
      'UPDATE obligations SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['em_andamento', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, obligation.company_id, 'reabrir', 'obligations', id, obligation.status, 'em_andamento']
    );

    res.json({ ok: true, message: 'Obrigação reaberla' });
  } catch (err) {
    console.error('Erro ao reabrir obrigação:', err);
    res.status(500).json({ error: 'Erro ao reabrir obrigação' });
  }
});

module.exports = router;
