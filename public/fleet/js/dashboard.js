
/* VeloValue Fleet Dashboard
 * Frontend controller for the existing Fleet API.
 * Uses same-origin session cookies; backend remains authoritative for access control.
 */
(() => {
  'use strict';

  const API = {
    me: '/fleet/api/auth/me',
    vehicles: '/fleet/api/vehicles',
    expenses: '/fleet/api/expenses',
    maintenance: '/fleet/api/maintenance',
    logout: '/fleet/api/auth/logout'
  };

  const state = {
    user: null,
    organisation: null,
    organisations: [],
    vehicles: [],
    expenses: [],
    maintenance: [],
    expenseCategory: 'all',
    expenseVehicle: 'all',
    expenseFromDate: '',
    expenseToDate: '',
    page: 'overview',
    query: '',
    status: 'all'
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const money = value => new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0
  }).format(Number(value) || 0);

  const number = value => new Intl.NumberFormat('it-IT')
    .format(Number(value) || 0);

  const titleCase = value => String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());

  let fleetOrganisationId = null;

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(fleetOrganisationId ? { 'x-fleet-organisation-id': fleetOrganisationId } : {}),
        ...(options.headers || {})
      }
    });

    let payload = {};
    try {
      payload = await response.json();
    } catch (_) {}

    if (response.status === 401) {
      window.location.href = '/fleet/login.html';
      throw new Error('Session expired. Redirecting to login.');
    }

    if (!response.ok || payload.success === false) {
      throw new Error(
        payload.message || payload.error || `Request failed (${response.status})`
      );
    }

    return payload;
  }

  function notify(message, type = 'info') {
    let host = $('#vvToastHost');

    if (!host) {
      host = document.createElement('div');
      host.id = 'vvToastHost';
      host.style.cssText =
        'position:fixed;right:22px;bottom:22px;z-index:99999;display:grid;gap:8px;max-width:min(420px,calc(100vw - 32px))';
      document.body.appendChild(host);
    }

    const item = document.createElement('div');
    item.textContent = message;
    item.style.cssText =
      `padding:12px 16px;border:1px solid ${type === 'error' ? '#b94a48' : '#eec74f'};border-radius:10px;background:#171819;color:#f4f4f4;box-shadow:0 8px 30px #0008;font:500 13px Inter,Arial,sans-serif`;

    host.appendChild(item);
    setTimeout(() => item.remove(), 4200);
  }

  function injectStyles() {
    if ($('#vvDashboardStyles')) return;

    const style = document.createElement('style');
    style.id = 'vvDashboardStyles';

    style.textContent = `
      #vvFleetWorkspace{color:inherit;font-family:Inter,Arial,sans-serif;padding-bottom:34px}
      #vvFleetWorkspace *{box-sizing:border-box}
      .vv-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin:22px 0}
      .vv-head h1{font-size:25px;margin:0 0 6px;font-weight:650}
      .vv-muted{color:#96989c;font-size:13px}
      .vv-actions{display:flex;gap:9px;flex-wrap:wrap}
      .vv-btn{border:1px solid #393a3c;background:#1a1b1d;color:#f3f3f3;border-radius:8px;padding:10px 14px;font-weight:600;font-size:12px;cursor:pointer}
      .vv-btn:hover{border-color:#eec74f}
      .vv-btn.primary{background:#eec74f;color:#111;border-color:#eec74f}
      .vv-btn.danger{border-color:#8f4545;color:#ffaaaa}
      .vv-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:16px}
      .vv-card,.vv-panel{background:#141517;border:1px solid #292a2c;border-radius:12px;padding:18px;min-width:0}
      .vv-kpi-label{font-size:12px;color:#a1a2a5;margin-bottom:12px}
      .vv-kpi-value{font-size:25px;font-weight:700;color:#f4f4f4}
      .vv-kpi-note{font-size:11px;color:#85878a;margin-top:8px}
      .vv-panel{margin-bottom:15px}
      .vv-panel h2{font-size:15px;margin:0 0 15px;font-weight:650}
      .vv-two{display:grid;grid-template-columns:1.2fr .8fr;gap:14px}
      .vv-toolbar{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
      .vv-input,.vv-select{background:#0e0f10;border:1px solid #343638;color:#eee;border-radius:8px;padding:10px 11px;font:inherit;font-size:12px;min-width:0}
      .vv-input:focus,.vv-select:focus{outline:1px solid #eec74f;border-color:#eec74f}
      .vv-table-wrap{overflow:auto}
      table.vv-table{width:100%;border-collapse:collapse;min-width:680px;font-size:12px}
      .vv-table th{text-align:left;color:#999da1;font-weight:600;padding:11px 10px;border-bottom:1px solid #303134;white-space:nowrap}
      .vv-table td{padding:13px 10px;border-bottom:1px solid #242527;color:#e5e5e5;vertical-align:middle}
      .vv-status{display:inline-flex;padding:5px 8px;border-radius:20px;background:#292a2c;color:#ddd;font-size:10px;text-transform:capitalize}
      .vv-status.available{color:#a7ddb8;background:#183124}
      .vv-status.in_use{color:#a9c8ee;background:#1b2b40}
      .vv-status.maintenance{color:#f0d48b;background:#3a3019}
      .vv-status.inactive,.vv-status.sold{color:#c4c4c4;background:#292a2c}
      .vv-empty{padding:28px 12px;text-align:center;color:#999;font-size:13px}
      .vv-bars{display:grid;gap:13px}
      .vv-bar-row{display:grid;grid-template-columns:110px 1fr 35px;gap:10px;align-items:center;font-size:12px;color:#aaa}
      .vv-track{height:8px;background:#292a2c;border-radius:10px;overflow:hidden}
      .vv-fill{height:100%;background:#eec74f;border-radius:10px}
      .vv-modal-backdrop{position:fixed;inset:0;background:#000b;z-index:99990;display:grid;place-items:center;padding:16px}
      .vv-modal{width:min(620px,100%);max-height:90vh;overflow:auto;background:#151618;border:1px solid #3b3c3e;border-radius:14px;padding:22px;box-shadow:0 20px 70px #000b}
      .vv-modal h2{margin:0 0 18px;font-size:18px}
      .vv-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .vv-field{display:grid;gap:6px}
      .vv-field label{font-size:11px;color:#aaa}
      .vv-field input,.vv-field select{width:100%}
      .vv-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}
      .vv-statline{display:flex;justify-content:space-between;padding:11px 0;border-bottom:1px solid #292a2c;font-size:12px}
      .vv-statline:last-child{border:0}
      @media(max-width:900px){.vv-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.vv-two{grid-template-columns:1fr}}
      @media(max-width:560px){.vv-head{display:block}.vv-head .vv-actions{margin-top:14px}.vv-grid{grid-template-columns:1fr 1fr;gap:9px}.vv-card,.vv-panel{padding:13px}.vv-kpi-value{font-size:20px}.vv-form-grid{grid-template-columns:1fr}}
    `;

    document.head.appendChild(style);
  }

  function getWorkspace() {
    let workspace = $('#vvFleetWorkspace');
    if (workspace) return workspace;

    const main = $('.main') || $('main') || $('.app');
    if (!main) throw new Error('Could not find the dashboard main container.');

    workspace = document.createElement('section');
    workspace.id = 'vvFleetWorkspace';

    const topbar = $('.topbar', main);

    if (topbar && topbar.parentElement === main) {
      topbar.insertAdjacentElement('afterend', workspace);
    } else {
      main.appendChild(workspace);
    }

    return workspace;
  }

  function setActiveNav(page) {
    $$('.sidebar a, .sidebar [data-page]').forEach(link => {
      const href = link.getAttribute('href') || '';
      const target = link.dataset.page ||
        href.replace(/^#/, '').replace(/^.*\//, '').replace('.html', '');

      const active = target === page ||
        (page === 'overview' && /dashboard\.html$/.test(href));

      link.classList.toggle('active', active);
      link.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function pageHead(title, description, action = '') {
    return `
      <div class="vv-head">
        <div>
          <h1>${esc(title)}</h1>
          <div class="vv-muted">${esc(description)}</div>
        </div>
        <div class="vv-actions">${action}</div>
      </div>`;
  }

  function button(label, action, primary = false, extra = '') {
    return `<button type="button" class="vv-btn ${primary ? 'primary' : ''} ${extra}" data-action="${esc(action)}">${esc(label)}</button>`;
  }

  function counts() {
    const result = {
      available: 0,
      in_use: 0,
      maintenance: 0,
      inactive: 0,
      sold: 0
    };

    state.vehicles.forEach(vehicle => {
      if (Object.hasOwn(result, vehicle.status)) {
        result[vehicle.status]++;
      } else {
        result.inactive++;
      }
    });

    return result;
  }

  function overview() {
    const c = counts();
    const total = state.vehicles.length;
    const active = c.in_use;

    const acquisition = state.vehicles.reduce(
      (sum, v) => sum + (Number(v.acquisitionCost) || 0), 0
    );

    const utilisation = total ? Math.round(active / total * 100) : 0;

    const rows = Object.entries(c)
      .filter(([key]) => key !== 'sold')
      .map(([key, value]) => `
        <div class="vv-bar-row">
          <span>${esc(titleCase(key))}</span>
          <div class="vv-track">
            <div class="vv-fill" style="width:${total ? value / total * 100 : 0}%"></div>
          </div>
          <strong>${value}</strong>
        </div>`).join('');

    return `
      ${pageHead(
        'Fleet Overview',
        'Live summary based on vehicles registered in your organisation.',
        button('ï¼‹ Add vehicle', 'add-vehicle', true)
      )}
      <div class="vv-grid">
        <div class="vv-card">
          <div class="vv-kpi-label">Total Vehicles</div>
          <div class="vv-kpi-value">${number(total)}</div>
          <div class="vv-kpi-note">Registered vehicles</div>
        </div>
        <div class="vv-card">
          <div class="vv-kpi-label">Vehicles In Use</div>
          <div class="vv-kpi-value">${number(active)}</div>
          <div class="vv-kpi-note">Current status: in use</div>
        </div>
        <div class="vv-card">
          <div class="vv-kpi-label">Fleet Utilisation</div>
          <div class="vv-kpi-value">${utilisation}%</div>
          <div class="vv-kpi-note">In-use vehicles / registered vehicles</div>
        </div>
        <div class="vv-card">
          <div class="vv-kpi-label">Acquisition Value</div>
          <div class="vv-kpi-value">${money(acquisition)}</div>
          <div class="vv-kpi-note">Recorded acquisition costs, not operating costs</div>
        </div>
        <div class="vv-card">
        <div class="vv-kpi-label">Average Operating Expense</div>
        <div class="vv-kpi-value">${money(averageExpense)}</div>
        <div class="vv-kpi-note">Average per recorded expense</div>
        </div>

        <div class="vv-card">
        <div class="vv-kpi-label">Total Recorded Fleet Investment</div>
        <div class="vv-kpi-value">${money(totalFleetInvestment)}</div>
        <div class="vv-kpi-note">Acquisition value + operating expenses</div>
        </div>
      </div>
      <div class="vv-two">
        <div class="vv-panel">
          <h2>Vehicle Status</h2>
          ${rows || '<div class="vv-empty">No vehicle data available.</div>'}
        </div>
        <div class="vv-panel">
          <h2>Fleet Summary</h2>
          <div class="vv-statline"><span>Available</span><strong>${c.available}</strong></div>
          <div class="vv-statline"><span>In use</span><strong>${c.in_use}</strong></div>
          <div class="vv-statline"><span>Maintenance</span><strong>${c.maintenance}</strong></div>
          <div class="vv-statline"><span>Inactive</span><strong>${c.inactive}</strong></div>
        </div>
      </div>
      <div class="vv-panel">
        <h2>Recent Activity</h2>
        <div class="vv-empty">Activity history is not available in the current backend.</div>
      </div>`;
  }

  function vehicleRows(vehicles) {
    if (!vehicles.length) {
      return '<tr><td colspan="7" class="vv-empty">No vehicles found.</td></tr>';
    }

    return vehicles.map(v => {
      const id = v._id || v.id;

      return `
        <tr>
          <td><strong>${esc(v.registrationNumber || 'â€”')}</strong></td>
          <td>${esc(`${v.make || ''} ${v.model || ''}`.trim())}</td>
          <td>${esc(v.vehicleType || 'â€”')}</td>
          <td>${number(v.currentMileage)} km</td>
          <td><span class="vv-status ${esc(v.status)}">${esc(titleCase(v.status))}</span></td>
          <td>${money(v.acquisitionCost)}</td>
          <td>
            <button class="vv-btn" data-action="edit:${esc(id)}">Edit</button>
            <button class="vv-btn danger" data-action="delete:${esc(id)}">Delete</button>
          </td>
        </tr>`;
    }).join('');
  }

  function vehiclesPage() {
    const filtered = state.vehicles.filter(v => {
      const haystack = [
        v.registrationNumber, v.make, v.model, v.vin
      ].join(' ').toLowerCase();

      return haystack.includes(state.query.toLowerCase()) &&
        (state.status === 'all' || v.status === state.status);
    });

    return `
      ${pageHead(
        'Vehicles',
        'Manage the vehicles registered in your fleet.',
        button('ï¼‹ Add vehicle', 'add-vehicle', true)
      )}
      <div class="vv-panel">
        <div class="vv-toolbar">
          <input id="vvVehicleSearch" class="vv-input"
            placeholder="Search registration, make, model or VIN"
            value="${esc(state.query)}"
            style="flex:1;min-width:220px">
          <select id="vvStatusFilter" class="vv-select">
            <option value="all">All statuses</option>
            ${['available','in_use','maintenance','inactive','sold'].map(s =>
              `<option value="${s}" ${state.status === s ? 'selected' : ''}>${esc(titleCase(s))}</option>`
            ).join('')}
          </select>
          <span class="vv-muted">${filtered.length} of ${state.vehicles.length} vehicles</span>
        </div>
        <div class="vv-table-wrap">
          <table class="vv-table">
            <thead>
              <tr>
                <th>Registration</th><th>Vehicle</th><th>Type</th>
                <th>Mileage</th><th>Status</th><th>Acquisition cost</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>${vehicleRows(filtered)}</tbody>
          </table>
        </div>
      </div>`;
  }

  
function maintenancePage() {
  const items = state.maintenance || [];

  const typeLabels = {
    routine_service: 'Routine service',
    oil_change: 'Oil change',
    tyres: 'Tyres',
    brakes: 'Brakes',
    repair: 'Repair',
    inspection: 'Inspection',
    other: 'Other'
  };

  const statusLabels = {
    scheduled: 'Scheduled',
    in_progress: 'In progress',
    completed: 'Completed',
    cancelled: 'Cancelled'
  };

  return `
    ${pageHead('Maintenance', 'Manage vehicle servicing, repairs and maintenance history.')}

    <div class="vv-panel">
      <div class="vv-panel-heading">
        <h2>Maintenance records (${items.length})</h2>
        <button class="vv-btn vv-btn-primary" data-action="add-maintenance">
          + Add maintenance
        </button>
      </div>

      ${items.length ? `
        <div class="vv-table-wrap">
          <table class="vv-table">
            <thead>
              <tr>
                <th>Scheduled date</th>
                <th>Vehicle</th>
                <th>Type</th>
                <th>Description</th>
                <th>Status</th>
                <th>Cost</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(item => {
                const vehicle = item.vehicleId && typeof item.vehicleId === 'object'
                  ? item.vehicleId
                  : null;

                const vehicleName = vehicle
                  ? `${vehicle.registrationNumber || ''} ${vehicle.make || ''} ${vehicle.model || ''}`.trim()
                  : 'Vehicle unavailable';

                const scheduledDate = item.scheduledDate
                  ? new Date(item.scheduledDate).toLocaleDateString()
                  : '—';

                const status = item.status || 'scheduled';

                return `
                  <tr>
                    <td>${esc(scheduledDate)}</td>
                    <td>${esc(vehicleName)}</td>
                    <td>${esc(typeLabels[item.type] || item.type || '—')}</td>
                    <td>${esc(item.description || '—')}</td>
                    <td>
                      <span class="vv-status ${esc(status)}">
                        ${esc(statusLabels[status] || status)}
                      </span>
                    </td>
                    <td>€ ${number(item.cost || 0)}</td>
                    <td>
                      <button class="vv-btn vv-btn-secondary"
                        data-action="edit-maintenance:${esc(item._id)}">
                        Edit
                      </button>
                      <button class="vv-btn vv-btn-secondary"
                        data-action="delete-maintenance:${esc(item._id)}">
                        Delete
                      </button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="vv-empty">
          No maintenance records yet. Select "Add maintenance" to create the first record.
        </div>
      `}
    </div>
  `;
}

    function costsPage() {
    const expenses = state.expenses || [];

    const acquisitionTotal = state.vehicles.reduce(
      (sum, v) => sum + (Number(v.acquisitionCost) || 0), 0
    );

    const expenseTotal = expenses.reduce(
      (sum, expense) => sum + (Number(expense.amount) || 0), 0
    );

    const averageExpense = expenses.length
  ? expenseTotal / expenses.length
  : 0;

const totalFleetInvestment = acquisitionTotal + expenseTotal;

    const categories = {
      fuel: 'Fuel',
      insurance: 'Insurance',
      maintenance: 'Maintenance',
      repairs: 'Repairs',
      tyres: 'Tyres',
      tax: 'Tax',
      tolls: 'Tolls',
      parking: 'Parking',
      other: 'Other'
    };
        const filteredExpenses = expenses.filter(expense => {
      const vehicle = expense.vehicleId;

      const vehicleId = vehicle && typeof vehicle === 'object'
        ? String(vehicle._id || vehicle.id || '')
        : String(vehicle || '');

      const expenseDate = expense.expenseDate
        ? new Date(expense.expenseDate).toISOString().slice(0, 10)
        : '';

      const matchesCategory =
        state.expenseCategory === 'all' ||
        expense.category === state.expenseCategory;

      const matchesVehicle =
        state.expenseVehicle === 'all' ||
        vehicleId === state.expenseVehicle;

      const matchesFromDate =
        !state.expenseFromDate ||
        (expenseDate && expenseDate >= state.expenseFromDate);

      const matchesToDate =
        !state.expenseToDate ||
        (expenseDate && expenseDate <= state.expenseToDate);

      return matchesCategory &&
        matchesVehicle &&
        matchesFromDate &&
        matchesToDate;
    });
        const categoryTotals = Object.entries(categories)
      .map(([key, label]) => {
        const total = filteredExpenses
          .filter(expense => expense.category === key)
          .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);

        return {
          key,
          label,
          total,
          percentage: filteredExpenses.length && expenseTotal
            ? (total / filteredExpenses.reduce(
                (sum, expense) => sum + (Number(expense.amount) || 0), 0
              )) * 100
            : 0
        };
      })
      .filter(item => item.total > 0)
      .sort((a, b) => b.total - a.total);

    const filteredExpenseTotal = filteredExpenses.reduce(
      (sum, expense) => sum + (Number(expense.amount) || 0), 0
    );

    return `
      ${pageHead('Costs & Expenses', 'Track vehicle acquisition values and operating expenses.')}

      <div class="vv-grid">
        <div class="vv-card">
          <div class="vv-kpi-label">Vehicle Acquisition Value</div>
          <div class="vv-kpi-value">${money(acquisitionTotal)}</div>
          <div class="vv-kpi-note">Recorded vehicle purchase values</div>
        </div>

        <div class="vv-card">
          <div class="vv-kpi-label">Total Operating Expenses</div>
          <div class="vv-kpi-value">${money(expenseTotal)}</div>
          <div class="vv-kpi-note">${expenses.length} recorded expenses</div>
        </div>

                <div class="vv-card">
          <div class="vv-kpi-label">Vehicles with Acquisition Cost</div>
          <div class="vv-kpi-value">${state.vehicles.filter(v => Number(v.acquisitionCost) > 0).length}</div>
          <div class="vv-kpi-note">Out of ${state.vehicles.length} vehicles</div>
        </div>

        <div class="vv-card">
          <div class="vv-kpi-label">Average Operating Expense</div>
          <div class="vv-kpi-value">${money(averageExpense)}</div>
          <div class="vv-kpi-note">Average per recorded expense</div>
        </div>

        <div class="vv-card">
          <div class="vv-kpi-label">Total Recorded Fleet Investment</div>
          <div class="vv-kpi-value">${money(totalFleetInvestment)}</div>
          <div class="vv-kpi-note">Acquisition value + operating expenses</div>
        </div>
      </div>

      <div class="vv-panel">
            <div class="vv-panel" style="margin-bottom:16px">
        <div class="vv-toolbar">
          <h2>Expense Breakdown by Category</h2>
          <span class="vv-muted">
            ${money(filteredExpenseTotal)} total
          </span>
        </div>

        ${categoryTotals.length ? `
          <div style="display:grid;gap:14px">
            ${categoryTotals.map(item => `
              <div>
                <div style="display:flex;justify-content:space-between;gap:12px;margin-bottom:6px;font-size:12px">
                  <span>${esc(item.label)}</span>
                  <span style="color:#eec74f;font-weight:600">
                    ${money(item.total)} · ${item.percentage.toFixed(1)}%
                  </span>
                </div>

                <div style="height:8px;background:#292a2c;border-radius:20px;overflow:hidden">
                  <div style="height:100%;width:${Math.min(item.percentage, 100)}%;background:#eec74f;border-radius:20px"></div>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="vv-empty">
            No expense data available for this selection.
          </div>
        `}
      </div>
        <div class="vv-toolbar">
        <h2>Operating expenses</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="vv-btn" data-action="export-expenses">
            Export CSV
            </button>
            <button class="vv-btn vv-btn-primary" data-action="add-expense">
            Add Expense
            </button>
        </div>
        </div>
        <div class="vv-toolbar" style="gap:10px;margin-bottom:16px">

  <select id="vvExpenseCategoryFilter" class="vv-select">
    <option value="all">All categories</option>
    ${Object.entries(categories).map(([key, label]) => `
      <option value="${key}" ${state.expenseCategory === key ? 'selected' : ''}>
        ${esc(label)}
      </option>
    `).join('')}
  </select>

  <select id="vvExpenseVehicleFilter" class="vv-select">
    <option value="all">All vehicles</option>
    ${state.vehicles.map(vehicle => {
      const id = String(vehicle._id || vehicle.id || '');
      const name = `${vehicle.registrationNumber || ''} ${vehicle.make || ''} ${vehicle.model || ''}`.trim();

      return `
        <option value="${esc(id)}" ${state.expenseVehicle === id ? 'selected' : ''}>
          ${esc(name)}
        </option>
      `;
    }).join('')}
  </select>

  <input
    type="date"
    id="vvExpenseFromDate"
    class="vv-input"
    aria-label="From date"
    value="${esc(state.expenseFromDate)}"
  >

  <input
    type="date"
    id="vvExpenseToDate"
    class="vv-input"
    aria-label="To date"
    value="${esc(state.expenseToDate)}"
  >

  <button class="vv-btn" data-action="clear-expense-filters">
    Clear filters
  </button>

</div>

        ${filteredExpenses.length ? `
          <div class="vv-table-wrap">
            <table class="vv-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Vehicle</th>
                  <th>Supplier</th>
                  <th>Amount</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filteredExpenses.map(expense => {
                  const vehicle = expense.vehicleId;
                  const vehicleName = vehicle
                    ? `${vehicle.registrationNumber || ''} ${vehicle.make || ''} ${vehicle.model || ''}`.trim()
                    : 'General';

                  return `
                    <tr>
                      <td>${expense.expenseDate ? esc(new Date(expense.expenseDate).toLocaleDateString('it-IT')) : '—'}</td>
                      <td>${esc(categories[expense.category] || titleCase(expense.category))}</td>
                      <td>${esc(vehicleName)}</td>
                      <td>${esc(expense.supplier || '—')}</td>
                      <td>${money(expense.amount)}</td>
                      <td>
                        <button class="vv-btn" data-action="edit-expense:${esc(expense._id)}">Edit</button>
                        <button class="vv-btn" data-action="delete-expense:${esc(expense._id)}">Delete</button>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="vv-empty">
            ${expenses.length
  ? 'No expenses match the selected filters. Try changing or clearing your filters.'
  : 'No operating expenses recorded yet. Select Add Expense to record fuel, insurance, maintenance and other costs.'}
          </div>
        `}
      </div>`;
  }

  
function utilisationPage() {
  const c = counts();
  const vehicles = state.vehicles || [];
  const total = vehicles.length;

  const totalMileage = vehicles.reduce(
    (sum, vehicle) => sum + (Number(vehicle.currentMileage) || 0),
    0
  );

  const averageMileage = total
    ? Math.round(totalMileage / total)
    : 0;

  const inUseRate = total
    ? Math.round((c.in_use / total) * 100)
    : 0;

  const statusItems = [
    { key: 'in_use', label: 'In use', count: c.in_use },
    { key: 'available', label: 'Available', count: c.available },
    { key: 'maintenance', label: 'Maintenance', count: c.maintenance },
    { key: 'inactive', label: 'Inactive', count: c.inactive }
  ];

  return `
    ${pageHead(
      'Utilisation',
      'Current fleet availability, mileage and vehicle status.'
    )}

    <div class="vv-grid">
      <div class="vv-card">
        <div class="vv-kpi-label">Total Vehicles</div>
        <div class="vv-kpi-value">${number(total)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Currently In Use</div>
        <div class="vv-kpi-value">${number(c.in_use)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Current In-use Share</div>
        <div class="vv-kpi-value">${inUseRate}%</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Available Vehicles</div>
        <div class="vv-kpi-value">${number(c.available)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Total Fleet Mileage</div>
        <div class="vv-kpi-value">${number(totalMileage)} km</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Average Mileage</div>
        <div class="vv-kpi-value">${number(averageMileage)} km</div>
      </div>
    </div>

    <div class="vv-panel">
      <h2>Fleet status breakdown</h2>

      ${total ? `
        ${statusItems.map(item => {
          const percentage = Math.round(item.count / total * 100);

          return `
            <div style="margin:14px 0;">
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                <span>${esc(item.label)}</span>
                <span>${number(item.count)} (${percentage}%)</span>
              </div>

              <div style="height:8px;background:var(--glass);border-radius:8px;overflow:hidden;">
                <div style="height:100%;width:${percentage}%;background:var(--gold);border-radius:8px;"></div>
              </div>
            </div>
          `;
        }).join('')}
      ` : `
        <div class="vv-empty">Add vehicles to view fleet utilisation.</div>
      `}
    </div>

    <div class="vv-panel">
      <h2>Vehicle utilisation overview (${number(total)})</h2>

      ${total ? `
        <div class="vv-table-wrap">
          <table class="vv-table">
            <thead>
              <tr>
                <th>Registration</th>
                <th>Vehicle</th>
                <th>Current mileage</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${vehicles.map(vehicle => `
                <tr>
                  <td>${esc(vehicle.registrationNumber || '—')}</td>
                  <td>${esc(`${vehicle.make || ''} ${vehicle.model || ''}`.trim() || '—')}</td>
                  <td>${number(vehicle.currentMileage || 0)} km</td>
                  <td>
                    <span class="vv-status ${esc(vehicle.status || 'inactive')}">
                      ${esc(titleCase(vehicle.status || 'inactive'))}
                    </span>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="vv-empty">No vehicles are registered in this organisation.</div>
      `}
    </div>

    <div class="vv-panel">
      <h2>Historical utilisation</h2>
      <div class="vv-empty">
        Historical utilisation requires trip, assignment or status-change records.
        These are not yet available.
      </div>
    </div>
  `;
}

  
function analyticsPage() {
  const vehicles = state.vehicles || [];
  const expenses = state.expenses || [];
  const maintenance = state.maintenance || [];

  const c = counts();
  const totalVehicles = vehicles.length;

  // Vehicle financial and mileage metrics
  const acquisitionValue = vehicles.reduce(
    (sum, v) => sum + (Number(v.acquisitionCost) || 0),
    0
  );

  const totalMileage = vehicles.reduce(
    (sum, v) => sum + (Number(v.currentMileage) || 0),
    0
  );

  const averageMileage = totalVehicles
    ? Math.round(totalMileage / totalVehicles)
    : 0;

  // Operating expenses
  const operatingExpenses = expenses.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );

  const averageExpense = expenses.length
    ? operatingExpenses / expenses.length
    : 0;

  // Maintenance work-order costs are reported separately
  const maintenanceCost = maintenance.reduce(
    (sum, item) => sum + (Number(item.cost) || 0),
    0
  );

  // Vehicle breakdown by manufacturer
  const makes = {};

  vehicles.forEach(vehicle => {
    const make = vehicle.make || 'Unspecified';
    makes[make] = (makes[make] || 0) + 1;
  });

  const makeEntries = Object.entries(makes)
    .sort((a, b) => b[1] - a[1]);

  // Expense breakdown by category
  const categories = {
    fuel: 'Fuel',
    insurance: 'Insurance',
    maintenance: 'Maintenance',
    repairs: 'Repairs',
    tyres: 'Tyres',
    tax: 'Tax',
    tolls: 'Tolls',
    parking: 'Parking',
    other: 'Other'
  };

  const categoryTotals = Object.entries(categories)
    .map(([key, label]) => {
      const amount = expenses
        .filter(item => item.category === key)
        .reduce(
          (sum, item) => sum + (Number(item.amount) || 0),
          0
        );

      return { label, amount };
    })
    .filter(item => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  // Monthly operating expense trend, based on recorded dates
  const monthlyTotals = {};

  expenses.forEach(item => {
    const date = new Date(item.expenseDate);

    if (Number.isNaN(date.getTime())) return;

    const key = `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, '0')}`;

    monthlyTotals[key] =
      (monthlyTotals[key] || 0) + (Number(item.amount) || 0);
  });

  const monthlyEntries = Object.entries(monthlyTotals)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6);

  const highestMonthlyExpense = Math.max(
    0,
    ...monthlyEntries.map(item => item[1])
  );

  const maintenanceStatuses = [
    'scheduled',
    'in_progress',
    'completed',
    'cancelled'
  ];

  const maintenanceStatusCounts = maintenanceStatuses.map(status => ({
    status,
    count: maintenance.filter(item => item.status === status).length
  }));

  const recordedFleetInvestment = acquisitionValue + operatingExpenses;

  return `
    ${pageHead(
      'Analytics & Reports',
      'Fleet, financial and maintenance performance based on recorded data.'
    )}

    <div class="vv-grid">
      <div class="vv-card">
        <div class="vv-kpi-label">Total Vehicles</div>
        <div class="vv-kpi-value">${number(totalVehicles)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Vehicles In Use</div>
        <div class="vv-kpi-value">${number(c.in_use)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Acquisition Value</div>
        <div class="vv-kpi-value">${money(acquisitionValue)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Operating Expenses</div>
        <div class="vv-kpi-value">${money(operatingExpenses)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Maintenance Work-order Costs</div>
        <div class="vv-kpi-value">${money(maintenanceCost)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Average Mileage</div>
        <div class="vv-kpi-value">${number(averageMileage)} km</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Average Expense Record</div>
        <div class="vv-kpi-value">${money(averageExpense)}</div>
      </div>

      <div class="vv-card">
        <div class="vv-kpi-label">Recorded Fleet Investment</div>
        <div class="vv-kpi-value">${money(recordedFleetInvestment)}</div>
      </div>
    </div>

    <div class="vv-panel">
      <h2>Fleet status distribution</h2>

      ${totalVehicles ? `
        ${[
          { label: 'In use', count: c.in_use },
          { label: 'Available', count: c.available },
          { label: 'Maintenance', count: c.maintenance },
          { label: 'Inactive', count: c.inactive }
        ].map(item => {
          const percentage = Math.round(
            item.count / totalVehicles * 100
          );

          return `
            <div style="margin:14px 0;">
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                <span>${esc(item.label)}</span>
                <strong>${number(item.count)} (${percentage}%)</strong>
              </div>
              <div style="height:8px;background:var(--glass);border-radius:8px;overflow:hidden;">
                <div style="height:100%;width:${percentage}%;background:var(--gold);border-radius:8px;"></div>
              </div>
            </div>
          `;
        }).join('')}
      ` : `
        <div class="vv-empty">Add vehicles to generate fleet status reports.</div>
      `}
    </div>

    <div class="vv-panel">
      <h2>Vehicles by make</h2>

      ${makeEntries.length ? `
        <div class="vv-bars">
          ${makeEntries.map(([make, count]) => `
            <div class="vv-bar-row">
              <span>${esc(make)}</span>
              <div class="vv-track">
                <div class="vv-fill" style="width:${count / totalVehicles * 100}%"></div>
              </div>
              <strong>${number(count)}</strong>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="vv-empty">Add vehicles to see the manufacturer breakdown.</div>
      `}
    </div>

    <div class="vv-panel">
      <h2>Operating expenses by category</h2>

      ${categoryTotals.length ? `
        ${categoryTotals.map(item => {
          const percentage = operatingExpenses
            ? item.amount / operatingExpenses * 100
            : 0;

          return `
            <div style="margin:14px 0;">
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                <span>${esc(item.label)}</span>
                <strong>${money(item.amount)}</strong>
              </div>
              <div style="height:8px;background:var(--glass);border-radius:8px;overflow:hidden;">
                <div style="height:100%;width:${percentage}%;background:var(--gold);border-radius:8px;"></div>
              </div>
            </div>
          `;
        }).join('')}
      ` : `
        <div class="vv-empty">No operating expenses have been recorded yet.</div>
      `}
    </div>

    <div class="vv-panel">
      <h2>Monthly operating expense trend</h2>

      ${monthlyEntries.length ? `
        ${monthlyEntries.map(([month, amount]) => {
          const percentage = highestMonthlyExpense
            ? amount / highestMonthlyExpense * 100
            : 0;

          const date = new Date(`${month}-01T00:00:00`);

          const label = date.toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric'
          });

          return `
            <div style="margin:14px 0;">
              <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                <span>${esc(label)}</span>
                <strong>${money(amount)}</strong>
              </div>
              <div style="height:8px;background:var(--glass);border-radius:8px;overflow:hidden;">
                <div style="height:100%;width:${percentage}%;background:var(--gold);border-radius:8px;"></div>
              </div>
            </div>
          `;
        }).join('')}
      ` : `
        <div class="vv-empty">Monthly trends will appear when expenses with valid dates are recorded.</div>
      `}
    </div>

    <div class="vv-panel">
      <h2>Maintenance work-order status</h2>

      ${maintenance.length ? `
        ${maintenanceStatusCounts.map(item => `
          <div class="vv-statline">
            <span>${esc(titleCase(item.status.replace('_', ' ')))}</span>
            <strong>${number(item.count)}</strong>
          </div>
        `).join('')}
      ` : `
        <div class="vv-empty">No maintenance work orders have been recorded yet.</div>
      `}
    </div>

    <div class="vv-panel">
      <h2>Fleet mileage overview</h2>

      <div class="vv-statline">
        <span>Total recorded mileage</span>
        <strong>${number(totalMileage)} km</strong>
      </div>

      <div class="vv-statline">
        <span>Average mileage per vehicle</span>
        <strong>${number(averageMileage)} km</strong>
      </div>

      <div class="vv-statline">
        <span>Vehicles with mileage recorded</span>
        <strong>${number(
          vehicles.filter(v => Number(v.currentMileage) > 0).length
        )}</strong>
      </div>
    </div>

    <div class="vv-panel">
      <h2>Reporting notes</h2>
      <div class="vv-empty">
        Reports use currently stored vehicle, expense and maintenance records.
        Maintenance work-order costs are shown separately from operating expense
        entries to avoid automatically adding the same cost twice.
        Historical utilisation, trip activity and fuel-efficiency reporting
        require additional data sources.
      </div>
    </div>
  `;
}

  function importsPage() {
    return `
      ${pageHead('Data Imports', 'Import vehicle records from a CSV file.')}
      <div class="vv-panel">
        <h2>Upload CSV</h2>
        <p class="vv-muted">
          Required columns: registrationNumber, make, model.
          Optional: vin, version, fuelType, transmission, vehicleType,
          acquisitionDate, acquisitionCost, currentMileage, status.
        </p>
        <div class="vv-toolbar">
          <input type="file" id="vvCsvFile" class="vv-input" accept=".csv,text/csv">
          <button class="vv-btn primary" data-action="preview-csv">Preview CSV</button>
        </div>
        <div id="vvCsvPreview" class="vv-muted">No file selected.</div>
      </div>`;
  }

  function settingsPage() {
    const org = state.organisation || {};
    const user = state.user || {};

    return `
      ${pageHead('Settings', 'Account and organisation information from your authenticated session.')}
      <div class="vv-panel">
        <h2>Account</h2>
        <div class="vv-statline"><span>Name</span><strong>${esc(user.name || user.fullName || 'â€”')}</strong></div>
        <div class="vv-statline"><span>Email</span><strong>${esc(user.email || 'â€”')}</strong></div>
        <div class="vv-statline"><span>Role</span><strong>${esc(user.role || 'â€”')}</strong></div>
      </div>
      <div class="vv-panel">
        <h2>Organisation</h2>
        <div class="vv-statline"><span>Name</span><strong>${esc(org.name || org.organisationName || 'â€”')}</strong></div>
        <div class="vv-statline"><span>Type</span><strong>${esc(org.type || org.organisationType || 'â€”')}</strong></div>
        <div class="vv-statline"><span>Organisation ID</span><strong>${esc(org._id || org.id || 'â€”')}</strong></div>
      </div>`;
  }

  const pages = {
    overview,
    vehicles: vehiclesPage,
    costs: costsPage,
    maintenance: maintenancePage,
    utilisation: utilisationPage,
    analytics: analyticsPage,
    imports: importsPage,
    settings: settingsPage
  };

  function setOriginalOverviewVisible(visible) {
    [
      '.page-heading',
      '.kpi-grid',
      '.content-grid',
      '.lower-grid',
      '.footer-note'
    ].forEach(selector => {
      const element = $(selector);
      if (element) {
        element.style.display = visible ? '' : 'none';
      }
    });
  }

  function updateOriginalOverview() {
    const total = state.vehicles.length;
    const c = counts();

    const kpis = $$('.kpi-card .kpi-value');

    if (kpis[0]) kpis[0].textContent = number(total);

    // These metrics need backend data that is not currently available.
    if (kpis[1]) kpis[1].textContent = '—';
    if (kpis[2]) kpis[2].textContent = '€ —';
    if (kpis[3]) kpis[3].textContent = '€ —';

    const statusValues = $$('.status-row .status-value');
    const statusCounts = [
      c.available,
      c.in_use,
      c.maintenance,
      c.inactive
    ];

    statusValues.forEach((element, index) => {
      element.textContent = number(statusCounts[index] || 0);
    });

    const emptyMessage = $('.status-empty');
    if (emptyMessage) {
      emptyMessage.style.display = total > 0 ? 'none' : '';
    }
  }

  function render() {
    const workspace = getWorkspace();
    const isOverview = state.page === 'overview';

    setOriginalOverviewVisible(isOverview);
    workspace.style.display = isOverview ? 'none' : '';

    if (isOverview) {
      updateOriginalOverview();
    } else {
      const renderer = pages[state.page] || overview;
      workspace.innerHTML = renderer();
    }

    setActiveNav(state.page);
  }

  function showModal(content) {
    $('#vvModalBackdrop')?.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'vvModalBackdrop';
    backdrop.className = 'vv-modal-backdrop';
    backdrop.innerHTML = `
      <div class="vv-modal" role="dialog" aria-modal="true">${content}</div>`;

    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) backdrop.remove();
    });

    document.body.appendChild(backdrop);
  }

  function vehicleForm(vehicle = {}) {
    const editing = Boolean(vehicle._id || vehicle.id);

    const fields = [
      ['registrationNumber','Registration number','text',true],
      ['vin','VIN','text',false],
      ['make','Make','text',true],
      ['model','Model','text',true],
      ['version','Version','text',false],
      ['vehicleType','Vehicle type','text',false],
      ['fuelType','Fuel type','text',false],
      ['transmission','Transmission','text',false],
      ['acquisitionDate','Acquisition date','date',false],
      ['acquisitionCost','Acquisition cost (â‚¬)','number',false],
      ['currentMileage','Current mileage (km)','number',false]
    ];

    const controls = fields.map(([key,label,type,required]) => `
      <div class="vv-field">
        <label for="vv_${key}">${label}${required ? ' *' : ''}</label>
        <input class="vv-input" id="vv_${key}" name="${key}" type="${type}"
          ${required ? 'required' : ''}
          ${type === 'number' ? 'min="0" step="any"' : ''}
          value="${esc(vehicle[key] ?? '')}">
      </div>`).join('');

    showModal(`
      <h2>${editing ? 'Edit vehicle' : 'Add vehicle'}</h2>
      <form id="vvVehicleForm">
        <div class="vv-form-grid">
          ${controls}
          <div class="vv-field">
            <label for="vv_status">Status</label>
            <select class="vv-select" id="vv_status" name="status">
              ${['available','in_use','maintenance','inactive','sold'].map(s =>
                `<option value="${s}" ${(vehicle.status || 'available') === s ? 'selected' : ''}>${esc(titleCase(s))}</option>`
              ).join('')}
            </select>
          </div>
        </div>
        <div class="vv-modal-actions">
          <button type="button" class="vv-btn" data-action="close-modal">Cancel</button>
          <button type="submit" class="vv-btn primary">${editing ? 'Save changes' : 'Create vehicle'}</button>
        </div>
      </form>`);

    $('#vvVehicleForm').addEventListener('submit', async event => {
      event.preventDefault();

      const form = new FormData(event.currentTarget);
      const data = Object.fromEntries(form.entries());

      ['acquisitionCost','currentMileage'].forEach(key => {
        data[key] = data[key] === '' ? 0 : Number(data[key]);
      });

      if (!data.acquisitionDate) data.acquisitionDate = null;

      const id = vehicle._id || vehicle.id;
      const submit = $('button[type="submit"]', event.currentTarget);
      submit.disabled = true;

      try {
        await request(
          id ? `${API.vehicles}/${encodeURIComponent(id)}` : API.vehicles,
          {
            method: id ? 'PUT' : 'POST',
            body: JSON.stringify(data)
          }
        );

        $('#vvModalBackdrop')?.remove();
        await loadVehicles();
        render();
        notify(id ? 'Vehicle updated.' : 'Vehicle created.', 'success');
      } catch (error) {
        notify(error.message, 'error');
        submit.disabled = false;
      }
    });
  }
    function expenseForm(expense = {}) {
    const editing = Boolean(expense._id || expense.id);
    const expenseId = expense._id || expense.id;

    const currentVehicleId =
      expense.vehicleId && typeof expense.vehicleId === 'object'
        ? expense.vehicleId._id
        : expense.vehicleId || '';

    const categories = [
      'fuel', 'insurance', 'maintenance', 'repairs',
      'tyres', 'tax', 'tolls', 'parking', 'other'
    ];

    showModal(`
      <h2>${editing ? 'Edit expense' : 'Add expense'}</h2>

      <form id="vvExpenseForm">
        <div class="vv-form-grid">
          <div class="vv-field">
            <label for="vv_expenseCategory">Category *</label>
            <select class="vv-select" id="vv_expenseCategory"
              name="category" required>
              ${categories.map(category => `
                <option value="${category}"
                  ${expense.category === category ? 'selected' : ''}>
                  ${esc(titleCase(category))}
                </option>
              `).join('')}
            </select>
          </div>

          <div class="vv-field">
            <label for="vv_expenseAmount">Amount (€) *</label>
            <input class="vv-input" id="vv_expenseAmount"
              name="amount" type="number" min="0.01"
              step="0.01" required
              value="${esc(expense.amount ?? '')}">
          </div>

          <div class="vv-field">
            <label for="vv_expenseDate">Expense date *</label>
            <input class="vv-input" id="vv_expenseDate"
              name="expenseDate" type="date" required
              value="${expense.expenseDate
                ? esc(new Date(expense.expenseDate).toISOString().slice(0, 10))
                : new Date().toISOString().slice(0, 10)}">
          </div>

          <div class="vv-field">
            <label for="vv_expenseVehicle">Vehicle</label>
            <select class="vv-select" id="vv_expenseVehicle"
              name="vehicleId">
              <option value="">General fleet expense</option>
              ${state.vehicles.map(vehicle => {
                const id = vehicle._id || vehicle.id;
                return `
                  <option value="${esc(id)}"
                    ${String(currentVehicleId) === String(id) ? 'selected' : ''}>
                    ${esc(vehicle.registrationNumber)} — ${esc(vehicle.make)} ${esc(vehicle.model)}
                  </option>`;
              }).join('')}
            </select>
          </div>

          <div class="vv-field">
            <label for="vv_expenseSupplier">Supplier</label>
            <input class="vv-input" id="vv_expenseSupplier"
              name="supplier" type="text"
              value="${esc(expense.supplier || '')}">
          </div>

          <div class="vv-field">
            <label for="vv_expenseReference">Reference number</label>
            <input class="vv-input" id="vv_expenseReference"
              name="referenceNumber" type="text"
              value="${esc(expense.referenceNumber || '')}">
          </div>

          <div class="vv-field">
            <label for="vv_expenseMileage">Mileage (km)</label>
            <input class="vv-input" id="vv_expenseMileage"
              name="mileage" type="number" min="0" step="1"
              value="${esc(expense.mileage ?? '')}">
          </div>

          <div class="vv-field">
            <label for="vv_expenseNotes">Notes</label>
            <input class="vv-input" id="vv_expenseNotes"
              name="notes" type="text"
              value="${esc(expense.notes || '')}">
          </div>
        </div>

        <div class="vv-modal-actions">
          <button type="button" class="vv-btn"
            data-action="close-modal">Cancel</button>
          <button type="submit" class="vv-btn primary">
            ${editing ? 'Save changes' : 'Save expense'}
          </button>
        </div>
      </form>
    `);

    $('#vvExpenseForm').addEventListener('submit', async event => {
      event.preventDefault();

      const form = new FormData(event.currentTarget);
      const data = Object.fromEntries(form.entries());

      data.amount = Number(data.amount);
      data.mileage = data.mileage === '' ? null : Number(data.mileage);
      data.vehicleId = data.vehicleId || null;

      const submit = $('button[type="submit"]', event.currentTarget);
      submit.disabled = true;

      try {
        await request(
          editing
            ? `${API.expenses}/${encodeURIComponent(expenseId)}`
            : API.expenses,
          {
            method: editing ? 'PUT' : 'POST',
            body: JSON.stringify(data)
          }
        );

        $('#vvModalBackdrop')?.remove();
        await loadExpenses();
        render();

        notify(editing ? 'Expense updated.' : 'Expense recorded.', 'success');
      } catch (error) {
        notify(error.message, 'error');
        submit.disabled = false;
      }
    });
  }
  
function maintenanceForm(item = {}) {
  const editing = Boolean(item._id || item.id);
  const maintenanceId = item._id || item.id;

  const currentVehicleId =
    item.vehicleId && typeof item.vehicleId === 'object'
      ? item.vehicleId._id
      : item.vehicleId || '';

  const types = [
    'routine_service',
    'oil_change',
    'tyres',
    'brakes',
    'repair',
    'inspection',
    'other'
  ];

  const statuses = [
    'scheduled',
    'in_progress',
    'completed',
    'cancelled'
  ];

  showModal(`
    <h2>${editing ? 'Edit maintenance' : 'Add maintenance'}</h2>

    <form id="vvMaintenanceForm">
      <div class="vv-form-grid">

        <div class="vv-field">
          <label for="vv_maintenanceVehicle">Vehicle *</label>
          <select class="vv-select" id="vv_maintenanceVehicle"
            name="vehicleId" required>
            <option value="">Select vehicle</option>
            ${state.vehicles.map(vehicle => {
              const id = vehicle._id || vehicle.id;
              return `
                <option value="${esc(id)}"
                  ${String(currentVehicleId) === String(id) ? 'selected' : ''}>
                  ${esc(vehicle.registrationNumber)} — ${esc(vehicle.make)} ${esc(vehicle.model)}
                </option>`;
            }).join('')}
          </select>
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceType">Maintenance type *</label>
          <select class="vv-select" id="vv_maintenanceType"
            name="type" required>
            ${types.map(type => `
              <option value="${type}"
                ${(item.type || 'routine_service') === type ? 'selected' : ''}>
                ${esc(titleCase(type.replace(/_/g, ' ')))}
              </option>
            `).join('')}
          </select>
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceDescription">Description *</label>
          <input class="vv-input" id="vv_maintenanceDescription"
            name="description" type="text" required
            value="${esc(item.description || '')}">
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceStatus">Status</label>
          <select class="vv-select" id="vv_maintenanceStatus"
            name="status">
            ${statuses.map(status => `
              <option value="${status}"
                ${(item.status || 'scheduled') === status ? 'selected' : ''}>
                ${esc(titleCase(status.replace(/_/g, ' ')))}
              </option>
            `).join('')}
          </select>
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceScheduled">Scheduled date *</label>
          <input class="vv-input" id="vv_maintenanceScheduled"
            name="scheduledDate" type="date" required
            value="${item.scheduledDate
              ? esc(new Date(item.scheduledDate).toISOString().slice(0, 10))
              : new Date().toISOString().slice(0, 10)}">
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceCompleted">Completed date</label>
          <input class="vv-input" id="vv_maintenanceCompleted"
            name="completedDate" type="date"
            value="${item.completedDate
              ? esc(new Date(item.completedDate).toISOString().slice(0, 10))
              : ''}">
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceMileage">Mileage (km)</label>
          <input class="vv-input" id="vv_maintenanceMileage"
            name="mileage" type="number" min="0" step="1"
            value="${esc(item.mileage ?? '')}">
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceCost">Cost (€)</label>
          <input class="vv-input" id="vv_maintenanceCost"
            name="cost" type="number" min="0" step="0.01"
            value="${esc(item.cost ?? 0)}">
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceSupplier">Supplier</label>
          <input class="vv-input" id="vv_maintenanceSupplier"
            name="supplier" type="text"
            value="${esc(item.supplier || '')}">
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceReference">Reference number</label>
          <input class="vv-input" id="vv_maintenanceReference"
            name="referenceNumber" type="text"
            value="${esc(item.referenceNumber || '')}">
        </div>

        <div class="vv-field">
          <label for="vv_maintenanceNotes">Notes</label>
          <input class="vv-input" id="vv_maintenanceNotes"
            name="notes" type="text"
            value="${esc(item.notes || '')}">
        </div>

      </div>

      <div class="vv-modal-actions">
        <button type="button" class="vv-btn"
          data-action="close-modal">Cancel</button>
        <button type="submit" class="vv-btn primary">
          ${editing ? 'Save changes' : 'Save maintenance'}
        </button>
      </div>
    </form>
  `);

  $('#vvMaintenanceForm').addEventListener('submit', async event => {
    event.preventDefault();

    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.entries());

    data.mileage = data.mileage === '' ? null : Number(data.mileage);
    data.cost = data.cost === '' ? 0 : Number(data.cost);
    data.completedDate = data.completedDate || null;

    const submit = $('button[type="submit"]', event.currentTarget);
    submit.disabled = true;

    try {
      await request(
        editing
          ? `${API.maintenance}/${encodeURIComponent(maintenanceId)}`
          : API.maintenance,
        {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify(data)
        }
      );

      $('#vvModalBackdrop')?.remove();
      await loadMaintenance();
      render();

      notify(
        editing ? 'Maintenance record updated.' : 'Maintenance record created.',
        'success'
      );
    } catch (error) {
      notify(error.message, 'error');
      submit.disabled = false;
    }
  });
}

  async function deleteVehicle(id) {
    const vehicle = state.vehicles.find(
      v => String(v._id || v.id) === String(id)
    );

    if (!vehicle) return notify('Vehicle not found.', 'error');

    if (!window.confirm(
      `Delete ${vehicle.registrationNumber || 'this vehicle'}? This cannot be undone.`
    )) return;

    try {
      await request(`${API.vehicles}/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });

      await loadVehicles();
      render();
      notify('Vehicle deleted.', 'success');
    } catch (error) {
      notify(error.message, 'error');
    }
  }

async function deleteMaintenance(id) {
  const item = state.maintenance.find(
    record => String(record._id || record.id) === String(id)
  );

  if (!item) {
    return notify('Maintenance record not found.', 'error');
  }

  if (!window.confirm(
    'Delete this maintenance record? This cannot be undone.'
  )) return;

  try {
    await request(`${API.maintenance}/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });

    await loadMaintenance();
    render();
    notify('Maintenance record deleted.', 'success');
  } catch (error) {
    notify(error.message, 'error');
  }
}

    async function deleteExpense(id) {
    const expense = state.expenses.find(
      item => String(item._id || item.id) === String(id)
    );

    if (!expense) return notify('Expense not found.', 'error');

    if (!window.confirm('Delete this expense? This cannot be undone.')) return;

    try {
      await request(`${API.expenses}/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });

      await loadExpenses();
      render();
      notify('Expense deleted.', 'success');
    } catch (error) {
      notify(error.message, 'error');
    }
  }

  
  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    let afterQuote = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];

      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          quoted = false;
          afterQuote = true;
        } else {
          cell += ch;
        }
        continue;
      }

      if (afterQuote && ch !== ',' && ch !== '\n' && ch !== '\r' && ch !== ' ' && ch !== '\t') {
        throw new Error('Malformed CSV: unexpected characters after a closing quote.');
      }

      if (ch === '"' && cell === '' && !afterQuote) {
        quoted = true;
      } else if (ch === ',' ) {
        row.push(cell);
        cell = '';
        afterQuote = false;
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;

        row.push(cell);

        if (row.some(value => value.trim())) {
          rows.push(row);
        }

        row = [];
        cell = '';
        afterQuote = false;
      } else if (!afterQuote) {
        cell += ch;
      }
    }

    if (quoted) {
      throw new Error('Malformed CSV: an opening quote was never closed.');
    }

    row.push(cell);

    if (row.some(value => value.trim())) {
      rows.push(row);
    }

    if (rows.length < 2) {
      throw new Error('CSV must contain a header and at least one data row.');
    }

    const headers = rows.shift().map(header =>
      header.trim().replace(/^\uFEFF/, '')
    );

    if (headers.some(header => !header)) {
      throw new Error('CSV contains an empty column heading.');
    }

    const duplicates = headers.filter(
      (header, index) => headers.indexOf(header) !== index
    );

    if (duplicates.length) {
      throw new Error(
        `Duplicate CSV columns: ${[...new Set(duplicates)].join(', ')}`
      );
    }

    const allowedHeaders = [
      'registrationNumber',
      'vin',
      'make',
      'model',
      'version',
      'fuelType',
      'transmission',
      'vehicleType',
      'acquisitionDate',
      'acquisitionCost',
      'currentMileage',
      'status'
    ];

    const unknownHeaders = headers.filter(
      header => !allowedHeaders.includes(header)
    );

    if (unknownHeaders.length) {
      throw new Error(
        `Unsupported CSV columns: ${unknownHeaders.join(', ')}`
      );
    }

    const missing = [
      'registrationNumber',
      'make',
      'model'
    ].filter(header => !headers.includes(header));

    if (missing.length) {
      throw new Error(
        `Missing required CSV columns: ${missing.join(', ')}`
      );
    }

    return rows.map((values, index) => {
      if (values.length !== headers.length) {
        throw new Error(
          `CSV row ${index + 2} has ${values.length} values; expected ${headers.length}.`
        );
      }

      return Object.fromEntries(
        headers.map((header, i) => [
          header,
          values[i].trim()
        ])
      );
    });
  }

  let csvRows = [];
  let csvValidation = [];

  function validateCsvRows(rows) {
    const existingVehicles = state.vehicles || [];

    const existingRegistrations = new Set(
      existingVehicles.map(vehicle =>
        String(vehicle.registrationNumber || '').trim().toUpperCase()
      )
    );

    const existingVins = new Set(
      existingVehicles
        .map(vehicle => String(vehicle.vin || '').trim().toUpperCase())
        .filter(Boolean)
    );

    const seenRegistrations = new Set();
    const seenVins = new Set();

    const validStatuses = [
      'available',
      'in_use',
      'maintenance',
      'sold',
      'inactive'
    ];

    return rows.map((source, index) => {
      const row = { ...source };
      const errors = [];

      row.registrationNumber = String(
        row.registrationNumber || ''
      ).trim().toUpperCase();

      row.vin = String(row.vin || '').trim().toUpperCase();
      row.make = String(row.make || '').trim();
      row.model = String(row.model || '').trim();

      if (!row.registrationNumber) {
        errors.push('Registration number is required.');
      }

      if (!row.make) {
        errors.push('Make is required.');
      }

      if (!row.model) {
        errors.push('Model is required.');
      }

      if (row.registrationNumber) {
        if (existingRegistrations.has(row.registrationNumber)) {
          errors.push('Registration number already exists in this organisation.');
        } else if (seenRegistrations.has(row.registrationNumber)) {
          errors.push('Duplicate registration number in this CSV.');
        }

        seenRegistrations.add(row.registrationNumber);
      }

      if (row.vin) {
        if (existingVins.has(row.vin)) {
          errors.push('VIN already exists in this organisation.');
        } else if (seenVins.has(row.vin)) {
          errors.push('Duplicate VIN in this CSV.');
        }

        seenVins.add(row.vin);
      }

      ['acquisitionCost', 'currentMileage'].forEach(field => {
        if (row[field] !== undefined && row[field] !== '') {
          const value = Number(row[field]);

          if (!Number.isFinite(value) || value < 0) {
            errors.push(`${field} must be a non-negative number.`);
          } else {
            row[field] = value;
          }
        } else {
          delete row[field];
        }
      });

      if (row.acquisitionDate) {
        const date = new Date(row.acquisitionDate);

        if (Number.isNaN(date.getTime())) {
          errors.push('Acquisition date is invalid.');
        }
      } else {
        delete row.acquisitionDate;
      }

      if (row.status) {
        row.status = row.status.toLowerCase().trim().replace(/\s+/g, '_');

        if (!validStatuses.includes(row.status)) {
          errors.push(
            `Invalid status "${row.status}". Allowed: ${validStatuses.join(', ')}.`
          );
        }
      } else {
        delete row.status;
      }

      return {
        rowNumber: index + 2,
        row,
        errors,
        valid: errors.length === 0
      };
    });
  }

  async function previewCsv() {
    const file = $('#vvCsvFile')?.files?.[0];

    if (!file) {
      return notify('Choose a CSV file first.', 'error');
    }

    try {
      csvRows = parseCsv(await file.text());
      csvValidation = validateCsvRows(csvRows);

      const validCount = csvValidation.filter(item => item.valid).length;
      const invalidCount = csvValidation.length - validCount;

      const preview = $('#vvCsvPreview');

      preview.innerHTML = `
        <div class="vv-grid">
          <div class="vv-card">
            <div class="vv-kpi-label">Total Rows</div>
            <div class="vv-kpi-value">${number(csvRows.length)}</div>
          </div>
          <div class="vv-card">
            <div class="vv-kpi-label">Valid Rows</div>
            <div class="vv-kpi-value">${number(validCount)}</div>
          </div>
          <div class="vv-card">
            <div class="vv-kpi-label">Invalid Rows</div>
            <div class="vv-kpi-value">${number(invalidCount)}</div>
          </div>
        </div>

        <h3 style="margin-top:20px;">Import preview (first 10 rows)</h3>

        <div class="vv-table-wrap">
          <table class="vv-table">
            <thead>
              <tr>
                <th>CSV Row</th>
                <th>Registration</th>
                <th>Vehicle</th>
                <th>Validation</th>
                <th>Issues</th>
              </tr>
            </thead>
            <tbody>
              ${csvValidation.slice(0, 10).map(item => `
                <tr>
                  <td>${item.rowNumber}</td>
                  <td>${esc(item.row.registrationNumber || '—')}</td>
                  <td>${esc(`${item.row.make || ''} ${item.row.model || ''}`.trim() || '—')}</td>
                  <td>
                    <span class="vv-status ${item.valid ? 'available' : 'maintenance'}">
                      ${item.valid ? 'Valid' : 'Invalid'}
                    </span>
                  </td>
                  <td>${esc(item.errors.join(' ' ) || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <p class="vv-muted" style="margin-top:12px;">
          Only valid rows will be imported. Invalid rows will be skipped.
        </p>

        <div style="margin-top:14px;">
          ${validCount ? button(`Import ${validCount} valid rows`, 'import-csv', true) : ''}
        </div>
      `;
    } catch (error) {
      csvRows = [];
      csvValidation = [];

      const preview = $('#vvCsvPreview');

      if (preview) {
        preview.textContent = error.message;
      }

      notify(error.message, 'error');
    }
  }

  async function importCsv() {
    if (!csvValidation.length) {
      return notify('Preview a valid CSV first.', 'error');
    }

    const validRows = csvValidation.filter(item => item.valid);

    if (!validRows.length) {
      return notify('There are no valid rows to import.', 'error');
    }

    if (!window.confirm(
      `Import ${validRows.length} valid vehicle records? Invalid rows will be skipped.`
    )) return;

    let success = 0;
    const failures = [];

    for (const item of validRows) {
      try {
        await request(API.vehicles, {
          method: 'POST',
          body: JSON.stringify(item.row)
        });

        success++;
      } catch (error) {
        failures.push(
          `CSV row ${item.rowNumber}: ${error.message}`
        );
      }
    }

    await loadVehicles();
    render();

    const invalidCount = csvValidation.filter(item => !item.valid).length;
    const totalFailures = failures.length + invalidCount;

    notify(
      `Import finished: ${success} created, ${totalFailures} skipped or failed.`,
      totalFailures ? 'error' : 'success'
    );

    if (invalidCount || failures.length) {
      console.warn('VeloValue CSV import report:', {
        invalidRows: csvValidation
          .filter(item => !item.valid)
          .map(item => ({
            row: item.rowNumber,
            errors: item.errors
          })),
        importFailures: failures
      });
    }

    csvRows = [];
    csvValidation = [];
  }

  async function loadVehicles() {
    const payload = await request(API.vehicles);
    state.vehicles = Array.isArray(payload.vehicles)
      ? payload.vehicles
      : [];
  }
    async function loadExpenses() {
    const payload = await request(API.expenses);
    state.expenses = Array.isArray(payload.expenses)
      ? payload.expenses
      : [];
  }
  async function loadMaintenance() {
  const payload = await request(API.maintenance);
  state.maintenance = Array.isArray(payload.maintenance)
    ? payload.maintenance
    : [];
}
  function exportExpensesCsv() {
  const expenses = state.expenses || [];

  const filteredExpenses = expenses.filter(expense => {
    const vehicle = expense.vehicleId;

    const vehicleId = vehicle && typeof vehicle === 'object'
      ? String(vehicle._id || vehicle.id || '')
      : String(vehicle || '');

    const expenseDate = expense.expenseDate
      ? new Date(expense.expenseDate).toISOString().slice(0, 10)
      : '';

    return (
      (state.expenseCategory === 'all' ||
        expense.category === state.expenseCategory) &&
      (state.expenseVehicle === 'all' ||
        vehicleId === state.expenseVehicle) &&
      (!state.expenseFromDate ||
        (expenseDate && expenseDate >= state.expenseFromDate)) &&
      (!state.expenseToDate ||
        (expenseDate && expenseDate <= state.expenseToDate))
    );
  });

  if (!filteredExpenses.length) {
    notify('No expenses available to export.', 'error');
    return;
  }

  const categories = {
    fuel: 'Fuel',
    insurance: 'Insurance',
    maintenance: 'Maintenance',
    repairs: 'Repairs',
    tyres: 'Tyres',
    tax: 'Tax',
    tolls: 'Tolls',
    parking: 'Parking',
    other: 'Other'
  };

  const columns = [
    'Date',
    'Category',
    'Vehicle',
    'Supplier',
    'Reference Number',
    'Mileage (km)',
    'Amount (EUR)',
    'Notes'
  ];

  const escapeCsv = value =>
    `"${String(value ?? '').replace(/"/g, '""')}"`;

  const rows = filteredExpenses.map(expense => {
    const vehicle = expense.vehicleId;

    const vehicleName = vehicle && typeof vehicle === 'object'
      ? `${vehicle.registrationNumber || ''} ${vehicle.make || ''} ${vehicle.model || ''}`.trim()
      : 'General';

    return [
      expense.expenseDate
        ? new Date(expense.expenseDate).toISOString().slice(0, 10)
        : '',
      categories[expense.category] || expense.category,
      vehicleName || 'General',
      expense.supplier || '',
      expense.referenceNumber || '',
      expense.mileage ?? '',
      expense.amount ?? '',
      expense.notes || ''
    ].map(escapeCsv).join(',');
  });

  const csv = '\uFEFF' + [
    columns.map(escapeCsv).join(','),
    ...rows
  ].join('\r\n');

  const blob = new Blob([csv], {
    type: 'text/csv;charset=utf-8;'
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = `velovalue-fleet-expenses-${new Date().toISOString().slice(0, 10)}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  notify(`${filteredExpenses.length} expenses exported successfully.`);
}

  async function loadSession() {
  const payload = await request(API.me);
  const session = payload.data || payload;

  state.user = session.user || session.identity || session;

  const organisations =
    session.organisations || session.organizations || [];

  state.organisations = organisations.filter(org =>
    org.canAccessDashboard &&
    (org.organisationStatus === 'active' || org.status === 'active')
  );

  state.organisation =
    session.organisation ||
    state.organisations[0] ||
    null;

  fleetOrganisationId =
    state.organisation?.organisationId ||
    state.organisation?._id ||
    state.organisation?.id ||
    null;

  if (!fleetOrganisationId) {
    throw new Error('No active Fleet organisation is available.');
  }

  renderTopbar();
}
function renderTopbar() {
  const orgName = $('#organisationName');
  const welcomeName = $('#welcomeOrganisationName');
  const avatar = $('#userAvatar');
  const options = $('#organisationOptions');

  const organisation = state.organisation || {};
  const user = state.user || {};

  if (orgName) {
    orgName.textContent =
      organisation.organisationName ||
      organisation.name ||
      'Organisation';
  }
  if (welcomeName) {
  welcomeName.textContent =
    organisation.organisationName ||
    organisation.name ||
    'Organisation';
}

  if (avatar) {
    const name = user.name || user.fullName || user.email || '';
    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part[0])
      .join('')
      .toUpperCase();

    avatar.textContent = initials || '—';
    avatar.title = user.name || user.email || 'User';
  }

  if (options) {
    options.innerHTML = state.organisations.map(org => {
      const id = org.organisationId || org._id || org.id;
      const name = org.organisationName || org.name || 'Organisation';
      const role = org.role || 'Member';
      const active = String(id) === String(fleetOrganisationId);

      return `
        <button
          type="button"
          class="organisation-option ${active ? 'active' : ''}"
          data-action="switch-organisation:${esc(id)}"
        >
          <span class="organisation-option-name">${esc(name)}</span>
          <span class="organisation-option-meta">
            ${esc(role)} ${active ? '· Current' : ''}
          </span>
        </button>
      `;
    }).join('') || '<div class="notification-empty">No organisations available.</div>';
  }
}

async function switchOrganisation(id) {
  const organisation = state.organisations.find(org =>
    String(org.organisationId || org._id || org.id) === String(id)
  );

  if (!organisation) return;

  fleetOrganisationId =
    organisation.organisationId ||
    organisation._id ||
    organisation.id;

  state.organisation = organisation;

  $('#organisationMenu').hidden = true;
  $('#organisationButton').setAttribute('aria-expanded', 'false');

  try {
    await loadVehicles();
    await loadExpenses();
    await loadMaintenance();
    renderTopbar();
    render();
    notify('Organisation switched successfully.');
  } catch (error) {
    console.error('Organisation switch failed:', error);
    notify(error.message || 'Could not switch organisation.');
  }
}

  async function logout() {
    try {
      await request(API.logout, { method: 'POST' });
    } finally {
      window.location.href = '/fleet/login.html';
    }
  }

  function pageFromLink(link) {
    const href = link.getAttribute('href') || '';
    const explicit = link.dataset.page;

    if (explicit && pages[explicit]) return explicit;
    if (/dashboard\.html$/.test(href)) return 'overview';

    const hash = href.startsWith('#') ? href.slice(1) : '';

    const map = {
      vehicles: 'vehicles',
      costs: 'costs',
      maintenance: 'maintenance',
      utilisation: 'utilisation',
      analytics: 'analytics',
      imports: 'imports',
      settings: 'settings'
    };

    if (map[hash]) return map[hash];

    const match = href.match(
      /#(vehicles|costs|maintenance|utilisation|analytics|imports|settings)$/
    );

    return match ? match[1] : null;
  }

  document.addEventListener('click', async event => {
    const nav = event.target.closest('.sidebar a, .sidebar [data-page]');

    if (nav) {
      const page = pageFromLink(nav);

      if (page) {
        event.preventDefault();
        state.page = page;
        render();
      }
    }

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    if (action === 'export-expenses') {
  exportExpensesCsv();
  return;
}
    if (action === 'clear-expense-filters') {
  state.expenseCategory = 'all';
  state.expenseVehicle = 'all';
  state.expenseFromDate = '';
  state.expenseToDate = '';
  render();
  return;
}
    if (action === 'toggle-organisation-menu') {
  const menu = $('#organisationMenu');
  const button = $('#organisationButton');

  menu.hidden = !menu.hidden;
  button.setAttribute('aria-expanded', String(!menu.hidden));
  $('#notificationPanel').hidden = true;
  $('#notificationButton').setAttribute('aria-expanded', 'false');
  return;
}

if (action === 'toggle-notifications') {
  const panel = $('#notificationPanel');
  const button = $('#notificationButton');

  panel.hidden = !panel.hidden;
  button.setAttribute('aria-expanded', String(!panel.hidden));
  $('#organisationMenu').hidden = true;
  $('#organisationButton').setAttribute('aria-expanded', 'false');
  return;
}

if (action.startsWith('switch-organisation:')) {
  await switchOrganisation(action.slice('switch-organisation:'.length));
  return;
}

    if (action === 'add-vehicle') {
  vehicleForm();
  } else if (action === 'add-maintenance') {
  if (!state.vehicles.length) {
    notify('Add a vehicle before creating a maintenance record.', 'error');
  } else {
    maintenanceForm();
  }
} else if (action.startsWith('edit-maintenance:')) {
  const id = action.slice('edit-maintenance:'.length);
  const item = state.maintenance.find(
    record => String(record._id || record.id) === id
  );
  if (item) maintenanceForm(item);
} else if (action.startsWith('delete-maintenance:')) {
  await deleteMaintenance(action.slice('delete-maintenance:'.length));
} else if (action === 'add-expense') {
  expenseForm();
} else if (action.startsWith('edit-expense:')) {
  const id = action.slice('edit-expense:'.length);
  const expense = state.expenses.find(
    item => String(item._id || item.id) === id
  );
  if (expense) expenseForm(expense);
} else if (action.startsWith('delete-expense:')) {
  await deleteExpense(action.slice('delete-expense:'.length));
    } else if (action === 'close-modal') {
      $('#vvModalBackdrop')?.remove();
    } else if (action === 'preview-csv') {
      await previewCsv();
    } else if (action === 'import-csv') {
      await importCsv();
    } else if (action === 'logout') {
      await logout();
    } else if (action.startsWith('edit:')) {
      const id = action.slice(5);
      const vehicle = state.vehicles.find(
        v => String(v._id || v.id) === id
      );
      if (vehicle) vehicleForm(vehicle);
    } else if (action.startsWith('delete:')) {
      await deleteVehicle(action.slice(7));
    }
  });

  document.addEventListener('input', event => {
    if (event.target.id === 'vvVehicleSearch') {
      state.query = event.target.value;
      render();

      const input = $('#vvVehicleSearch');
      input?.focus();
      input?.setSelectionRange(state.query.length, state.query.length);
    }
  });

  document.addEventListener('change', event => {
  const id = event.target.id;

  if (id === 'vvStatusFilter') {
    state.status = event.target.value;
    render();
  }

  if (id === 'vvExpenseCategoryFilter') {
    state.expenseCategory = event.target.value;
    render();
  }

  if (id === 'vvExpenseVehicleFilter') {
    state.expenseVehicle = event.target.value;
    render();
  }

  if (id === 'vvExpenseFromDate') {
    state.expenseFromDate = event.target.value;
    render();
  }

  if (id === 'vvExpenseToDate') {
    state.expenseToDate = event.target.value;
    render();
  }
});

  async function init() {
    injectStyles();

    try {
            await loadSession();
      await loadVehicles();

      try {
        await loadExpenses();
      } catch (error) {
        console.error('Unable to load Fleet expenses:', error);
        state.expenses = [];
      }
      try {
        await loadMaintenance();
        } catch (error) {
        console.error('Unable to load Fleet maintenance:', error);
        state.maintenance = [];
        }
      render();
    } catch (error) {
      if (!/Redirecting to login/.test(error.message)) {
        console.error('VeloValue Fleet dashboard:', error);

        const workspace = getWorkspace();
        setOriginalOverviewVisible(false);
        workspace.style.display = '';

        workspace.innerHTML = `
          ${pageHead('Fleet Overview', 'Unable to load your fleet data.')}
          <div class="vv-panel">
            <div class="vv-empty">
              ${esc(error.message)}
              <br><br>
              <button class="vv-btn" onclick="location.reload()">Retry</button>
            </div>
          </div>`;
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

