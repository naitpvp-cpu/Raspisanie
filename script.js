const ADMIN_CODE = '250921';
const GH_CONFIG_KEY = 'gh_publish_config_e250921';
const THEME_KEY = 'schedule_theme_e250921';

let allWeeks = [];
let activeWeekIndex = 0;
let selectedDayFilter = 'all';
let isAdmin = false;
let lastRenderedActiveLessonKey = '';

function $(id) {
    return document.getElementById(id);
}

function applyTheme(isDark) {
    document.body.classList.toggle('dark', isDark);
    const sun = $('icon-sun');
    const moon = $('icon-moon');
    if (sun && moon) {
        sun.classList.toggle('hidden', !isDark);
        moon.classList.toggle('hidden', isDark);
    }
}

const savedTheme = localStorage.getItem(THEME_KEY);
if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    applyTheme(true);
}

function parseLessonTimeRange(timeStr) {
    const m = String(timeStr || '').match(/(\d{1,2})[.:](\d{2})\s*[-–—]\s*(\d{1,2})[.:](\d{2})/);
    if (!m) return null;
    const start = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    const end = parseInt(m[3], 10) * 60 + parseInt(m[4], 10);
    return { start, end };
}

function findCurrentAndNextLessonFromSchedule() {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();

    for (const w of allWeeks) {
        if (!Array.isArray(w.days)) continue;
        for (let dIdx = 0; dIdx < w.days.length; dIdx++) {
            const dayObj = w.days[dIdx];
            if (!isTodayCard(dayObj, dIdx, w)) continue;

            const lessons = (dayObj.lessons || [])
                .map(l => ({ ...l, range: parseLessonTimeRange(l.time) }))
                .filter(l => l.range !== null)
                .sort((a, b) => a.range.start - b.range.start);

            if (lessons.length === 0) return { foundToday: true, current: null, next: null };

            const current = lessons.find(l => mins >= l.range.start && mins <= l.range.end) || null;
            const next = lessons.find(l => l.range.start > mins) || null;
            return { foundToday: true, current, next };
        }
    }
    return { foundToday: false, current: null, next: null };
}

function updateDateTimeAndBell() {
    const now = new Date();
    const todayEl = $('today-badge');
    if (todayEl) {
        todayEl.textContent = 'Сегодня: ' + now.toLocaleDateString('ru-RU', {
            weekday: 'long',
            day: 'numeric',
            month: 'long'
        });
    }

    const clockEl = $('live-clock');
    if (clockEl) {
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        clockEl.textContent = `${hh}:${mm}`;
    }

    const statusEl = $('lesson-status');
    const nameEl = $('current-lesson-name');
    if (!statusEl) return;

    const day = now.getDay();
    const mins = now.getHours() * 60 + now.getMinutes();

    if (day === 0) {
        statusEl.textContent = 'Выходной день';
        if (nameEl) nameEl.classList.add('hidden');
        return;
    }

    const bellsMon = [
        { start: 8 * 60 + 20, end: 9 * 60, name: 'Линейка / Разговор' },
        { start: 9 * 60, end: 10 * 60 + 30, name: 'Идёт 1 пара' },
        { start: 10 * 60 + 50, end: 12 * 60 + 20, name: 'Идёт 2 пара' },
        { start: 13 * 60 + 10, end: 14 * 60 + 40, name: 'Идёт 3 пара' }
    ];

    const bellsRegular = [
        { start: 8 * 60 + 30, end: 10 * 60, name: 'Идёт 1 пара' },
        { start: 10 * 60 + 20, end: 11 * 60 + 50, name: 'Идёт 2 пара' },
        { start: 12 * 60 + 40, end: 14 * 60 + 10, name: 'Идёт 3 пара' },
        { start: 14 * 60 + 20, end: 15 * 60 + 5, name: 'Классный час' }
    ];

    const bellsSat = [
        { start: 8 * 60 + 30, end: 10 * 60, name: 'Идёт 1 пара' },
        { start: 10 * 60 + 10, end: 11 * 60 + 40, name: 'Идёт 2 пара' },
        { start: 12 * 60 + 10, end: 13 * 60 + 40, name: 'Идёт 3 пара' }
    ];

    const schedule = day === 1 ? bellsMon : (day === 6 ? bellsSat : bellsRegular);
    const currentBell = schedule.find(b => mins >= b.start && mins <= b.end);
    const { foundToday, current: activeLesson, next: nextLesson } = findCurrentAndNextLessonFromSchedule();

    let newKey = '';

    if (activeLesson) {
        const left = activeLesson.range.end - mins;
        const bellLabel = currentBell ? currentBell.name : 'Идёт пара';
        statusEl.textContent = `${bellLabel} (ещё ${left} мин)`;
        if (nameEl) {
            const roomPart = activeLesson.room ? ` • ауд. ${activeLesson.room}` : '';
            nameEl.textContent = `${activeLesson.subject}${roomPart}`;
            nameEl.classList.remove('hidden');
        }
        newKey = activeLesson.time + activeLesson.subject;
    } else if (currentBell) {
        statusEl.textContent = `${currentBell.name} (${currentBell.end - mins} мин)`;
        if (nameEl) nameEl.classList.add('hidden');
    } else if (foundToday && nextLesson) {
        const wait = nextLesson.range.start - mins;
        statusEl.textContent = mins < schedule[0].start ? `До начала (${wait} мин)` : `Перемена (${wait} мин)`;
        if (nameEl) {
            const roomPart = nextLesson.room ? ` • ауд. ${nextLesson.room}` : '';
            nameEl.textContent = `Далее: ${nextLesson.subject}${roomPart}`;
            nameEl.classList.remove('hidden');
        }
    } else if (mins < schedule[0].start) {
        statusEl.textContent = 'До начала занятий';
        if (nameEl) nameEl.classList.add('hidden');
    } else if (mins > schedule[schedule.length - 1].end) {
        statusEl.textContent = 'Пары закончились';
        if (nameEl) nameEl.classList.add('hidden');
    } else {
        statusEl.textContent = 'Сейчас перемена';
        if (nameEl) nameEl.classList.add('hidden');
    }

    if (newKey !== lastRenderedActiveLessonKey) {
        lastRenderedActiveLessonKey = newKey;
        if (allWeeks.length > 0) renderActiveWeek();
    }
}

function getTodayStr() {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yy = String(now.getFullYear()).slice(-2);
    return `${dd}.${mm}.${yy}`;
}

function isTodayCard(dayObj, dayIndex, weekObj) {
    const todayStr = getTodayStr();
    const dayNameStr = (dayObj.dayName || '').toLowerCase();
    const dateMatch = dayNameStr.match(/(\d{2})\.(\d{2})\.(\d{2,4})/);
    if (dateMatch) {
        const cardDate = `${dateMatch[1]}.${dateMatch[2]}.${dateMatch[3].slice(-2)}`;
        return cardDate === todayStr;
    }

    if (weekObj && !weekContainsToday(weekObj)) {
        return false;
    }

    const now = new Date();
    const jsDay = now.getDay();
    const mondayBasedDay = jsDay === 0 ? -1 : jsDay - 1;
    return dayIndex === mondayBasedDay;
}

function weekContainsToday(weekObj) {
    const todayStr = getTodayStr();
    if (!weekObj || !Array.isArray(weekObj.days)) return false;
    return weekObj.days.some(d => {
        const m = (d.dayName || '').match(/(\d{2})\.(\d{2})\.(\d{2,4})/);
        if (!m) return false;
        return `${m[1]}.${m[2]}.${m[3].slice(-2)}` === todayStr;
    });
}

function normalizeWeeksData(parsed) {
    if (!parsed || typeof parsed !== 'object') {
        throw new Error('Неверный формат данных.');
    }
    if (Array.isArray(parsed.weeks)) {
        return parsed.weeks.filter(w => w && Array.isArray(w.days));
    }
    if (Array.isArray(parsed.days)) {
        return [{
            title: parsed.title || 'Расписание учебных занятий',
            days: parsed.days
        }];
    }
    throw new Error('В файле не найдены дни или недели расписания.');
}

function shortWeekLabel(title) {
    const m = String(title || '').match(/(\d{2}\.\d{2}(?:\.\d{2,4})?)\s*[–—-]\s*(\d{2}\.\d{2}(?:\.\d{2,4})?)/);
    if (m) return `${m[1]} – ${m[2]}`;
    return String(title || 'Неделя').replace(/^РАСПИСАНИЕ УЧЕБНЫХ ЗАНЯТИЙ\s*/i, '').trim() || 'Текущая неделя';
}

async function loadLatestSchedule() {
    try {
        const response = await fetch('data.js?v=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) throw new Error('Не удалось загрузить data.js');
        const rawText = await response.text();
        const parsed = parseJsObjectText(rawText);
        allWeeks = normalizeWeeksData(parsed);

        if (allWeeks.length === 0) {
            throw new Error('Список недель пуст.');
        }

        const todayWeekIdx = allWeeks.findIndex(w => weekContainsToday(w));
        activeWeekIndex = todayWeekIdx !== -1 ? todayWeekIdx : allWeeks.length - 1;

        renderWeekBar();
        renderActiveWeek();
        updateDateTimeAndBell();
    } catch (err) {
        console.error(err);
        if ($('period-title')) $('period-title').textContent = 'Расписание не загружено';
        if ($('schedule-grid')) {
            $('schedule-grid').innerHTML = '<div class="empty-state"><p>Расписание пока не опубликовано.</p></div>';
        }
    }
}

function renderWeekBar() {
    const bar = $('week-bar');
    if (!bar) return;

    if (allWeeks.length <= 1) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
    }

    bar.classList.remove('hidden');
    bar.innerHTML = '';

    allWeeks.forEach((w, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'week-btn' + (idx === activeWeekIndex ? ' active' : '');
        btn.dataset.widx = String(idx);
        const label = shortWeekLabel(w.title);
        btn.textContent = weekContainsToday(w) ? `${label} • Сейчас` : label;
        bar.appendChild(btn);
    });
}

function renderWeeksManageList() {
    const list = $('weeks-manage-list');
    if (!list) return;
    list.innerHTML = '';

    if (allWeeks.length === 0) {
        list.innerHTML = '<p style="color: var(--text-muted); font-size: 0.9rem;">Загруженных недель пока нет.</p>';
        return;
    }

    allWeeks.forEach((w, idx) => {
        const row = document.createElement('div');
        row.className = 'week-manage-row';
        const isCurrent = weekContainsToday(w);
        const titleText = shortWeekLabel(w.title);

        row.innerHTML = `
            <label class="week-manage-left">
                <input type="checkbox" class="week-del-checkbox" value="${idx}">
                <span class="week-manage-title">${escapeHtml(titleText)}</span>
                ${isCurrent ? '<span class="week-badge-now">Текущая</span>' : ''}
            </label>
            <button type="button" class="btn btn-red btn-sm" data-single-del="${idx}">Удалить</button>
        `;
        list.appendChild(row);
    });
}

function renderActiveWeek() {
    const week = allWeeks[activeWeekIndex];
    const scheduleGrid = $('schedule-grid');
    const periodTitle = $('period-title');

    if (!scheduleGrid) return;

    if (!week) {
        if (periodTitle) periodTitle.textContent = 'Нет загруженных недель';
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Все недели удалены. Загрузите новый файл data.js.</p></div>';
        return;
    }

    if (periodTitle) periodTitle.textContent = week.title || 'Расписание учебных занятий';
    scheduleGrid.innerHTML = '';

    const entries = week.days.map((day, idx) => ({ day, idx }));
    const filteredEntries = selectedDayFilter === 'all'
        ? entries
        : entries.filter(item => item.idx === parseInt(selectedDayFilter, 10));

    if (filteredEntries.length === 0) {
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Нет данных для выбранного дня.</p></div>';
        return;
    }

    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    filteredEntries.forEach(({ day, idx }) => {
        const todayMatch = isTodayCard(day, idx, week);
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
                const range = todayMatch ? parseLessonTimeRange(lesson.time) : null;
                const isActiveNow = range && nowMins >= range.start && nowMins <= range.end;

                const item = document.createElement('div');
                item.className = 'lesson-item' + (isExam ? ' is-exam' : '') + (isActiveNow ? ' is-active-now' : '');

                item.innerHTML = `
                    <div class="lesson-top">
                        <div class="lesson-top-left">
                            <span class="lesson-time">${escapeHtml(lesson.time)}</span>
                            ${isActiveNow ? '<span class="now-pill">Сейчас</span>' : ''}
                        </div>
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

function hideAllModals() {
    ['auth-modal', 'github-modal', 'paste-modal', 'weeks-modal'].forEach(id => {
        const el = $(id);
        if (el) el.classList.add('hidden');
    });
}

function activateAdminMode() {
    isAdmin = true;
    hideAllModals();
    if ($('admin-controls')) $('admin-controls').classList.remove('hidden');
    if ($('admin-toggle-btn')) $('admin-toggle-btn').classList.add('hidden');
    renderActiveWeek();

    const cfg = getGitHubConfig();
    if (!cfg) {
        showStatus('Нажмите «Токен GitHub» и один раз укажите репозиторий и токен.', 'info');
    } else {
        showStatus('Режим управления включен.', 'info');
    }
}

async function removeWeeksByIndices(indicesToRemove) {
    if (!indicesToRemove || indicesToRemove.length === 0) {
        showStatus('Выберите хотя бы одну неделю для удаления.', 'error');
        return;
    }

    const removeSet = new Set(indicesToRemove);
    const updatedWeeks = allWeeks.filter((_, idx) => !removeSet.has(idx));

    await saveWeeksToGitHub(updatedWeeks, `Удаление недель (${indicesToRemove.length} шт.)`);
    allWeeks = updatedWeeks;
    activeWeekIndex = allWeeks.length > 0 ? Math.min(activeWeekIndex, allWeeks.length - 1) : 0;

    renderWeekBar();
    renderWeeksManageList();
    renderActiveWeek();
    updateDateTimeAndBell();
    showStatus(`Удалено недель: ${indicesToRemove.length}. Изменения отправлены на сайт!`, 'success');
}

document.addEventListener('click', async (e) => {
    const target = e.target;

    if (target.closest('#theme-toggle')) {
        const isDark = !document.body.classList.contains('dark');
        applyTheme(isDark);
        localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
        return;
    }

    const weekBtn = target.closest('.week-btn');
    if (weekBtn) {
        activeWeekIndex = parseInt(weekBtn.dataset.widx, 10) || 0;
        renderWeekBar();
        renderActiveWeek();
        return;
    }

    const filterBtn = target.closest('.filter-btn');
    if (filterBtn) {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        filterBtn.classList.add('active');
        selectedDayFilter = filterBtn.dataset.day;
        renderActiveWeek();
        return;
    }

    if (target.closest('#admin-toggle-btn')) {
        hideAllModals();
        if ($('auth-modal')) {
            $('auth-modal').classList.remove('hidden');
            if ($('admin-code-input')) {
                $('admin-code-input').value = '';
                $('admin-code-input').focus();
            }
        }
        return;
    }

    if (target.closest('#confirm-auth-btn')) {
        const entered = ($('admin-code-input')?.value || '').trim();
        if (entered === ADMIN_CODE) {
            activateAdminMode();
        } else {
            showStatus('Неверный код доступа.', 'error');
        }
        return;
    }

    if (target.closest('#cancel-auth-btn')) {
        if ($('auth-modal')) $('auth-modal').classList.add('hidden');
        return;
    }

    if (target.closest('#manage-weeks-btn')) {
        const modal = $('weeks-modal');
        if (!modal) return;
        const wasHidden = modal.classList.contains('hidden');
        hideAllModals();
        if (wasHidden) {
            renderWeeksManageList();
            modal.classList.remove('hidden');
        }
        return;
    }

    if (target.closest('#close-weeks-btn')) {
        if ($('weeks-modal')) $('weeks-modal').classList.add('hidden');
        return;
    }

    const singleDelBtn = target.closest('[data-single-del]');
    if (singleDelBtn) {
        const idx = parseInt(singleDelBtn.dataset.singleDel, 10);
        try {
            await removeWeeksByIndices([idx]);
        } catch (err) {
            showStatus('Ошибка: ' + err.message, 'error');
        }
        return;
    }

    if (target.closest('#delete-selected-weeks-btn')) {
        const checked = Array.from(document.querySelectorAll('.week-del-checkbox:checked'))
            .map(cb => parseInt(cb.value, 10));
        try {
            await removeWeeksByIndices(checked);
        } catch (err) {
            showStatus('Ошибка: ' + err.message, 'error');
        }
        return;
    }

    if (target.closest('#token-settings-btn')) {
        const modal = $('github-modal');
        if (!modal) return;
        const wasHidden = modal.classList.contains('hidden');
        hideAllModals();
        if (wasHidden) {
            const existing = getGitHubConfig() || {};
            if ($('gh-repo-input')) $('gh-repo-input').value = existing.repo || detectRepoFromLocation();
            if ($('gh-branch-input')) $('gh-branch-input').value = existing.branch || 'main';
            if ($('gh-token-input')) $('gh-token-input').value = existing.token || '';
            modal.classList.remove('hidden');
        }
        return;
    }

    if (target.closest('#close-gh-btn')) {
        if ($('github-modal')) $('github-modal').classList.add('hidden');
        return;
    }

    if (target.closest('#save-gh-btn')) {
        const repo = ($('gh-repo-input')?.value || '').trim();
        const branch = ($('gh-branch-input')?.value || '').trim() || 'main';
        const token = ($('gh-token-input')?.value || '').trim();

        if (!repo || !repo.includes('/')) {
            showStatus('Укажите репозиторий в формате логин/название.', 'error');
            return;
        }
        if (!token) {
            showStatus('Вставьте GitHub Personal Access Token.', 'error');
            return;
        }

        localStorage.setItem(GH_CONFIG_KEY, JSON.stringify({ repo, branch, token }));
        if ($('github-modal')) $('github-modal').classList.add('hidden');
        showStatus('Настройки GitHub сохранены в браузере!', 'success');
        return;
    }

    if (target.closest('#paste-code-btn')) {
        const modal = $('paste-modal');
        if (!modal) return;
        const wasHidden = modal.classList.contains('hidden');
        hideAllModals();
        if (wasHidden) {
            modal.classList.remove('hidden');
            if ($('paste-textarea')) $('paste-textarea').focus();
        }
        return;
    }

    if (target.closest('#cancel-paste-btn')) {
        if ($('paste-modal')) $('paste-modal').classList.add('hidden');
        if ($('paste-textarea')) $('paste-textarea').value = '';
        return;
    }

    if (target.closest('#apply-paste-btn')) {
        const text = ($('paste-textarea')?.value || '').trim();
        if (!text) {
            showStatus('Вставьте код из файла data.js в поле выше.', 'error');
            return;
        }
        try {
            await addOrUpdateWeeksAndPublish(text);
            if ($('paste-modal')) $('paste-modal').classList.add('hidden');
            if ($('paste-textarea')) $('paste-textarea').value = '';
        } catch (err) {
            showStatus('Ошибка: ' + err.message, 'error');
        }
    }
});

document.addEventListener('change', async (e) => {
    if (e.target.id === 'datajs-upload') {
        const file = e.target.files[0];
        if (!file) return;
        try {
            const text = await file.text();
            await addOrUpdateWeeksAndPublish(text);
        } catch (err) {
            showStatus('Ошибка: ' + err.message, 'error');
        } finally {
            e.target.value = '';
        }
    }
});

document.addEventListener('keydown', (e) => {
    if (e.target.id === 'admin-code-input' && e.key === 'Enter') {
        if (e.target.value.trim() === ADMIN_CODE) {
            activateAdminMode();
        } else {
            showStatus('Неверный код доступа.', 'error');
        }
    }
});

window.addEventListener('DOMContentLoaded', () => {
    updateDateTimeAndBell();
    setInterval(updateDateTimeAndBell, 10000);
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('admin') === '1') {
        activateAdminMode();
    }
    loadLatestSchedule();
});

function parseJsObjectText(rawText) {
    const cleaned = String(rawText || '').replace(/^\uFEFF/, '').trim();
    if (!cleaned) throw new Error('Файл пустой.');

    try {
        return JSON.parse(cleaned);
    } catch (_) {
        const startObj = cleaned.indexOf('{');
        const endObj = cleaned.lastIndexOf('}');
        if (startObj === -1 || endObj === -1 || endObj <= startObj) {
            throw new Error('Не найден объект данных в файле.');
        }
        const snippet = cleaned.slice(startObj, endObj + 1);
        try {
            return JSON.parse(snippet);
        } catch (e) {
            return (new Function('return (' + snippet + ')'))();
        }
    }
}

async function addOrUpdateWeeksAndPublish(rawText) {
    const parsed = parseJsObjectText(rawText);
    const incomingWeeks = normalizeWeeksData(parsed);

    const merged = [...allWeeks];
    incomingWeeks.forEach(newWeek => {
        const key = shortWeekLabel(newWeek.title).toLowerCase();
        const existingIdx = merged.findIndex(w => shortWeekLabel(w.title).toLowerCase() === key);
        if (existingIdx !== -1) {
            merged[existingIdx] = newWeek;
        } else {
            merged.push(newWeek);
        }
    });

    await saveWeeksToGitHub(merged, 'Обновление расписания на несколько недель');
    allWeeks = merged;
    activeWeekIndex = allWeeks.length - 1;
    renderWeekBar();
    renderWeeksManageList();
    renderActiveWeek();
    updateDateTimeAndBell();
    showStatus(`Готово! Опубликовано недель: ${allWeeks.length}. Через 20–40 секунд обновится у всех.`, 'success');
}

async function saveWeeksToGitHub(weeksArray, commitMsg) {
    const payload = {
        weeks: weeksArray
    };
    const fileContent = 'const SCHEDULE_DATA = ' + JSON.stringify(payload, null, 2) + ';\n';
    await uploadFileToGitHub('data.js', fileContent, commitMsg);
}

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

function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
}

async function uploadFileToGitHub(filePath, contentString, commitMessage) {
    const cfg = getGitHubConfig();
    if (!cfg) {
        hideAllModals();
        if ($('github-modal')) $('github-modal').classList.remove('hidden');
        throw new Error('Сначала заполните настройки GitHub в открывшейся форме.');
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
        throw new Error(`Ошибка доступа к GitHub (${getResp.status}): ${errData.message || 'проверьте токен'}`);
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

function showStatus(text, type) {
    const statusMessage = $('status-message');
    if (!statusMessage) return;
    statusMessage.textContent = text;
    statusMessage.className = 'status-message' + (type === 'error' ? ' error' : type === 'success' ? ' success' : '');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
