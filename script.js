const ADMIN_CODE = '250921';
const GH_CONFIG_KEY = 'gh_publish_config_e250921';

const fileInput = document.getElementById('datajs-upload');
const pasteCodeBtn = document.getElementById('paste-code-btn');
const tokenSettingsBtn = document.getElementById('token-settings-btn');
const pasteModal = document.getElementById('paste-modal');
const pasteTextarea = document.getElementById('paste-textarea');
const applyPasteBtn = document.getElementById('apply-paste-btn');
const cancelPasteBtn = document.getElementById('cancel-paste-btn');
const adminControls = document.getElementById('admin-controls');
const adminToggleBtn = document.getElementById('admin-toggle-btn');
const scheduleGrid = document.getElementById('schedule-grid');
const periodTitle = document.getElementById('period-title');
const todayBadge = document.getElementById('today-badge');
const statusMessage = document.getElementById('status-message');
const filterBtns = document.querySelectorAll('.filter-btn');

let currentSchedule = null;
let selectedDayFilter = 'all';

// Отображение сегодняшнего дня недели и числа в шапке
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

// Проверка, совпадает ли карточка дня с сегодняшней датой или текущим днем недели
function isTodayCard(dayObj, dayIndex) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);
    const yyyy = String(now.getFullYear());

    const dayNameStr = (dayObj.dayName || '').toLowerCase();

    // 1. Если в заголовке карточки есть дата (например, "Среда 16.12.26" или "16.12.2026"), сравниваем точную дату
    const dateMatch = dayNameStr.match(/(\d{2})\.(\d{2})\.(\d{2,4})/);
    if (dateMatch) {
        const cardDate = `${dateMatch[1]}.${dateMatch[2]}.${dateMatch[3].slice(-2)}`;
        return cardDate === `${dd}.${mm}.${yy}`;
    }

    // 2. Если даты в карточке нет, сравниваем по дню недели (Пн = 0 ... Сб = 5)
    const jsDay = now.getDay(); // 0 (Вс) .. 6 (Сб)
    const mondayBasedDay = jsDay === 0 ? -1 : jsDay - 1;
    return dayIndex === mondayBasedDay;
}

async function loadLatestSchedule() {
    try {
        const response = await fetch('data.js?v=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) throw new Error('Не удалось загрузить data.js');
        const rawText = await response.text();
        currentSchedule = parseDataJsText(rawText);
        renderSchedule(currentSchedule);
    } catch (err) {
        console.error(err);
        periodTitle.textContent = 'Расписание не загружено';
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Расписание пока не опубликовано.</p></div>';
    }
}

window.addEventListener('DOMContentLoaded', () => {
    updateTodayBanner();
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('admin') === '1') {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
    }
    loadLatestSchedule();
});

adminToggleBtn.addEventListener('click', () => {
    const code = prompt('Введите код администратора:');
    if (code === ADMIN_CODE) {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
        const cfg = getGitHubConfig();
        if (!cfg) {
            showStatus('Для публикации расписания для всех нажмите «Токен GitHub» и один раз укажите данные репозитория.', 'info');
        } else {
            showStatus('Режим публикации включен. Выберите новый файл data.js — он сразу обновится на сайте для всей группы.', 'info');
        }
    } else if (code !== null) {
        alert('Неверный код');
    }
});

tokenSettingsBtn.addEventListener('click', () => {
    configureGitHub();
});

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
    showStatus('Настройки GitHub сохранены в вашем браузере! Теперь можно загружать data.js.', 'success');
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

function parseDataJsText(rawText) {
    let parsed = null;
    try {
        parsed = JSON.parse(rawText);
    } catch (_) {
        const startIdx = rawText.indexOf('{');
        const endIdx = rawText.lastIndexOf('}');
        if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
            throw new Error('Неверный формат data.js.');
        }
        const jsonPart = rawText.slice(startIdx, endIdx + 1);
        try {
            parsed = JSON.parse(jsonPart);
        } catch (e) {
            parsed = (new Function('return (' + jsonPart + ')'))();
        }
    }
    if (!parsed || !Array.isArray(parsed.days)) {
        throw new Error('В data.js отсутствует список дней (days).');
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

async function publishNewDataJs(rawText) {
    const parsed = parseDataJsText(rawText);
    const cleanFileContent = 'const SCHEDULE_DATA = ' + JSON.stringify(parsed, null, 2) + ';\n';

    let cfg = getGitHubConfig();
    if (!cfg) {
        cfg = configureGitHub();
        if (!cfg) {
            throw new Error('Публикация отменена: не указан токен GitHub.');
        }
    }

    showStatus('Публикуем новое расписание для всех на GitHub...', 'info');

    const apiUrl = `https://api.github.com/repos/${cfg.repo}/contents/data.js`;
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
        message: 'Обновление расписания Э-250921',
        content: utf8ToBase64(cleanFileContent),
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
