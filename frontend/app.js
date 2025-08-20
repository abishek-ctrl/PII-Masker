const uploadForm = document.getElementById('uploadForm');
const fileInput = document.getElementById('fileInput');
const resultsDiv = document.getElementById('results');
const entitiesList = document.getElementById('entitiesList');
const redactBtn = document.getElementById('redactBtn');
const downloadSection = document.getElementById('downloadSection');
const downloadLink = document.getElementById('downloadLink');
const loader = document.getElementById('loader');
const errorDiv = document.getElementById('error');

let detectedEntities = [];
let uploadedFile = null;

uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorDiv.classList.add('hidden');
  resultsDiv.classList.add('hidden');
  downloadSection.classList.add('hidden');
  loader.classList.remove('hidden');

  const file = fileInput.files[0];
  if (!file) return;
  uploadedFile = file;

  const formData = new FormData();
  formData.append('file', file);

  try {
    const res = await fetch('/analyze', {
      method: 'POST',
      body: formData
    });
    if (!res.ok) throw new Error('Failed to analyze document.');
    const data = await res.json();
    detectedEntities = data.entities;
    showEntities(detectedEntities);
    loader.classList.add('hidden');
    resultsDiv.classList.remove('hidden');
  } catch (err) {
    loader.classList.add('hidden');
    errorDiv.textContent = err.message;
    errorDiv.classList.remove('hidden');
  }
});

function showEntities(entities) {
  entitiesList.innerHTML = '';
  if (!entities.length) {
    entitiesList.innerHTML = '<div>No PII entities detected.</div>';
    redactBtn.disabled = true;
    return;
  }
  entities.forEach((entity, idx) => {
    const div = document.createElement('div');
    div.className = 'entity-item';
    div.innerHTML = `
      <input type="checkbox" class="entity-checkbox" id="entity${idx}" checked />
      <span class="entity-label">${entity.label}</span>
      <span>${entity.text}</span>
    `;
    entitiesList.appendChild(div);
  });
  redactBtn.disabled = false;
}

redactBtn.addEventListener('click', async () => {
  const checkboxes = document.querySelectorAll('.entity-checkbox');
  const selected = [];
  checkboxes.forEach((cb, idx) => {
    if (cb.checked) selected.push(detectedEntities[idx]);
  });
  if (!selected.length) {
    errorDiv.textContent = 'Select at least one entity to redact.';
    errorDiv.classList.remove('hidden');
    return;
  }
  errorDiv.classList.add('hidden');
  loader.classList.remove('hidden');
  resultsDiv.classList.add('hidden');

  const redactForm = new FormData();
  redactForm.append('file', uploadedFile);
  redactForm.append('entities_to_redact_json', JSON.stringify(selected));

  try {
    const res = await fetch('/redact', {
      method: 'POST',
      body: redactForm
    });
    if (!res.ok) throw new Error('Redaction failed.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    downloadLink.href = url;
    downloadLink.download = 'redacted_' + uploadedFile.name;
    loader.classList.add('hidden');
    downloadSection.classList.remove('hidden');
  } catch (err) {
    loader.classList.add('hidden');
    errorDiv.textContent = err.message;
    errorDiv.classList.remove('hidden');
  }
});
