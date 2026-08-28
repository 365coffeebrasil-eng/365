const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { dbAsync } = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// LISTAR tarefas
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { companyId, status = 'pendente', responsavelId, page = 1, limit = 20 } = req.query;

    let sql = 'SELECT * FROM tasks WHERE 1=1';
    const params = [];

    if (companyId) {
      sql += ' AND company_id = ?';
      params.push(companyId);
    }

    if (status) {
      sql += ' AND status = ?';
      params.push(status);
    }

    if (responsavelId) {
      sql += ' AND responsavel_id = ?';
      params.push(responsavelId);
    }

    sql += ' ORDER BY prazo ASC LIMIT ? OFFSET ?';
    params.push(limit, (page - 1) * limit);

    const tasks = await dbAsync.all(sql, params);
    const totalRes = await dbAsync.get('SELECT COUNT(*) as count FROM tasks WHERE 1=1' + (companyId ? ' AND company_id = ?' : ''), companyId ? [companyId] : []);

    res.json({
      ok: true,
      total: totalRes.count,
      page: parseInt(page),
      tasks
    });
  } catch (err) {
    console.error('Erro ao listar tarefas:', err);
    res.status(500).json({ error: 'Erro ao listar tarefas' });
  }
});

// CRIAR tarefa
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { company_id, titulo, descricao, responsavel_id, prazo, prioridade = 'media' } = req.body;

    if (!titulo) {
      return res.status(400).json({ error: 'Título é obrigatório' });
    }

    const uuid = uuidv4();

    const result = await dbAsync.run(
      `INSERT INTO tasks (uuid, company_id, titulo, descricao, responsavel_id, prazo, prioridade, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid, company_id || null, titulo, descricao || null, responsavel_id || null, prazo || null, prioridade, req.user.userId]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, company_id || null, 'criar', 'tasks', uuid, JSON.stringify({ titulo, prioridade })]
    );

    res.status(201).json({
      ok: true,
      message: 'Tarefa criada com sucesso',
      id: result.id,
      uuid
    });
  } catch (err) {
    console.error('Erro ao criar tarefa:', err);
    res.status(500).json({ error: 'Erro ao criar tarefa' });
  }
});

// EDITAR tarefa
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const task = await dbAsync.get('SELECT * FROM tasks WHERE uuid = ?', [id]);
    if (!task) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    const updateFields = [];
    const values = [];
    const allowedFields = ['titulo', 'descricao', 'responsavel_id', 'prazo', 'prioridade', 'status'];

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
      `UPDATE tasks SET ${updateFields.join(', ')} WHERE uuid = ?`,
      values
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, task.company_id, 'editar', 'tasks', id, JSON.stringify(task), JSON.stringify(updates)]
    );

    res.json({ ok: true, message: 'Tarefa atualizada com sucesso' });
  } catch (err) {
    console.error('Erro ao editar tarefa:', err);
    res.status(500).json({ error: 'Erro ao editar tarefa' });
  }
});

// MARCAR como concluída
router.patch('/:id/complete', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const task = await dbAsync.get('SELECT * FROM tasks WHERE uuid = ?', [id]);
    if (!task) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    await dbAsync.run(
      'UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['concluida', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, task.company_id, 'concluir', 'tasks', id, task.status, 'concluida']
    );

    res.json({ ok: true, message: 'Tarefa concluída' });
  } catch (err) {
    console.error('Erro ao concluir tarefa:', err);
    res.status(500).json({ error: 'Erro ao concluir tarefa' });
  }
});

// REABRIR tarefa
router.patch('/:id/reopen', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const task = await dbAsync.get('SELECT * FROM tasks WHERE uuid = ?', [id]);
    if (!task) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    await dbAsync.run(
      'UPDATE tasks SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['pendente', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, task.company_id, 'reabrir', 'tasks', id, task.status, 'pendente']
    );

    res.json({ ok: true, message: 'Tarefa reaberla' });
  } catch (err) {
    console.error('Erro ao reabrir tarefa:', err);
    res.status(500).json({ error: 'Erro ao reabrir tarefa' });
  }
});

// DELETAR tarefa
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const task = await dbAsync.get('SELECT * FROM tasks WHERE uuid = ?', [id]);
    if (!task) {
      return res.status(404).json({ error: 'Tarefa não encontrada' });
    }

    await dbAsync.run('DELETE FROM tasks WHERE uuid = ?', [id]);

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id) VALUES (?, ?, ?, ?, ?)',
      [req.user.userId, task.company_id, 'deletar', 'tasks', id]
    );

    res.json({ ok: true, message: 'Tarefa deletada' });
  } catch (err) {
    console.error('Erro ao deletar tarefa:', err);
    res.status(500).json({ error: 'Erro ao deletar tarefa' });
  }
});

module.exports = router;
