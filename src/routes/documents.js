const express = require('express');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const { dbAsync } = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// Configurar multer para uploads
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (req, file, cb) => {
      const uuid = uuidv4();
      const ext = path.extname(file.originalname);
      cb(null, `${uuid}${ext}`);
    }
  }),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    // Permitir documentos comuns
    const allowedMimes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg',
      'image/png',
      'text/plain'
    ];

    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Tipo de arquivo não permitido'), false);
    }
  }
});

// LISTAR documentos
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { companyId, status = 'solicitado', page = 1, limit = 20 } = req.query;

    let sql = 'SELECT * FROM documents WHERE 1=1';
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

    const documents = await dbAsync.all(sql, params);
    const totalRes = await dbAsync.get('SELECT COUNT(*) as count FROM documents WHERE 1=1' + (companyId ? ' AND company_id = ?' : ''), companyId ? [companyId] : []);

    res.json({
      ok: true,
      total: totalRes.count,
      page: parseInt(page),
      documents
    });
  } catch (err) {
    console.error('Erro ao listar documentos:', err);
    res.status(500).json({ error: 'Erro ao listar documentos' });
  }
});

// UPLOAD de documento
router.post('/upload', authMiddleware, upload.single('arquivo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Arquivo não foi enviado' });
    }

    const { company_id, tipo, descricao, competencia } = req.body;

    if (!company_id || !tipo) {
      return res.status(400).json({ error: 'company_id e tipo são obrigatórios' });
    }

    // Verificar se empresa existe
    const company = await dbAsync.get('SELECT id FROM companies WHERE id = ?', [company_id]);
    if (!company) {
      return res.status(404).json({ error: 'Empresa não encontrada' });
    }

    const uuid = uuidv4();
    const arquivo_path = req.file.filename;

    const result = await dbAsync.run(
      `INSERT INTO documents (uuid, company_id, tipo, descricao, competencia, arquivo_nome, arquivo_path, tamanho, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuid, company_id, tipo, descricao || null, competencia || null, req.file.originalname, arquivo_path, req.file.size, req.user.userId]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_novo) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.userId, company_id, 'upload_documento', 'documents', uuid, JSON.stringify({ arquivo: req.file.originalname, tamanho: req.file.size })]
    );

    res.status(201).json({
      ok: true,
      message: 'Documento enviado com sucesso',
      id: result.id,
      uuid,
      arquivo_path
    });
  } catch (err) {
    // Limpar arquivo em caso de erro
    if (req.file) {
      fs.unlink(path.join(uploadDir, req.file.filename), (e) => {});
    }
    console.error('Erro ao fazer upload:', err);
    res.status(500).json({ error: err.message || 'Erro ao fazer upload' });
  }
});

// BAIXAR documento
router.get('/:uuid/download', authMiddleware, async (req, res) => {
  try {
    const { uuid } = req.params;

    const document = await dbAsync.get('SELECT * FROM documents WHERE uuid = ?', [uuid]);
    if (!document) {
      return res.status(404).json({ error: 'Documento não encontrado' });
    }

    const filePath = path.join(uploadDir, document.arquivo_path);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Arquivo não encontrado no servidor' });
    }

    res.download(filePath, document.arquivo_nome);
  } catch (err) {
    console.error('Erro ao baixar documento:', err);
    res.status(500).json({ error: 'Erro ao baixar documento' });
  }
});

// ATUALIZAR status do documento
router.patch('/:uuid/status', authMiddleware, async (req, res) => {
  try {
    const { uuid } = req.params;
    const { status } = req.body;

    const validStatuses = ['solicitado', 'recebido', 'em_analise', 'processado', 'enviado'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Status inválido' });
    }

    const document = await dbAsync.get('SELECT * FROM documents WHERE uuid = ?', [uuid]);
    if (!document) {
      return res.status(404).json({ error: 'Documento não encontrado' });
    }

    await dbAsync.run(
      'UPDATE documents SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE uuid = ?',
      [status, uuid]
    );

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id, valor_anterior, valor_novo) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.userId, document.company_id, 'mudar_status', 'documents', uuid, document.status, status]
    );

    res.json({ ok: true, message: `Documento marcado como ${status}` });
  } catch (err) {
    console.error('Erro ao atualizar status:', err);
    res.status(500).json({ error: 'Erro ao atualizar status' });
  }
});

// DELETAR documento
router.delete('/:uuid', authMiddleware, async (req, res) => {
  try {
    const { uuid } = req.params;

    const document = await dbAsync.get('SELECT * FROM documents WHERE uuid = ?', [uuid]);
    if (!document) {
      return res.status(404).json({ error: 'Documento não encontrado' });
    }

    // Deletar arquivo físico
    const filePath = path.join(uploadDir, document.arquivo_path);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Deletar registro do banco
    await dbAsync.run('DELETE FROM documents WHERE uuid = ?', [uuid]);

    // Registrar auditoria
    await dbAsync.run(
      'INSERT INTO audit_logs (user_id, company_id, acao, tabela, registro_id) VALUES (?, ?, ?, ?, ?)',
      [req.user.userId, document.company_id, 'deletar_documento', 'documents', uuid]
    );

    res.json({ ok: true, message: 'Documento deletado com sucesso' });
  } catch (err) {
    console.error('Erro ao deletar documento:', err);
    res.status(500).json({ error: 'Erro ao deletar documento' });
  }
});

module.exports = router;
