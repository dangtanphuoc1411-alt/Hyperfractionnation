const editButton = document.querySelector('#edit-copy');
const toolbar = document.querySelector('#editor-toolbar');
const editorMessage = document.querySelector('#editor-message');
const status = document.querySelector('#editor-status');
const saveButton = document.querySelector('#edit-save');
const cancelButton = document.querySelector('#edit-cancel');
const dialog = document.querySelector('#editor-dialog');
const input = document.querySelector('#editor-text');
const fields = new Map();

for (const element of document.querySelectorAll('[data-edit-text]')) {
  const original = element.cloneNode(true);
  for (const br of original.querySelectorAll('br')) br.replaceWith('\n');
  fields.set(element.dataset.editText, {
    element,
    original: Array.from(element.childNodes, node => node.cloneNode(true)),
    defaultText: original.textContent.trim().replace(/ *\n */g, '\n')
  });
}

let saved = {};
let revision = null;
let draft = null;
let selected = null;
let previousFocus = null;
let saving = false;
let statusTimer;

function showText(key, value) {
  const {element,original} = fields.get(key);
  element.classList.toggle('edited-copy', value !== undefined);
  if (value === undefined) {
    element.replaceChildren(...original.map(node => node.cloneNode(true)));
    return;
  }
  const lines = value.split('\n');
  const breakClass = element.hasAttribute('data-edit-desktop-break') ? 'desktop' : '';
  const accent = element.hasAttribute('data-edit-accent') && lines.at(-1).endsWith('.');
  if (accent) lines[lines.length - 1] = lines.at(-1).slice(0,-1);
  element.replaceChildren();
  lines.forEach((line, index) => {
    if (index) {
      const br = document.createElement('br');
      if (breakClass) br.className = breakClass;
      element.append(br, ' ');
    }
    element.append(line);
  });
  if (accent) {
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.textContent = '.';
    element.append(dot);
  }
}

function changedKeys() {
  return [...fields.keys()].filter(key => saved[key] !== draft[key]);
}

function toggleEditor(active) {
  document.documentElement.classList.toggle('editing-copy', active);
  toolbar.hidden = !active;
  editButton.hidden = active;
  for (const {element} of fields.values()) {
    if (active && !element.matches('a[href],button')) element.setAttribute('tabindex','0');
    else element.removeAttribute('tabindex');
  }
}

function finish(message) {
  draft = null;
  toggleEditor(false);
  status.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { status.textContent = ''; }, 3600);
  editButton.focus({preventScroll:true});
}

function edit(key) {
  const {element,defaultText} = fields.get(key);
  selected = key;
  previousFocus = element;
  input.value = draft[key] ?? defaultText;
  input.setCustomValidity('');
  input.rows = input.value.length > 80 ? 6 : 3;
  dialog.showModal();
  input.focus();
  input.select();
}

function editTarget(event) {
  if (!draft || saving || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const target = event.target.closest?.('[data-edit-text]');
  if (!target) return;
  event.preventDefault();
  event.stopPropagation();
  edit(target.dataset.editText);
}

editButton.addEventListener('click', () => {
  draft = {...saved};
  clearTimeout(statusTimer);
  status.textContent = '';
  editorMessage.textContent = 'Chọn chữ có viền để sửa.';
  saveButton.disabled = true;
  toggleEditor(true);
  cancelButton.focus({preventScroll:true});
});
document.addEventListener('click', editTarget, true);
document.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') editTarget(event);
}, true);

document.querySelector('#editor-dismiss').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  selected = null;
  if (draft) previousFocus?.focus({preventScroll:true});
});
input.addEventListener('input', () => input.setCustomValidity(''));
dialog.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || text.length > 1000) {
    input.setCustomValidity('Nhập từ 1 đến 1.000 ký tự.');
    input.reportValidity();
    return;
  }
  if (text === fields.get(selected).defaultText) delete draft[selected];
  else draft[selected] = text;
  showText(selected,draft[selected]);
  const changed = changedKeys().length;
  saveButton.disabled = changed === 0;
  editorMessage.textContent = changed ? 'Có thay đổi chưa lưu.' : 'Chọn chữ có viền để sửa.';
  dialog.close();
});

cancelButton.addEventListener('click', () => {
  for (const key of changedKeys()) showText(key,saved[key]);
  finish('Đã hủy thay đổi.');
});
saveButton.addEventListener('click', async () => {
  if (saving || !draft) return;
  saving = true;
  saveButton.disabled = cancelButton.disabled = true;
  editorMessage.textContent = 'Đang lưu…';
  try {
    const response = await fetch('./api/content', {
      method:'PUT',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({revision,values:draft})
    });
    if (response.status === 409) {
      editorMessage.textContent = 'Một phiên khác đã lưu nội dung. Hãy sao chép phần vừa sửa trước khi tải lại trang.';
      return;
    }
    if (!response.ok) throw new Error('Save failed');
    const result = await response.json();
    saved = {...draft};
    revision = result.revision;
    editorMessage.textContent = 'Đã lưu thay đổi.';
    saveButton.disabled = true;
    finish('Đã lưu thay đổi.');
  } catch {
    editorMessage.textContent = 'Chưa lưu được. Bạn có thể thử lại.';
  } finally {
    saving = false;
    cancelButton.disabled = false;
    saveButton.disabled = !draft || changedKeys().length === 0;
  }
});

try {
  const response = await fetch('./api/content', {cache:'no-store'});
  if (response.ok) {
    const result = await response.json();
    saved = result.values;
    revision = result.revision;
    for (const [key,text] of Object.entries(saved)) {
      if (fields.has(key) && typeof text === 'string') showText(key,text);
    }
    editButton.hidden = !result.canEdit;
  }
} catch {
  // The page can still display the bundled copy if the content API is unavailable.
}
