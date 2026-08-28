const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'tomknauf-super-secret-key-change-in-production';
const JWT_EXPIRY = '7d';

// Hash de senha
async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

// Verificar senha
async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

// Gerar token JWT
function generateToken(userId, userUuid, email, role) {
  return jwt.sign(
    { userId, userUuid, email, role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY }
  );
}

// Verificar token JWT
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateToken,
  verifyToken
};
