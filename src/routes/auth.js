const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { dbAsync } = require('../db');
const { hashPassword, verifyPassword, generateToken } = require('../utils/auth');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// REGISTRO - Criar novo usuário
router.post('/register', async (req, res) => {
  try {
    const { email, password, full_name, role = 'atendimento' } = req.body;

    if (!email || !password || !full_name) {
      return res.status(400).json({ error: 'Email, senha e nome são obrigatórios' });
    }

    // Verificar se usuário já existe
    const existing = await dbAsync.get('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      return res.status(400).json({ error: 'Email já cadastrado' });
    }

    // Hash da senha
    const passwordHash = await hashPassword(password);
    const uuid = uuidv4();

    // Inserir novo usuário
    const result = await dbAsync.run(
      'INSERT INTO users (uuid, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)',
      [uuid, email, passwordHash, full_name, role]
    );

    const token = generateToken(result.id, uuid, email, role);

    res.status(201).json({
      ok: true,
      message: 'Usuário criado com sucesso',
      user: { id: result.id, uuid, email, full_name, role },
      token
    });
  } catch (err) {
    console.error('Erro no registro:', err);
    res.status(500).json({ error: 'Erro ao registrar usuário' });
  }
});

// LOGIN
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email e senha são obrigatórios' });
    }

    // Buscar usuário
    const user = await dbAsync.get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(401).json({ error: 'Email ou senha inválidos' });
    }

    // Verificar status
    if (user.status === 'inativo') {
      return res.status(401).json({ error: 'Usuário inativo' });
    }

    // Verificar senha
    const validPassword = await verifyPassword(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Email ou senha inválidos' });
    }

    // Gerar token
    const token = generateToken(user.id, user.uuid, user.email, user.role);

    res.json({
      ok: true,
      message: 'Login realizado com sucesso',
      user: {
        id: user.id,
        uuid: user.uuid,
        email: user.email,
        full_name: user.full_name,
        role: user.role
      },
      token
    });
  } catch (err) {
    console.error('Erro no login:', err);
    res.status(500).json({ error: 'Erro ao fazer login' });
  }
});

// PROFILE - Dados do usuário autenticado
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const user = await dbAsync.get('SELECT id, uuid, email, full_name, role, status FROM users WHERE uuid = ?', [req.user.userUuid]);

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    res.json({ ok: true, user });
  } catch (err) {
    console.error('Erro ao buscar profile:', err);
    res.status(500).json({ error: 'Erro ao buscar perfil' });
  }
});

// LOGOUT (apenas no frontend, token é descartado)
router.post('/logout', authMiddleware, (req, res) => {
  res.json({ ok: true, message: 'Logout realizado' });
});

module.exports = router;
