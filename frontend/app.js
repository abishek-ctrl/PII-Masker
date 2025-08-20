// --- Preview and Drag-and-Drop Elements ---
const previewSection = document.getElementById('previewSection');
const originalPreview = document.getElementById('originalPreview');
const redactedPreview = document.getElementById('redactedPreview');
const tabOriginal = document.getElementById('tabOriginal');
const tabRedacted = document.getElementById('tabRedacted');
const dragArea = document.getElementById('dragArea');
const dragText = document.getElementById('dragText');

// --- Drag and Drop ---
if (dragArea) {
  ['dragenter', 'dragover'].forEach(evt => {
    dragArea.addEventListener(evt, e => {
      e.preventDefault();
      e.stopPropagation();
      dragArea.classList.add('dragover');
      dragText.textContent = 'Drop your file here!';
    });
  });
  ['dragleave', 'drop'].forEach(evt => {
    dragArea.addEventListener(evt, e => {
      e.preventDefault();
      e.stopPropagation();
      dragArea.classList.remove('dragover');
      dragText.textContent = 'Drag & drop PDF or DOCX here, or click to select';
    });
  });
  dragArea.addEventListener('drop', e => {
    const files = e.dataTransfer.files;
    if (files.length) {
      fileInput.files = files;
      showFilePreview(files[0]);
    }
  });
  dragArea.addEventListener('click', () => fileInput.click());
}

fileInput.addEventListener('change', e => {
  if (fileInput.files.length) {
    showFilePreview(fileInput.files[0]);
  }
});

function showFilePreview(file) {
  previewSection.classList.remove('hidden');
  originalPreview.innerHTML = '';
  redactedPreview.innerHTML = '';
  redactedPreview.classList.add('hidden');
  originalPreview.classList.remove('hidden');
  tabOriginal.classList.add('active');
  tabRedacted.classList.remove('active');
  if (file.name.endsWith('.pdf')) {
    const reader = new FileReader();
    reader.onload = function(e) {
      renderPDFPreview(e.target.result, originalPreview);
    };
    reader.readAsArrayBuffer(file);
  } else if (file.name.endsWith('.docx')) {
    const reader = new FileReader();
    reader.onload = function(e) {
      // Simple DOCX preview: show as plain text (for now)
      // For rich preview, integrate mammoth.js or similar
      const arr = new Uint8Array(e.target.result);
      let text = '';
      try {
        text = new TextDecoder().decode(arr);
      } catch {
        text = '[Preview not available]';
      }
      originalPreview.textContent = text.slice(0, 2000) || '[Preview not available]';
    };
    reader.readAsArrayBuffer(file);
  } else {
    originalPreview.textContent = '[Preview not available]';
  }
}

function renderPDFPreview(arrayBuffer, container) {
  container.innerHTML = '';
  pdfjsLib.getDocument({data: arrayBuffer}).promise.then(pdf => {
    // Render first 2 pages for preview
    const numPages = Math.min(pdf.numPages, 2);
    for (let i = 1; i <= numPages; i++) {
      pdf.getPage(i).then(page => {
        const viewport = page.getViewport({scale: 0.8});
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        container.appendChild(canvas);
        page.render({canvasContext: canvas.getContext('2d'), viewport});
      });
    }
  }).catch(() => {
    container.textContent = '[PDF preview failed]';
  });
}

// --- Tab Switching ---
tabOriginal.addEventListener('click', () => {
  tabOriginal.classList.add('active');
  tabRedacted.classList.remove('active');
  originalPreview.classList.remove('hidden');
  redactedPreview.classList.add('hidden');
});
tabRedacted.addEventListener('click', () => {
  tabRedacted.classList.add('active');
  tabOriginal.classList.remove('active');
  redactedPreview.classList.remove('hidden');
  originalPreview.classList.add('hidden');
});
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
  previewSection.classList.remove('hidden');

  const file = fileInput.files[0];
  if (!file) return;
  uploadedFile = file;

  showFilePreview(file);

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
    // Show redacted preview
    showRedactedPreview(blob, uploadedFile.name);
    previewSection.classList.remove('hidden');
    tabRedacted.classList.add('active');
    tabOriginal.classList.remove('active');
    redactedPreview.classList.remove('hidden');
    originalPreview.classList.add('hidden');
  } catch (err) {
    loader.classList.add('hidden');
    errorDiv.textContent = err.message;
    errorDiv.classList.remove('hidden');
  }
});

function showRedactedPreview(blob, filename) {
  redactedPreview.innerHTML = '';
  if (filename.endsWith('.pdf')) {
    blob.arrayBuffer().then(buffer => {
      renderPDFPreview(buffer, redactedPreview);
    });
  } else if (filename.endsWith('.docx')) {
    // For now, show as plain text
    blob.text().then(text => {
      redactedPreview.textContent = text.slice(0, 2000) || '[Preview not available]';
    });
  } else {
    redactedPreview.textContent = '[Preview not available]';
  }
}
