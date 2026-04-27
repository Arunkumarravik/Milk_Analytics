const billText = document.getElementById('billText');
const fileInput = document.getElementById('fileInput');
const processBtn = document.getElementById('processBtn');
const dashboardBtn = document.getElementById('dashboardBtn');
const statusMessage = document.getElementById('statusMessage');
const spinner = document.getElementById('spinner');
const historyList = document.getElementById('historyList');
const detailsPanel = document.getElementById('detailsPanel');
const downloadJsonBtn = document.getElementById('downloadJsonBtn');
const downloadCsvBtn = document.getElementById('downloadCsvBtn');

const STORAGE_KEY = 'milkBillProcessingHistory';
let currentProcessedData = null;

function getHistory() {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored ? JSON.parse(stored) : [];
}

function saveHistory(history) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

function renderHistory() {
  const history = getHistory();
  historyList.innerHTML = '';

  if (!history.length) {
    historyList.innerHTML = '<p class="status-message">No processed bills yet.</p>';
    return;
  }

  history.forEach((item, index) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'history-item';
    row.innerHTML = `
      <div class="history-meta">
        <strong>${item.customer_name || 'Unknown customer'}</strong>
        <span>${new Date(item.date).toLocaleString()}</span>
      </div>
      <div class="history-meta">
        <span>Amount</span>
        <strong>${item.amount ?? 'N/A'}</strong>
      </div>
    `;

    row.addEventListener('click', () => showHistoryDetails(item));
    historyList.appendChild(row);
  });
}

function showHistoryDetails(item) {
  currentProcessedData = item;
  detailsPanel.textContent = JSON.stringify(item, null, 2);
}

function displayStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.style.color = isError ? '#fca5a5' : '#a5f3fc';
}

function setLoading(isLoading) {
  if (isLoading) {
    spinner.classList.remove('hidden');
    processBtn.disabled = true;
    processBtn.style.opacity = '0.75';
  } else {
    spinner.classList.add('hidden');
    processBtn.disabled = false;
    processBtn.style.opacity = '1';
  }
}

async function extractTextFromPDF(file) {
  // Placeholder for PDF text extraction logic.
  return Promise.resolve(`Extracted text from PDF: ${file.name}`);
}

async function extractTextFromImage(file) {
  // Placeholder for image text extraction logic.
  return Promise.resolve(`Extracted text from Image: ${file.name}`);
}

function convertToCSV(data) {
  if (!data) {
    return '';
  }

  if (typeof data === 'string') {
    return 'raw_text\n"' + data.replace(/"/g, '""') + '"';
  }

  const rows = Array.isArray(data) ? data : [data];
  const keys = Array.from(rows.reduce((acc, row) => {
    Object.keys(row || {}).forEach(key => acc.add(key));
    return acc;
  }, new Set()));

  const header = keys.join(',');
  const csvRows = rows.map(row => keys.map(key => {
    const value = row?.[key] ?? '';
    const formatted = typeof value === 'object' ? JSON.stringify(value) : String(value);
    return '"' + formatted.replace(/"/g, '""') + '"';
  }).join(','));

  return [header, ...csvRows].join('\n');
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

fileInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  displayStatus('Extracting text from uploaded file...');
  let extractedText = '';

  if (file.type === 'application/pdf') {
    extractedText = await extractTextFromPDF(file);
  } else if (file.type.startsWith('image/')) {
    extractedText = await extractTextFromImage(file);
  } else {
    extractedText = 'Unsupported file type. Please upload PDF or image.';
  }

  billText.value = extractedText;
  displayStatus('Text extracted successfully. Ready to process.');
});

processBtn.addEventListener('click', async () => {
  const rawText = billText.value.trim();

  if (!rawText) {
    displayStatus('Please provide the bill text before processing.', true);
    return;
  }

  setLoading(true);
  displayStatus('Processing bill...');

  try {
    const response = await fetch('https://loadtobackendmilk-933697606371.us-central1.run.app', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw_text: rawText }),
    });

    if (!response.ok) {
      throw new Error('API request failed');
    }

    const result = await response.json();
    const resolvedCustomerName = result.customer_name
      || result.top_payment?.name
      || result.records?.[0]?.name
      || 'Unknown';
    const resolvedAmount = result.amount
      ?? result.total_amount
      ?? result.summary?.total_amount
      ?? result.total
      ?? 'N/A';

    const entry = {
      id: Date.now(),
      date: new Date().toISOString(),
      customer_name: resolvedCustomerName,
      amount: resolvedAmount,
      raw_text: rawText,
      response: result,
    };

    const history = [entry, ...getHistory()].slice(0, 12);
    saveHistory(history);
    renderHistory();
    showHistoryDetails(entry);
    displayStatus('Data processed successfully');
  } catch (error) {
    console.error(error);
    displayStatus('Failed to process bill', true);
  } finally {
    setLoading(false);
  }
});

downloadJsonBtn.addEventListener('click', () => {
  if (!currentProcessedData) {
    displayStatus('No processed data available to download.', true);
    return;
  }
  const jsonString = JSON.stringify(currentProcessedData, null, 2);
  downloadFile(jsonString, 'milk-bill-data.json', 'application/json');
  displayStatus('JSON download started.');
});

downloadCsvBtn.addEventListener('click', () => {
  if (!currentProcessedData) {
    displayStatus('No processed data available to download.', true);
    return;
  }
  const csvString = convertToCSV(currentProcessedData.response || currentProcessedData);
  downloadFile(csvString, 'milk-bill-data.csv', 'text/csv');
  displayStatus('CSV download started.');
});

dashboardBtn.addEventListener('click', () => {
  window.location.href = 'dashboard.html';
});

renderHistory();
