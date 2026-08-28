const express = require('express');
const { dbAsync } = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// DASHBOARD - Dados agregados
router.get('/', authMiddleware, async (req, res) => {
  try {
    // Clientes ativos
    const clients = await dbAsync.get('SELECT COUNT(*) as count FROM companies WHERE status = ?', ['ativo']);

    // Contas a pagar pendentes
    const payable = await dbAsync.get(
      'SELECT COUNT(*) as count, SUM(valor) as total FROM accounts_payable WHERE status IN (?, ?)',
      ['a_vencer', 'vencida']
    );

    // Contas a receber pendentes
    const receivable = await dbAsync.get(
      'SELECT COUNT(*) as count, SUM(valor) as total FROM accounts_receivable WHERE status IN (?, ?)',
      ['a_receber', 'atrasada']
    );

    // Documentos pendentes
    const documents = await dbAsync.get(
      'SELECT COUNT(*) as count FROM documents WHERE status != ?',
      ['processado']
    );

    // Tarefas pendentes
    const tasks = await dbAsync.get(
      'SELECT COUNT(*) as count FROM tasks WHERE status IN (?, ?)',
      ['pendente', 'em_andamento']
    );

    // Tickets abertos
    const tickets = await dbAsync.get(
      'SELECT COUNT(*) as count FROM tickets WHERE status IN (?, ?, ?)',
      ['aberto', 'em_atendimento', 'aguardando_cliente']
    );

    // Obrigações próximas (próximos 30 dias)
    const thirtyDaysLater = new Date();
    thirtyDaysLater.setDate(thirtyDaysLater.getDate() + 30);
    const obligations = await dbAsync.get(
      'SELECT COUNT(*) as count FROM obligations WHERE vencimento <= ? AND status != ?',
      [thirtyDaysLater.toISOString().split('T')[0], 'concluida']
    );

    // Tarefas atrasadas
    const today = new Date().toISOString().split('T')[0];
    const overdueTasks = await dbAsync.get(
      'SELECT COUNT(*) as count FROM tasks WHERE prazo < ? AND status != ?',
      [today, 'concluida']
    );

    // Contas vencidas
    const overduePayable = await dbAsync.get(
      'SELECT COUNT(*) as count, SUM(valor) as total FROM accounts_payable WHERE status = ?',
      ['vencida']
    );

    res.json({
      ok: true,
      resumo: {
        clientes_ativos: clients.count || 0,
        contas_pagar_pendentes: payable.count || 0,
        contas_pagar_valor: payable.total || 0,
        contas_receber_pendentes: receivable.count || 0,
        contas_receber_valor: receivable.total || 0,
        documentos_pendentes: documents.count || 0,
        tarefas_pendentes: tasks.count || 0,
        tickets_abertos: tickets.count || 0,
        obrigacoes_proximas: obligations.count || 0,
        tarefas_atrasadas: overdueTasks.count || 0,
        contas_vencidas: overduePayable.count || 0,
        contas_vencidas_valor: overduePayable.total || 0
      },
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error('Erro ao carregar dashboard:', err);
    res.status(500).json({ error: 'Erro ao carregar dashboard' });
  }
});

// DASHBOARD - Próximos vencimentos
router.get('/upcoming', authMiddleware, async (req, res) => {
  try {
    const limit = req.query.limit || 10;

    // Contas a pagar com vencimento próximo
    const upcomingPayable = await dbAsync.all(
      `SELECT 'conta_pagar' as tipo, id, uuid, descricao as titulo, vencimento, valor, status
       FROM accounts_payable
       WHERE status IN (?, ?)
       ORDER BY vencimento ASC
       LIMIT ?`,
      ['a_vencer', 'vencida', limit]
    );

    // Obrigações com vencimento próximo
    const upcomingObligations = await dbAsync.all(
      `SELECT 'obrigacao' as tipo, id, uuid, tipo as titulo, vencimento, null as valor, status
       FROM obligations
       WHERE status != ?
       ORDER BY vencimento ASC
       LIMIT ?`,
      ['concluida', limit]
    );

    const upcoming = [...upcomingPayable, ...upcomingObligations]
      .sort((a, b) => new Date(a.vencimento) - new Date(b.vencimento))
      .slice(0, limit);

    res.json({
      ok: true,
      upcoming
    });
  } catch (err) {
    console.error('Erro ao carregar próximos vencimentos:', err);
    res.status(500).json({ error: 'Erro ao carregar próximos vencimentos' });
  }
});

module.exports = router;
