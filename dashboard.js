const SUMMARY_API_URL = 'https://getdashboarddata-933697606371.europe-west1.run.app';
const TRANSACTION_API_URL = 'https://datebasedmilkoutput-933697606371.us-central1.run.app';

const loadOverallBtn = document.getElementById('loadOverallBtn');
const overallStatusMessage = document.getElementById('overallStatusMessage');
const overallTableBody = document.getElementById('overallTableBody');
const overallKpiTotalAmount = document.getElementById('overallKpiTotalAmount');
const overallKpiTotalLitres = document.getElementById('overallKpiTotalLitres');
const overallKpiTotalRevenue = document.getElementById('overallKpiTotalRevenue');
const overallKpiAverageRate = document.getElementById('overallKpiAverageRate');

const tableBody = document.getElementById('tableBody');
const startDateInput = document.getElementById('startDate');
const endDateInput = document.getElementById('endDate');
const applyBtn = document.getElementById('applyBtn');
const refreshBtn = document.getElementById('refreshBtn');
const downloadBtn = document.getElementById('downloadBtn');
const statusMessage = document.getElementById('statusMessage');
const backBtn = document.getElementById('backBtn');
const kpiTotalAmount = document.getElementById('kpiTotalAmount');
const kpiTotalLitres = document.getElementById('kpiTotalLitres');
const kpiTotalRevenue = document.getElementById('kpiTotalRevenue');
const kpiAverageRate = document.getElementById('kpiAverageRate');
const chartCanvas = document.getElementById('amountShiftChart');

let overallRows = [];
let filteredRows = [];
let amountShiftChart = null;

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

function setOverallStatus(message, isError = false) {
  overallStatusMessage.textContent = message;
  overallStatusMessage.classList.toggle('error', isError);
}

function setFilteredStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle('error', isError);
}

function getPayloadRecords(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (Array.isArray(payload?.records)) {
    return payload.records;
  }
  return [];
}

function normalizeOverallRecords(payload) {
  const records = getPayloadRecords(payload);
  return records.map((row) => {
    const totalAmount = Number(row.Total_Amount ?? row.total_amount ?? row.amount ?? 0);
    const totalLitres = Number(row.Total_Litres ?? row.total_litres ?? row.total_litre ?? 0);
    const totalSpend = Number(row.Total_Spend ?? row.total_spend ?? 0);
    const rawRevenue = Number(row.Total_Revenue ?? row.total_revenue ?? row.revenue ?? 0);
    const totalRevenue = rawRevenue || (totalAmount - totalSpend);
    const averageRate = Number(row.Average_Rate ?? row.average_rate ?? row.rate ?? 0);

    return {
      yearMonth: String(row.Year_Month ?? row.year_month ?? ''),
      totalAmount,
      totalLitres,
      totalRevenue,
      averageRate,
    };
  });
}

function calculateOverallSummary(records) {
  if (!records.length) {
    return { totalAmount: 0, totalLitres: 0, totalRevenue: 0, averageRate: 0 };
  }

  const totals = records.reduce(
    (acc, row) => {
      acc.totalAmount += row.totalAmount;
      acc.totalLitres += row.totalLitres;
      acc.totalRevenue += row.totalRevenue;
      acc.averageRate += row.averageRate;
      return acc;
    },
    { totalAmount: 0, totalLitres: 0, totalRevenue: 0, averageRate: 0 },
  );

  totals.averageRate = totals.averageRate / records.length;
  return totals;
}

function renderOverallKpis(summary) {
  overallKpiTotalAmount.textContent = formatCurrency(summary.totalAmount);
  overallKpiTotalLitres.textContent = formatNumber(summary.totalLitres);
  overallKpiTotalRevenue.textContent = formatCurrency(summary.totalRevenue);
  overallKpiAverageRate.textContent = formatNumber(summary.averageRate);
}

function renderOverallTable(records) {
  if (!records.length) {
    overallTableBody.innerHTML = '<tr><td colspan="5">No summary rows returned.</td></tr>';
    return;
  }

  overallTableBody.innerHTML = records
    .map((row) => `
      <tr>
        <td>${row.yearMonth}</td>
        <td>${formatCurrency(row.totalAmount)}</td>
        <td>${formatNumber(row.totalLitres)}</td>
        <td>${formatCurrency(row.totalRevenue)}</td>
        <td>${formatNumber(row.averageRate)}</td>
      </tr>
    `)
    .join('');
}

async function loadOverallSummary() {
  setOverallStatus('Loading all-period summary...');

  try {
    const response = await fetch(SUMMARY_API_URL, {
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

    overallRows = normalizeOverallRecords(payload);
    const summary = calculateOverallSummary(overallRows);
    renderOverallKpis(summary);
    renderOverallTable(overallRows);
    setOverallStatus(`Loaded ${overallRows.length} monthly summary row(s).`);
  } catch (error) {
    overallRows = [];
    renderOverallKpis({ totalAmount: 0, totalLitres: 0, totalRevenue: 0, averageRate: 0 });
    renderOverallTable([]);
    setOverallStatus('Failed to load all-period summary.', true);
    console.error(error);
  }
}

function normalizeFilteredRecords(payload) {
  const records = getPayloadRecords(payload);
  return records.map((row) => ({
    date: row.date || '',
    shift: row.shift || '',
    amount: Number(row.amount || 0),
    litre: Number(row.litre || 0),
    rate: Number(row.rate || 0),
  }));
}

function getDateRange() {
  const startDate = startDateInput.value;
  const endDate = endDateInput.value;

  if (!startDate || !endDate) {
    throw new Error('Please select both start date and end date.');
  }
  if (startDate > endDate) {
    throw new Error('Start date cannot be greater than end date.');
  }

  return { startDate, endDate };
}

function calculateFilteredSummaryFromRows(records) {
  if (!records.length) {
    return { total_amount: 0, total_litres: 0, average_rate: 0 };
  }

  const totals = records.reduce(
    (acc, row) => {
      acc.total_amount += Number(row.amount || 0);
      acc.total_litres += Number(row.litre || 0);
      acc.rate_sum += Number(row.rate || 0);
      return acc;
    },
    { total_amount: 0, total_litres: 0, rate_sum: 0 },
  );

  return {
    total_amount: totals.total_amount,
    total_litres: totals.total_litres,
    average_rate: totals.rate_sum / records.length,
  };
}

function renderFilteredKpis(summary) {
  const totalAmount = Number(summary?.total_amount || 0);
  const totalLitres = Number(summary?.total_litres || 0);
  const averageRate = Number(summary?.average_rate || 0);
  const totalRevenue = totalAmount;

  kpiTotalAmount.textContent = formatCurrency(totalAmount);
  kpiTotalLitres.textContent = formatNumber(totalLitres);
  kpiTotalRevenue.textContent = formatCurrency(totalRevenue);
  kpiAverageRate.textContent = formatNumber(averageRate);
}

function renderTransactionTable(records) {
  if (!records.length) {
    tableBody.innerHTML = '<tr><td colspan="5">No rows found for selected date range.</td></tr>';
    return;
  }

  tableBody.innerHTML = records
    .map((row) => `
      <tr>
        <td>${row.date || ''}</td>
        <td>${row.shift || ''}</td>
        <td>${formatCurrency(row.amount)}</td>
        <td>${formatNumber(row.litre)}</td>
        <td>${formatNumber(row.rate)}</td>
      </tr>
    `)
    .join('');
}

function buildChartRowsFromRecords(records) {
  const grouped = {};

  for (const row of records) {
    const dateKey = String(row.date || '');
    const shift = String(row.shift || '').toUpperCase();
    const amount = Number(row.amount || 0);

    if (!dateKey) continue;
    if (!grouped[dateKey]) {
      grouped[dateKey] = { MOR: 0, EVE: 0 };
    }

    if (shift.startsWith('MOR')) {
      grouped[dateKey].MOR += amount;
    } else if (shift.startsWith('EVE')) {
      grouped[dateKey].EVE += amount;
    }
  }

  return Object.keys(grouped)
    .sort()
    .map((date) => ({
      date,
      mor_amount: grouped[date].MOR,
      eve_amount: grouped[date].EVE,
    }));
}

function renderChart(chartRows) {
  const labels = chartRows.map((item) => item.date);
  const morData = chartRows.map((item) => Number(item.mor_amount || 0));
  const eveData = chartRows.map((item) => Number(item.eve_amount || 0));

  if (amountShiftChart) {
    amountShiftChart.destroy();
  }

  amountShiftChart = new Chart(chartCanvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Morning Shift Amount',
          data: morData,
          borderColor: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.2)',
          tension: 0.25,
          pointRadius: 3,
          pointHoverRadius: 5,
        },
        {
          label: 'Evening Shift Amount',
          data: eveData,
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.2)',
          tension: 0.25,
          pointRadius: 3,
          pointHoverRadius: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      scales: {
        x: {
          ticks: { color: '#cbd5e1' },
          grid: { color: 'rgba(226, 232, 240, 0.08)' },
        },
        y: {
          beginAtZero: true,
          ticks: { color: '#cbd5e1' },
          grid: { color: 'rgba(226, 232, 240, 0.08)' },
        },
      },
      plugins: {
        legend: {
          labels: { color: '#e2e8f0' },
        },
      },
    },
  });
}

function convertRowsToCSV(records) {
  const headers = ['date', 'shift', 'amount', 'litre', 'rate'];
  const lines = [headers.join(',')];

  for (const row of records) {
    const line = headers
      .map((key) => `"${String(row[key] ?? '').replace(/"/g, '""')}"`)
      .join(',');
    lines.push(line);
  }

  return lines.join('\n');
}

function downloadCSV(records) {
  const csv = convertRowsToCSV(records);
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `milk-transactions-${Date.now()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function loadFilteredTransactions() {
  if (!TRANSACTION_API_URL || TRANSACTION_API_URL.includes('YOUR_NEW_DATE_FILTER_FUNCTION_URL')) {
    setFilteredStatus('Set TRANSACTION_API_URL in dashboard.js after deploying the new date filter function.', true);
    return;
  }

  let dateRange;
  try {
    dateRange = getDateRange();
  } catch (error) {
    setFilteredStatus(error.message, true);
    return;
  }

  setFilteredStatus('Loading date-range transactions...');

  try {
    const endpoint = new URL(TRANSACTION_API_URL);
    endpoint.searchParams.set('start_date', dateRange.startDate);
    endpoint.searchParams.set('end_date', dateRange.endDate);

    const response = await fetch(endpoint.toString(), {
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

    filteredRows = normalizeFilteredRecords(payload);
    const summary = payload.summary || calculateFilteredSummaryFromRows(filteredRows);
    const chartRows = Array.isArray(payload?.chart) ? payload.chart : buildChartRowsFromRecords(filteredRows);

    renderFilteredKpis(summary);
    renderChart(chartRows);
    renderTransactionTable(filteredRows);
    setFilteredStatus(`Loaded ${filteredRows.length} row(s) from ${dateRange.startDate} to ${dateRange.endDate}.`);
  } catch (error) {
    filteredRows = [];
    renderFilteredKpis({ total_amount: 0, total_litres: 0, average_rate: 0 });
    renderTransactionTable(filteredRows);
    renderChart([]);
    setFilteredStatus('Failed to load date-range transactions.', true);
    console.error(error);
  }
}

function toInputDate(date) {
  return date.toISOString().slice(0, 10);
}

function initializeDateRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 6);
  startDateInput.value = toInputDate(start);
  endDateInput.value = toInputDate(end);
}

applyBtn.addEventListener('click', loadFilteredTransactions);
loadOverallBtn.addEventListener('click', loadOverallSummary);
refreshBtn.addEventListener('click', () => {
  initializeDateRange();
  loadOverallSummary();
  loadFilteredTransactions();
});
downloadBtn.addEventListener('click', () => downloadCSV(filteredRows));
backBtn.addEventListener('click', () => {
  window.location.href = 'index.html';
});

initializeDateRange();
renderOverallKpis({ totalAmount: 0, totalLitres: 0, totalRevenue: 0, averageRate: 0 });
renderOverallTable([]);
renderFilteredKpis({ total_amount: 0, total_litres: 0, average_rate: 0 });
renderTransactionTable([]);
renderChart([]);
setOverallStatus('Loading all-period summary...');
setFilteredStatus('Waiting for date-range backend function URL...');
loadOverallSummary();
