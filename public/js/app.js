// ═══════════════════════════════════════════════════════════════
// GLOBAL STATE
// ═══════════════════════════════════════════════════════════════

let AUTH_TOKEN = localStorage.getItem('token');
let CURRENT_USER = null;

// ═══════════════════════════════════════════════════════════════
// INITIALIZATION
// ═══════════════════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  if (AUTH_TOKEN) {
    loadDashboard();
  } else {
    setupLoginForm();
  }
});

// ═══════════════════════════════════════════════════════════════
// LOGIN FORM
// ═══════════════════════════════════════════════════════════════

function setupLoginForm() {
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const errorDiv = document.getElementById('loginError');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (data.ok) {
        AUTH_TOKEN = data.token;
        CURRENT_USER = data.user;
        localStorage.setItem('token', AUTH_TOKEN);
        localStorage.setItem('user', JSON.stringify(CURRENT_USER));
        loadDashboard();
        errorDiv.style.display = 'none';
      } else {
        errorDiv.textContent = data.error || 'Erro ao fazer login';
        errorDiv.style.display = 'block';
      }
    } catch (err) {
      errorDiv.textContent = 'Erro ao conectar com o servidor';
      errorDiv.style.display = 'block';
      console.error('Login error:', err);
    }
  });
}

// ═══════════════════════════════════════════════════════════════
// LOAD DASHBOARD
// ═══════════════════════════════════════════════════════════════

function loadDashboard() {
  CURRENT_USER = JSON.parse(localStorage.getItem('user')) || CURRENT_USER;

  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('dashboardScreen').style.display = 'block';
  document.getElementById('userDisplay').textContent = CURRENT_USER?.full_name || 'Usuário';

  loadDashboardData();
}

async function loadDashboardData() {
  try {
    const headers = { 'Authorization': `Bearer ${AUTH_TOKEN}` };

    // Carregar dados de clientes
    const companiesRes = await fetch('/api/companies', { headers });
    const companiesData = await companiesRes.json();

    if (companiesData.ok) {
      document.getElementById('totalClients').textContent = companiesData.total || 0;
      updateClientsTable(companiesData.companies);
    }
  } catch (err) {
    console.error('Erro ao carregar dados:', err);
  }
}

function updateClientsTable(companies) {
  const tbody = document.getElementById('clientsTableBody');

  if (!companies || companies.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum cliente cadastrado</td></tr>';
    return;
  }

  tbody.innerHTML = companies.map(c => `
    <tr>
      <td><strong>${c.razao_social}</strong></td>
      <td>${c.cnpj}</td>
      <td>${c.email || '-'}</td>
      <td><span class="badge ${c.status === 'ativo' ? 'badge-success' : 'badge-danger'}">${c.status}</span></td>
      <td>
        <button class="btn btn-sm btn-outline-primary" onclick="editClient('${c.uuid}')">Editar</button>
      </td>
    </tr>
  `).join('');
}

// ═══════════════════════════════════════════════════════════════
// SECTIONS
// ═══════════════════════════════════════════════════════════════

function showSection(section) {
  // Hide all sections
  document.querySelectorAll('.section-content').forEach(el => {
    el.style.display = 'none';
  });

  // Show selected section
  const sectionEl = document.getElementById(section + 'Section');
  if (sectionEl) {
    sectionEl.style.display = 'block';

    // Load section data
    if (section === 'clients') {
      loadDashboardData();
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// CLIENTS MODAL
// ═══════════════════════════════════════════════════════════════

function openAddClientModal() {
  document.getElementById('addClientForm').reset();
  document.getElementById('addClientError').style.display = 'none';
  const modal = new bootstrap.Modal(document.getElementById('addClientModal'));
  modal.show();
}

async function saveNewClient() {
  const razao_social = document.getElementById('clientRazaoSocial').value;
  const cnpj = document.getElementById('clientCNPJ').value;
  const nome_fantasia = document.getElementById('clientNomeFantasia').value;
  const email = document.getElementById('clientEmail').value;
  const errorDiv = document.getElementById('addClientError');

  if (!razao_social || !cnpj) {
    errorDiv.textContent = 'Razão social e CNPJ são obrigatórios';
    errorDiv.style.display = 'block';
    return;
  }

  try {
    const response = await fetch('/api/companies', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${AUTH_TOKEN}`
      },
      body: JSON.stringify({
        razao_social,
        cnpj,
        nome_fantasia,
        email
      })
    });

    const data = await response.json();

    if (data.ok) {
      errorDiv.style.display = 'none';
      bootstrap.Modal.getInstance(document.getElementById('addClientModal')).hide();
      loadDashboardData();
      showSection('clients');
    } else {
      errorDiv.textContent = data.error || 'Erro ao criar cliente';
      errorDiv.style.display = 'block';
    }
  } catch (err) {
    errorDiv.textContent = 'Erro ao conectar com servidor';
    errorDiv.style.display = 'block';
    console.error('Error:', err);
  }
}

// ═══════════════════════════════════════════════════════════════
// LOGOUT
// ═══════════════════════════════════════════════════════════════

function logout() {
  AUTH_TOKEN = null;
  CURRENT_USER = null;
  localStorage.removeItem('token');
  localStorage.removeItem('user');

  document.getElementById('dashboardScreen').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  setupLoginForm();
}

// ═══════════════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════════════

function editClient(uuid) {
  alert('Funcionalidade de edição em desenvolvimento');
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat('pt-BR').format(new Date(dateString));
}
