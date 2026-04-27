const DASHBOARD_API_URL = '/dashboard-data';

const NUMBER_COLUMNS = [
  'Total_Amount',
  'Total_Litres',
  'Total_Spend',
  'Average_Rate',
  'Spend_For_a_litre_For_Month',
  'Total_Revenue',
  'Cows_Milk_Litre',
  'Buffalo_Milk_Litre',
  'Cows_Milk_Revenue',
  'Buffalo_Milk_Revenue',
];

const tableBody = document.getElementById('tableBody');
const viewName = document.getElementById('viewName');
const requestText = document.getElementById('requestText');
const applyBtn = document.getElementById('applyBtn');
const refreshBtn = document.getElementById('refreshBtn');
const loadBackendBtn = document.getElementById('loadBackendBtn');
const downloadBtn = document.getElementById('downloadBtn');
const statusMessage = document.getElementById('statusMessage');
const backBtn = document.getElementById('backBtn');
const kpiTotalAmount = document.getElementById('kpiTotalAmount');
const kpiTotalLitres = document.getElementById('kpiTotalLitres');
const kpiTotalRevenue = document.getElementById('kpiTotalRevenue');
const kpiAverageRate = document.getElementById('kpiAverageRate');

let allRows = [];
let filteredRows = [];

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function toNumericRow(row) {
  const normalized = { ...row };
  for (const key of NUMBER_COLUMNS) {
    normalized[key] = Number(row[key] ?? 0);
  }
  normalized.Year_Month = String(row.Year_Month ?? '');
  return normalized;
}

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle('error', isError);
}

function calculateKpis(rows) {
  if (!rows.length) {
    return {
      totalAmount: 0,
      totalLitres: 0,
      totalRevenue: 0,
      averageRate: 0,
    };
  }

  const totals = rows.reduce(
    (acc, row) => {
      acc.totalAmount += row.Total_Amount;
      acc.totalLitres += row.Total_Litres;
      acc.totalRevenue += row.Total_Revenue;
      acc.averageRate += row.Average_Rate;
      return acc;
    },
    { totalAmount: 0, totalLitres: 0, totalRevenue: 0, averageRate: 0 },
  );

  totals.averageRate = totals.averageRate / rows.length;
  return totals;
}

function renderKpis(rows) {
  const kpis = calculateKpis(rows);
  kpiTotalAmount.textContent = formatCurrency(kpis.totalAmount);
  kpiTotalLitres.textContent = formatNumber(kpis.totalLitres);
  kpiTotalRevenue.textContent = formatCurrency(kpis.totalRevenue);
  kpiAverageRate.textContent = formatNumber(kpis.averageRate);
}

function renderTable(rows) {
  if (!rows.length) {
    tableBody.innerHTML = '<tr><td colspan="11">No rows found for this request.</td></tr>';
    return;
  }

  tableBody.innerHTML = rows
    .map((row) => `
      <tr>
        <td>${row.Year_Month}</td>
        <td>${formatCurrency(row.Total_Amount)}</td>
        <td>${formatNumber(row.Total_Litres)}</td>
        <td>${formatCurrency(row.Total_Spend)}</td>
        <td>${formatNumber(row.Average_Rate)}</td>
        <td>${formatNumber(row.Spend_For_a_litre_For_Month)}</td>
        <td>${formatCurrency(row.Total_Revenue)}</td>
        <td>${formatNumber(row.Cows_Milk_Litre)}</td>
        <td>${formatNumber(row.Buffalo_Milk_Litre)}</td>
        <td>${formatCurrency(row.Cows_Milk_Revenue)}</td>
        <td>${formatCurrency(row.Buffalo_Milk_Revenue)}</td>
      </tr>
    `)
    .join('');
}

function convertRowsToCSV(rows) {
  const headers = [
    'Year_Month',
    ...NUMBER_COLUMNS,
  ];

  const lines = [headers.join(',')];
  for (const row of rows) {
    const line = headers
      .map((key) => `"${String(row[key] ?? '').replace(/"/g, '""')}"`)
      .join(',');
    lines.push(line);
  }
  return lines.join('\n');
}

function downloadCSV(rows) {
  const csv = convertRowsToCSV(rows);
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `milk-dashboard-${Date.now()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function normalizePayloadToRows(payload) {
  if (Array.isArray(payload)) {
    return payload.map(toNumericRow);
  }
  if (Array.isArray(payload?.records)) {
    return payload.records.map(toNumericRow);
  }
  if (Array.isArray(payload?.rows)) {
    return payload.rows.map(toNumericRow);
  }
  return [];
}

async function loadFromBackend() {
  const selectedView = viewName.value;
  const requestValue = requestText.value.trim();

  setStatus('Loading data from backend...');

  try {
    const endpoint = new URL(DASHBOARD_API_URL, window.location.origin);
    endpoint.searchParams.set('view', selectedView);
    if (requestValue) {
      endpoint.searchParams.set('request', requestValue);
    }

    const response = await fetch('https://getdashboarddata-933697606371.europe-west1.run.app', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    const payload = await response.json();
    if (typeof payload?.status === 'string' && payload.status.toLowerCase() !== 'success') {
      throw new Error(payload?.message || 'Backend status is not success');
    }

    const rows = normalizePayloadToRows(payload);
    allRows = rows;
    filteredRows = [...rows];
    renderKpis(filteredRows);
    renderTable(filteredRows);
    setStatus(rows.length
      ? `Loaded ${rows.length} rows from backend view "${selectedView}".`
      : `No rows returned for view "${selectedView}".`);
  } catch (error) {
    setStatus('Backend load failed. Please check API and view configuration.', true);
    allRows = [];
    filteredRows = [];
    renderKpis(filteredRows);
    renderTable(filteredRows);
    console.error(error);
  }
}

applyBtn.addEventListener('click', loadFromBackend);
refreshBtn.addEventListener('click', () => {
  requestText.value = '';
  loadFromBackend();
});
loadBackendBtn.addEventListener('click', loadFromBackend);
downloadBtn.addEventListener('click', () => downloadCSV(filteredRows));
backBtn.addEventListener('click', () => {
  window.location.href = 'index.html';
});

renderKpis(filteredRows);
renderTable(filteredRows);
setStatus('Loading backend data...');
loadFromBackend();
