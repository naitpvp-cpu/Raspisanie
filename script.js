const ADMIN_CODE = '250921';
const GH_CONFIG_KEY = 'gh_publish_config_e250921';

const fileInput = document.getElementById('datajs-upload');
const pasteCodeBtn = document.getElementById('paste-code-btn');
const linksManageBtn = document.getElementById('links-manage-btn');
const tokenSettingsBtn = document.getElementById('token-settings-btn');
const pasteModal = document.getElementById('paste-modal');
const pasteTextarea = document.getElementById('paste-textarea');
const applyPasteBtn = document.getElementById('apply-paste-btn');
const cancelPasteBtn = document.getElementById('cancel-paste-btn');
const linksModal = document.getElementById('links-modal');
const linksEditorList = document.getElementById('links-editor-list');
const addLinkRowBtn = document.getElementById('add-link-row-btn');
const saveLinksBtn = document.getElementById('save-links-btn');
const closeLinksBtn = document.getElementById('close-links-btn');
const adminControls = document.getElementById('admin-controls');
const adminToggleBtn = document.getElementById('admin-toggle-btn');
const scheduleGrid = document.getElementById('schedule-grid');
const periodTitle = document.getElementById('period-title');
const todayBadge = document.getElementById('today-badge');
const footerIcons = document.getElementById('footer-icons');
const statusMessage = document.getElementById('status-message');
const filterBtns = document.querySelectorAll('.filter-btn');

let currentSchedule = null;
let currentLinks = [];
let selectedDayFilter = 'all';

// Набор чистых SVG-значков для ссылок внизу страницы
const ICON_PRESETS = {
    github: {
        label: 'GitHub',
        svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 2.9-.39c.98 0 1.97.13 2.9.39 2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.52 11.52 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>'
    },
    quiz: {
        label: 'Тест / Учёба',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>'
    },
    tools: {
        label: 'Конструктор / Настройки',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>'
    },
    book: {
        label: 'Материалы / Конспекты',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>'
    },
    globe: {
        label: 'Сайт / Портал',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'
    },
    telegram: {
        label: 'Канал / Чат',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>'
    },
    folder: {
        label: 'Файлы / Архив',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>'
    }
};

function updateTodayBanner() {
    const now = new Date();
    const formatted = now.toLocaleDateString('ru-RU', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });
    todayBadge.textContent = 'Сегодня: ' + formatted;
}

function isTodayCard(dayObj, dayIndex) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);

    const dayNameStr = (dayObj.dayName || '').toLowerCase();
    const dateMatch = dayNameStr.match(/(\d{2})\.(\d{2})\.(\d{2,4})/);
    if (dateMatch) {
        const cardDate = `${dateMatch[1]}.${dateMatch[2]}.${dateMatch[3].slice(-2)}`;
        return cardDate === `${dd}.${mm}.${yy}`;
    }

    const jsDay = now.getDay();
    const mondayBasedDay = jsDay === 0 ? -1 : jsDay - 1;
    return dayIndex === mondayBasedDay;
}

async function loadLatestSchedule() {
    try {
        const response = await fetch('data.js?v=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) throw new Error('Не удалось загрузить data.js');
        const rawText = await response.text();
        currentSchedule = parseJsObjectText(rawText, 'days');
        renderSchedule(currentSchedule);
    } catch (err) {
        console.error(err);
        periodTitle.textContent = 'Расписание не загружено';
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Расписание пока не опубликовано.</p></div>';
    }
}

async function loadFooterLinks() {
    try {
        const response = await fetch('links.js?v=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) return;
        const rawText = await response.text();
        const parsed = parseJsObjectText(rawText);
        if (Array.isArray(parsed)) {
            currentLinks = parsed;
            renderFooterIcons();
        }
    } catch (_) {
        // Если links.js еще не создан, блок значков просто скрыт
    }
}

function renderFooterIcons() {
    footerIcons.innerHTML = '';
    currentLinks.forEach(item => {
        if (!item || !item.url) return;
        const preset = ICON_PRESETS[item.icon] || ICON_PRESETS.github;
        const a = document.createElement('a');
        a.className = 'icon-link-btn';
        a.href = item.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        if (item.title) {
            a.title = item.title;
            a.setAttribute('aria-label', item.title);
        } else {
            a.setAttribute('aria-label', preset.label);
        }
        a.innerHTML = preset.svg;
        footerIcons.appendChild(a);
    });
}

window.addEventListener('DOMContentLoaded', () => {
    updateTodayBanner();
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('admin') === '1') {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
    }
    loadLatestSchedule();
    loadFooterLinks();
});

adminToggleBtn.addEventListener('click', () => {
    const code = prompt('Введите код администратора:');
    if (code === ADMIN_CODE) {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
        const cfg = getGitHubConfig();
        if (!cfg) {
            showStatus('Для публикации на сайт нажмите «Токен GitHub» и один раз укажите репозиторий и токен.', 'info');
        } else {
            showStatus('Режим управления включен.', 'info');
        }
    } else if (code !== null) {
        alert('Неверный код');
    }
});

tokenSettingsBtn.addEventListener('click', () => {
    configureGitHub();
});

// --- Управление значками-ссылками ---
linksManageBtn.addEventListener('click', () => {
    pasteModal.classList.add('hidden');
    linksModal.classList.toggle('hidden');
    if (!linksModal.classList.contains('hidden')) {
        renderLinksEditor();
    }
});

closeLinksBtn.addEventListener('click', () => {
    linksModal.classList.add('hidden');
});

addLinkRowBtn.addEventListener('click', () => {
    currentLinks.push({ icon: 'github', title: '', url: '' });
    renderLinksEditor();
});

function renderLinksEditor() {
    linksEditorList.innerHTML = '';
    if (currentLinks.length === 0) {
        currentLinks.push({ icon: 'github', title: '', url: '' });
    }

    currentLinks.forEach((item, idx) => {
        const row = document.createElement('div');
        row.className = 'link-edit-row';

        const optionsHtml = Object.entries(ICON_PRESETS)
            .map(([key, val]) => `<option value="${key}" ${item.icon === key ? 'selected' : ''}>${val.label}</option>`)
            .join('');

        row.innerHTML = `
            <select data-lidx="${idx}" data-lfield="icon">${optionsHtml}</select>
            <input type="text" placeholder="Подсказка (необязательно)" value="${escapeAttr(item.title || '')}" data-lidx="${idx}" data-lfield="title">
            <input type="url" placeholder="https://username.github.io/site/" value="${escapeAttr(item.url || '')}" data-lidx="${idx}" data-lfield="url">
            <button type="button" class="link-del-btn" data-ldel="${idx}" title="Удалить">×</button>
        `;
        linksEditorList.appendChild(row);
    });
}

linksEditorList.addEventListener('input', (e) => {
    const idx = e.target.dataset.lidx;
    const field = e.target.dataset.lfield;
    if (idx !== undefined && field) {
        currentLinks[parseInt(idx, 10)][field] = e.target.value;
    }
});

linksEditorList.addEventListener('click', (e) => {
    if (e.target.dataset.ldel !== undefined) {
        currentLinks.splice(parseInt(e.target.dataset.ldel, 10), 1);
        renderLinksEditor();
    }
});

saveLinksBtn.addEventListener('click', async () => {
    const cleaned = currentLinks
        .map(item => ({
            icon: item.icon || 'github',
            title: (item.title || '').trim(),
            url: (item.url || '').trim()
        }))
        .filter(item => item.url.length > 0);

    try {
        const fileContent = 'const FOOTER_LINKS = ' + JSON.stringify(cleaned, null, 2) + ';\n';
        await uploadFileToGitHub('links.js', fileContent, 'Обновление значков-ссылок');
        currentLinks = cleaned;
        renderFooterIcons();
        linksModal.classList.add('hidden');
        showStatus('Значки-ссылки сохранены! Через 20–40 секунд они появятся внизу страницы у всех.', 'success');
    } catch (err) {
        showStatus('Ошибка: ' + err.message, 'error');
    }
});

// --- GitHub API ---
function getGitHubConfig() {
    try {
        const raw = localStorage.getItem(GH_CONFIG_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (_) {
        return null;
    }
}

function detectRepoFromLocation() {
    const host = window.location.hostname;
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    if (host.endsWith('.github.io')) {
        const owner = host.replace('.github.io', '');
        const repo = pathParts.length > 0 ? pathParts[0] : `${owner}.github.io`;
        return `${owner}/${repo}`;
    }
    return '';
}

function configureGitHub() {
    const existing = getGitHubConfig() || {};
    const defaultRepo = existing.repo || detectRepoFromLocation();
    const repo = prompt('Введите логин и название репозитория через слэш (например, ivanov/raspisanie):', defaultRepo);
    if (!repo || !repo.includes('/')) return null;

    const token = prompt('Вставьте ваш GitHub Personal Access Token (с правом Contents: Read and write):', existing.token || '');
    if (!token) return null;

    const branch = prompt('Название ветки (обычно main):', existing.branch || 'main') || 'main';
    const cfg = { repo: repo.trim(), token: token.trim(), branch: branch.trim() };
    localStorage.setItem(GH_CONFIG_KEY, JSON.stringify(cfg));
    showStatus('Настройки GitHub сохранены в вашем браузере!', 'success');
    return cfg;
}

fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
        const text = await file.text();
        await publishNewDataJs(text);
    } catch (err) {
        showStatus('Ошибка: ' + err.message, 'error');
    } finally {
        fileInput.value = '';
    }
});

pasteCodeBtn.addEventListener('click', () => {
    linksModal.classList.add('hidden');
    pasteModal.classList.toggle('hidden');
    if (!pasteModal.classList.contains('hidden')) {
        pasteTextarea.focus();
    }
});

cancelPasteBtn.addEventListener('click', () => {
    pasteModal.classList.add('hidden');
    pasteTextarea.value = '';
});

applyPasteBtn.addEventListener('click', async () => {
    const text = pasteTextarea.value.trim();
    if (!text) {
        showStatus('Вставьте код из файла data.js в поле выше.', 'error');
        return;
    }
    try {
        await publishNewDataJs(text);
        pasteModal.classList.add('hidden');
        pasteTextarea.value = '';
    } catch (err) {
        showStatus('Ошибка: ' + err.message, 'error');
    }
});

function parseJsObjectText(rawText, requiredArrayField) {
    let parsed = null;
    try {
        parsed = JSON.parse(rawText);
    } catch (_) {
        const eqIdx = rawText.indexOf('=');
        let snippet = eqIdx !== -1 ? rawText.slice(eqIdx + 1).trim() : rawText.trim();
        if (snippet.endsWith(';')) snippet = snippet.slice(0, -1).trim();
        try {
            parsed = JSON.parse(snippet);
        } catch (e) {
            parsed = (new Function('return (' + snippet + ')'))();
        }
    }
    if (requiredArrayField && (!parsed || !Array.isArray(parsed[requiredArrayField]))) {
        throw new Error('Неверный формат данных.');
    }
    return parsed;
}

function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
}

async function uploadFileToGitHub(filePath, contentString, commitMessage) {
    let cfg = getGitHubConfig();
    if (!cfg) {
        cfg = configureGitHub();
        if (!cfg) {
            throw new Error('Публикация отменена: не указан токен GitHub.');
        }
    }

    showStatus('Отправляем изменения на GitHub...', 'info');

    const apiUrl = `https://api.github.com/repos/${cfg.repo}/contents/${filePath}`;
    const headers = {
        'Authorization': `Bearer ${cfg.token}`,
        'Accept': 'application/vnd.github+json',
        'Content-Type': 'application/json'
    };

    let sha = undefined;
    const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(cfg.branch)}`, { headers });
    if (getResp.ok) {
        const fileInfo = await getResp.json();
        sha = fileInfo.sha;
    } else if (getResp.status !== 404) {
        const errData = await getResp.json().catch(() => ({}));
        throw new Error(`Ошибка доступа к GitHub (${getResp.status}): ${errData.message || 'проверьте токен и имя репозитория'}`);
    }

    const putBody = {
        message: commitMessage,
        content: utf8ToBase64(contentString),
        branch: cfg.branch
    };
    if (sha) putBody.sha = sha;

    const putResp = await fetch(apiUrl, {
        method: 'PUT',
        headers,
        body: JSON.stringify(putBody)
    });

    if (!putResp.ok) {
        const errData = await putResp.json().catch(() => ({}));
        throw new Error(`Не удалось сохранить файл (${putResp.status}): ${errData.message || 'ошибка GitHub API'}`);
    }
}

async function publishNewDataJs(rawText) {
    const parsed = parseJsObjectText(rawText, 'days');
    const cleanFileContent = 'const SCHEDULE_DATA = ' + JSON.stringify(parsed, null, 2) + ';\n';
    await uploadFileToGitHub('data.js', cleanFileContent, 'Обновление расписания Э-250921');
    currentSchedule = parsed;
    renderSchedule(parsed);
    showStatus('Готово! Расписание отправлено на сервер и через 20–40 секунд обновится у всех по ссылке.', 'success');
}

filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedDayFilter = btn.dataset.day;
        if (currentSchedule) {
            renderSchedule(currentSchedule);
        }
    });
});

function showStatus(text, type) {
    statusMessage.textContent = text;
    statusMessage.className = 'status-message' + (type === 'error' ? ' error' : type === 'success' ? ' success' : '');
}

function renderSchedule(data) {
    periodTitle.textContent = data.title || 'Расписание учебных занятий';
    scheduleGrid.innerHTML = '';

    const entries = data.days.map((day, idx) => ({ day, idx }));
    const filteredEntries = selectedDayFilter === 'all'
        ? entries
        : entries.filter(item => item.idx === parseInt(selectedDayFilter, 10));

    if (filteredEntries.length === 0) {
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Нет данных для выбранного дня.</p></div>';
        return;
    }

    filteredEntries.forEach(({ day, idx }) => {
        const todayMatch = isTodayCard(day, idx);
        const card = document.createElement('div');
        card.className = 'day-card' + (todayMatch ? ' is-today' : '');

        const header = document.createElement('div');
        header.className = 'day-header';
        header.innerHTML = `
            <span class="day-title">${escapeHtml(day.dayName)}</span>
            ${todayMatch ? '<span class="today-pill">Сегодня</span>' : ''}
        `;
        card.appendChild(header);

        const list = document.createElement('div');
        list.className = 'lessons-list';

        if (!day.lessons || day.lessons.length === 0) {
            list.innerHTML = '<div class="no-lessons">Занятий нет</div>';
        } else {
            day.lessons.forEach(lesson => {
                const isExam = /ЭКЗАМЕН|ДЗ|\(к\)/i.test(lesson.subject);
                const item = document.createElement('div');
                item.className = 'lesson-item' + (isExam ? ' is-exam' : '');

                item.innerHTML = `
                    <div class="lesson-top">
                        <span class="lesson-time">${escapeHtml(lesson.time)}</span>
                        ${lesson.room ? `<span class="lesson-room">ауд. ${escapeHtml(lesson.room)}</span>` : ''}
                    </div>
                    <div class="lesson-subject">${escapeHtml(lesson.subject)}</div>
                    ${lesson.teacher ? `<div class="lesson-teacher">${escapeHtml(lesson.teacher)}</div>` : ''}
                `;
                list.appendChild(item);
            });
        }

        card.appendChild(list);
        scheduleGrid.appendChild(card);
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function escapeAttr(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
