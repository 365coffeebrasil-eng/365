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

    // Carregar dashboard
    const dashRes = await fetch('/api/dashboard', { headers });
    const dashData = await dashRes.json();

    if (dashData.ok) {
      const r = dashData.resumo;
      document.getElementById('dashClientesAtivos').textContent = r.clientes_ativos;
      document.getElementById('dashContasPagar').textContent = `${r.contas_pagar_pendentes} contas`;
      document.getElementById('dashContasPagarValor').textContent = `R$ ${formatNumber(r.contas_pagar_valor)}`;
      document.getElementById('dashContasReceber').textContent = `${r.contas_receber_pendentes} contas`;
      document.getElementById('dashContasReceberValor').textContent = `R$ ${formatNumber(r.contas_receber_valor)}`;
      document.getElementById('dashTarefas').textContent = r.tarefas_pendentes;
      document.getElementById('dashTickets').textContent = r.tickets_abertos;
      document.getElementById('dashDocs').textContent = r.documentos_pendentes;
      document.getElementById('dashObrigacoes').textContent = r.obrigacoes_proximas;

      const alertas = r.tarefas_atrasadas + r.contas_vencidas;
      document.getElementById('dashAlertas').textContent = alertas;
    }

    // Carregar próximos vencimentos
    const upcomingRes = await fetch('/api/dashboard/upcoming?limit=5', { headers });
    const upcomingData = await upcomingRes.json();

    if (upcomingData.ok) {
      updateUpcomingList(upcomingData.upcoming);
    }

    // Carregar clientes
    const companiesRes = await fetch('/api/companies', { headers });
    const companiesData = await companiesRes.json();

    if (companiesData.ok) {
      updateClientsTable(companiesData.companies);
    }
  } catch (err) {
    console.error('Erro ao carregar dados:', err);
  }
}

function updateUpcomingList(upcoming) {
  const list = document.getElementById('upcomingList');

  if (!upcoming || upcoming.length === 0) {
    list.innerHTML = '<p class="text-center text-muted">Nenhum vencimento próximo</p>';
    return;
  }

  list.innerHTML = upcoming.map(item => {
    const date = new Date(item.vencimento);
    const isOverdue = new Date() > date;
    const badgeClass = isOverdue ? 'badge-danger' : (getDaysUntil(date) <= 7 ? 'badge-warning' : 'badge-success');
    const tipo = item.tipo === 'conta_pagar' ? 'Conta a Pagar' : 'Obrigação';

    return `
      <div class="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
        <div>
          <p class="mb-0"><strong>${item.titulo}</strong></p>
          <small class="text-muted">${tipo}</small>
        </div>
        <div class="text-end">
          ${item.valor ? `<p class="mb-0"><strong>R$ ${formatNumber(item.valor)}</strong></p>` : ''}
          <small><span class="badge ${badgeClass}">${formatDate(item.vencimento)}</span></small>
        </div>
      </div>
    `;
  }).join('');
}

function getDaysUntil(date) {
  const today = new Date();
  const diff = date - today;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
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

function formatNumber(value) {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value || 0);
}

function formatDate(dateString) {
  const date = new Date(dateString + 'T00:00:00');
  return new Intl.DateTimeFormat('pt-BR').format(date);
}
