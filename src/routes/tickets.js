const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { dbAsync } = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// LISTAR tickets
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { companyId, status = 'aberto', page = 1, limit = 20 } = req.query;

    let sql = 'SELECT * FROM tickets WHERE 1=1';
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

    const tickets = await dbAsync.all(sql, params);
    const totalRes = await dbAsync.get('SELECT COUNT(*) as count FROM tickets WHERE 1=1' + (companyId ? ' AND company_id = ?' : ''), companyId ? [companyId] : []);

    res.json({
      ok: true,
      total: totalRes.count,
      page: parseInt(page),
      tickets
    });
  } catch (err) {
    console.error('Erro ao listar tickets:', err);
    res.status(500).json({ error: 'Erro ao listar tickets' });
  }
});

// OBTER ticket específico com mensagens
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const ticket = await dbAsync.get('SELECT * FROM tickets WHERE uuid = ?', [id]);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket não encontrado' });
    }

    const messages = await dbAsync.all('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at ASC', [ticket.id]);

    res.json({
      ok: true,
      ticket,
      messages
    });
  } catch (err) {
    console.error('Erro ao buscar ticket:', err);
    res.status(500).json({ error: 'Erro ao buscar ticket' });
  }
});

// CRIAR ticket
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { company_id, categoria, assunto, descricao } = req.body;

    if (!company_id || !categoria || !assunto) {
      return res.status(400).json({ error: 'company_id, categoria e assunto são obrigatórios' });
    }

    // Verificar se empresa existe
    const company = await dbAsync.get('SELECT id FROM companies WHERE id = ?', [company_id]);
    if (!company) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    const uuid = uuidv4();

    const result = await dbAsync.run(
      `INSERT INTO tickets (uuid, company_id, categoria, assunto, descricao, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [uuid, company_id, categoria, assunto, descricao || null, req.user.userId]
    );

    // Criar primeira mensagem
    const msgUuid = uuidv4();
    await dbAsync.run(
      `INSERT INTO ticket_messages (uuid, ticket_id, from_user_id, mensagem)
       VALUES (?, ?, ?, ?)`,
      [msgUuid, result.id, req.user.userId, descricao || assunto]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, company_id, 'criar', 'tickets', uuid, JSON.stringify({ categoria, assunto })]
    );

    res.status(201).json({
      ok: true,
      message: 'Ticket criado com sucesso',
      id: result.id,
      uuid
    });
  } catch (err) {
    console.error('Erro ao criar ticket:', err);
    res.status(500).json({ error: 'Erro ao criar ticket' });
  }
});

// ADICIONAR mensagem
router.post('/:id/messages', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { mensagem } = req.body;

    if (!mensagem) {
      return res.status(400).json({ error: 'Mensagem é obrigatória' });
    }

    const ticket = await dbAsync.get('SELECT id, company_id FROM tickets WHERE uuid = ?', [id]);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket não encontrado' });
    }

    const uuid = uuidv4();

    const result = await dbAsync.run(
      `INSERT INTO ticket_messages (uuid, ticket_id, from_user_id, mensagem)
       VALUES (?, ?, ?, ?)`,
      [uuid, ticket.id, req.user.userId, mensagem]
    );

    // Atualizar status para "em atendimento" se estava aberto
    await dbAsync.run(
      'UPDATE tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      ['em_atendimento', id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, ticket.company_id, 'adicionar_mensagem', 'ticket_messages', uuid, JSON.stringify({ ticket_id: id, tamanho: mensagem.length })]
    );

    res.status(201).json({
      ok: true,
      message: 'Mensagem adicionada com sucesso',
      id: result.id,
      uuid
    });
  } catch (err) {
    console.error('Erro ao adicionar mensagem:', err);
    res.status(500).json({ error: 'Erro ao adicionar mensagem' });
  }
});

// ATUALIZAR status do ticket
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['aberto', 'em_atendimento', 'aguardando_cliente', 'resolvido'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Status inválido' });
    }

    const ticket = await dbAsync.get('SELECT * FROM tickets WHERE uuid = ?', [id]);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket não encontrado' });
    }

    await dbAsync.run(
      'UPDATE tickets SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      [status, id]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, ticket.company_id, 'mudar_status', 'tickets', id, ticket.status, status]
    );

    res.json({ ok: true, message: `Ticket marcado como ${status}` });
  } catch (err) {
    console.error('Erro ao atualizar status:', err);
    res.status(500).json({ error: 'Erro ao atualizar status' });
  }
});

module.exports = router;
