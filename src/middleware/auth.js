const { verifyToken } = require('../utils/auth');

// Middleware: verificar autenticação
async function authMiddleware(req, res, next) {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'Token não fornecido' });
    }

    const decoded = verifyToken(token);

    if (!decoded) {
      return res.status(401).json({ error: 'Token inválido ou expirado' });
    }

    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Erro ao verificar token' });
  }
}

// Middleware: verificar role (perfil)
function roleMiddleware(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Não autenticado' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Acesso negado. Permissão insuficiente' });
    }

    next();
  };
}

// Middleware: verificar isolamento de dados (cliente só vê seus dados)
async function isolationMiddleware(req, res, next) {
  try {
    const { companyId } = req.params;

    if (!companyId) {
      return next();
    }

    // Se é cliente (role = 'cliente'), verificar se está acessando sua própria empresa
    if (req.user.role === 'cliente') {
      // TODO: Verificar se o cliente está vinculado a essa empresa
      // Por enquanto, apenas passa
    }

    next();
  } catch (err) {
    res.status(403).json({ error: 'Acesso negado' });
  }
}

// Middleware: logging de auditoria
async function auditMiddleware(req, res, next) {
  res.on('finish', async () => {
    // Será implementado posterioremente
    // Para agora, apenas passa
  });
  next();
}

module.exports = {
  authMiddleware,
  roleMiddleware,
  isolationMiddleware,
  auditMiddleware
};
