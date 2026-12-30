const ADMIN_CODE = '250921';
const GH_REPO_KEY = 'gh_repo_e250921';
const GH_TOKEN_KEY = 'gh_token_e250921';
const GH_BRANCH_KEY = 'gh_branch_e250921';
const GH_PATH_KEY = 'gh_path_e250921';

const FULL_DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const SHORT_DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const MONTHS_RU = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
];

let allWeeks = [];
let activeWeekIndex = 0;
let selectedDayFilter = 'all';

// Тема
const savedTheme = localStorage.getItem('portal_theme') || 'light';
document.documentElement.setAttribute('data-theme', savedTheme);
document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme');
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('portal_theme', next);
});

function showStatus(msg, isError = false) {
    const el = document.getElementById('status-message');
    if (!el) return;
    el.textContent = msg;
    el.className = 'status-message' + (isError ? ' error' : '');
}

function hideStatus() {
    const el = document.getElementById('status-message');
    if (el) el.className = 'status-message hidden';
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
}

// Парсинг даты ДД.ММ.ГГГГ или ДД.ММ.ГГ в объект Date
function parseRuDate(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).match(/(\d{2})\.(\d{2})\.(\d{2,4})/);
    if (!m) return null;
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10) - 1;
    let year = parseInt(m[3], 10);
    if (year < 100) year += 2000;
    return new Date(year, month, day);
}

function formatRuDate(d) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}.${mm}.${yyyy}`;
}

function isSameDay(d1, d2) {
    return d1 && d2 &&
        d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate();
}

// Гарантированное определение названия дня недели и даты для каждой карточки дня
function resolveDayTitleAndDate(dayObj, dayIdx, weekObj) {
    const rawName = (dayObj && (dayObj.dayName || dayObj.name || dayObj.day)) ? String(dayObj.dayName || dayObj.name || dayObj.day).trim() : '';
    const fallbackName = FULL_DAY_NAMES[dayIdx] || `День ${dayIdx + 1}`;

    // 1. Извлекаем название дня недели
    let title = fallbackName;
    const matchedName = FULL_DAY_NAMES.find(fn => rawName.toLowerCase().includes(fn.toLowerCase()));
    if (matchedName) {
        title = matchedName;
    } else if (rawName && !/^\d{2}\.\d{2}/.test(rawName)) {
        title = rawName.replace(/\d{2}\.\d{2}\.\d{2,4}/g, '').trim() || fallbackName;
    }

    // 2. Извлекаем или вычисляем точную дату (ДД.ММ.ГГГГ)
    let dateStr = '';
    if (dayObj && dayObj.date) {
        dateStr = String(dayObj.date).trim();
    } else {
        const dateInName = rawName.match(/\d{2}\.\d{2}\.\d{2,4}/);
        if (dateInName) {
            dateStr = dateInName[0];
        } else if (weekObj) {
            // Пробуем вычислить дату от начала недели (startDate или из заголовка недели)
            let startDt = parseRuDate(weekObj.startDate);
            if (!startDt && weekObj.title) {
                startDt = parseRuDate(weekObj.title);
            }
            if (startDt) {
                const calcDt = new Date(startDt);
                calcDt.setDate(startDt.getDate() + dayIdx);
                dateStr = formatRuDate(calcDt);
            }
        }
    }

    return {
        title,
        dateStr,
        dateObj: parseRuDate(dateStr)
    };
}

// Нормализация данных из data.js (поддержка старого и мульти-недельного форматов)
function normalizeScheduleData(raw) {
    if (!raw) return [];
    if (Array.isArray(raw.weeks) && raw.weeks.length > 0) {
        return raw.weeks;
    }
    if (Array.isArray(raw.days)) {
        return [{
            id: 'default-week',
            title: raw.title || 'Расписание учебных занятий',
            days: raw.days
        }];
    }
    return [];
}

function findCurrentWeekIndex(weeks) {
    if (!weeks || weeks.length === 0) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < weeks.length; i++) {
        const w = weeks[i];
        if (!w.days) continue;
        for (let d = 0; d < w.days.length; d++) {
            const info = resolveDayTitleAndDate(w.days[d], d, w);
            if (info.dateObj && isSameDay(info.dateObj, today)) {
                return i;
            }
        }
        const s = parseRuDate(w.startDate || w.title);
        const e = parseRuDate(w.endDate);
        if (s && e && today >= s && today <= e) {
            return i;
        }
    }
    return weeks.length - 1;
}

function renderWeekTabs() {
    const container = document.getElementById('week-tabs');
    if (!container) return;
    if (allWeeks.length <= 1) {
        container.className = 'week-tabs hidden';
        return;
    }
    container.className = 'week-tabs';
    container.innerHTML = '';

    allWeeks.forEach((w, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'week-tab-btn' + (idx === activeWeekIndex ? ' active' : '');
        btn.textContent = w.title || `Неделя ${idx + 1}`;
        btn.addEventListener('click', () => {
            activeWeekIndex = idx;
            renderWeekTabs();
            renderSchedule();
        });
        container.appendChild(btn);
    });
}

function updateFilterButtonsLabels(weekObj) {
    const btns = document.querySelectorAll('.filter-btn');
    btns.forEach(btn => {
        const dAttr = btn.dataset.day;
        if (dAttr === 'all') return;
        const idx = parseInt(dAttr, 10);
        const dayObj = weekObj && weekObj.days ? weekObj.days[idx] : null;
        const info = resolveDayTitleAndDate(dayObj, idx, weekObj);
        const shortDate = info.dateStr ? info.dateStr.slice(0, 5) : '';
        btn.textContent = shortDate ? `${SHORT_DAY_NAMES[idx]} ${shortDate}` : SHORT_DAY_NAMES[idx];
    });
}

function parseTimeRangeToMinutes(timeStr) {
    if (!timeStr) return null;
    const m = String(timeStr).match(/(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})/);
    if (!m) return null;
    return {
        start: parseInt(m[1], 10) * 60 + parseInt(m[2], 10),
        end: parseInt(m[3], 10) * 60 + parseInt(m[4], 10)
    };
}

function renderSchedule() {
    const grid = document.getElementById('schedule-grid');
    const periodTitle = document.getElementById('period-title');
    if (!grid) return;

    const currentWeek = allWeeks[activeWeekIndex];
    if (!currentWeek || !Array.isArray(currentWeek.days)) {
        if (periodTitle) periodTitle.textContent = 'Расписание не загружено';
        grid.innerHTML = '<div class="empty-state glass"><p>Нет данных для отображения.</p></div>';
        return;
    }

    if (periodTitle) {
        periodTitle.textContent = currentWeek.title || 'Расписание учебных занятий';
    }
    updateFilterButtonsLabels(currentWeek);

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const indices = selectedDayFilter === 'all'
        ? currentWeek.days.map((_, i) => i)
        : [parseInt(selectedDayFilter, 10)].filter(i => i >= 0 && i < currentWeek.days.length);

    grid.innerHTML = '';

    indices.forEach(dayIdx => {
        const dayObj = currentWeek.days[dayIdx] || { lessons: [] };
        const info = resolveDayTitleAndDate(dayObj, dayIdx, currentWeek);
        const isTodayCard = info.dateObj ? isSameDay(info.dateObj, now) : ((now.getDay() === 0 ? 6 : now.getDay() - 1) === dayIdx && allWeeks.length === 1);

        const card = document.createElement('div');
        card.className = 'day-card glass' + (isTodayCard ? ' is-today' : '');

        const header = document.createElement('div');
        header.className = 'day-header';
        header.innerHTML = `
            <div class="day-header-text">
                <span class="day-title">${escapeHtml(info.title)}</span>
                ${info.dateStr ? `<span class="day-date-sub">${escapeHtml(info.dateStr)}</span>` : ''}
            </div>
            ${isTodayCard ? '<span class="today-pill">Сегодня</span>' : ''}
        `;
        card.appendChild(header);

        const list = document.createElement('div');
        list.className = 'lessons-list';

        const lessons = Array.isArray(dayObj.lessons) ? dayObj.lessons : [];
        if (lessons.length === 0) {
            list.innerHTML = '<div class="no-lessons">Занятий нет</div>';
        } else {
            lessons.forEach(les => {
                const range = parseTimeRangeToMinutes(les.time);
                const isNow = isTodayCard && range && nowMinutes >= range.start && nowMinutes <= range.end;
                const isExam = /ЭКЗАМЕН|ДЗ|\(к\)/i.test(les.subject || '');

                const item = document.createElement('div');
                item.className = 'lesson-item' + (isNow ? ' is-now' : '') + (isExam ? ' is-exam' : '');

                item.innerHTML = `
                    <div class="lesson-top">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <span class="lesson-time">${escapeHtml(les.time || '')}</span>
                            ${isNow ? '<span class="now-badge">Сейчас</span>' : ''}
                        </div>
                        ${les.room ? `<span class="lesson-room">ауд. ${escapeHtml(les.room)}</span>` : ''}
                    </div>
                    <div class="lesson-subject">${escapeHtml(les.subject || '')}</div>
                    ${les.teacher ? `<div class="lesson-teacher">${escapeHtml(les.teacher)}</div>` : ''}
                `;
                list.appendChild(item);
            });
        }

        card.appendChild(list);
        grid.appendChild(card);
    });
}

// Живые часы и определение текущей/следующей пары
function updateClockAndLessons() {
    const now = new Date();
    const clockEl = document.getElementById('live-clock');
    const todayBadge = document.getElementById('today-badge');
    const bellStatusEl = document.getElementById('bell-status');
    const lessonInfoEl = document.getElementById('current-lesson-info');

    if (clockEl) {
        clockEl.textContent = now.toLocaleTimeString('ru-RU');
    }

    if (todayBadge) {
        const jsDay = now.getDay();
        const ruDayName = jsDay === 0 ? 'Воскресенье' : FULL_DAY_NAMES[jsDay - 1];
        todayBadge.textContent = `Сегодня: ${ruDayName}, ${now.getDate()} ${MONTHS_RU[now.getMonth()]} ${now.getFullYear()} г.`;
    }

    // Ищем расписание на сегодня
    let todayLessons = [];
    for (const w of allWeeks) {
        if (!w.days) continue;
        for (let d = 0; d < w.days.length; d++) {
            const info = resolveDayTitleAndDate(w.days[d], d, w);
            if (info.dateObj && isSameDay(info.dateObj, now)) {
                todayLessons = w.days[d].lessons || [];
                break;
            }
        }
    }

    const nowMins = now.getHours() * 60 + now.getMinutes();
    if (!bellStatusEl || !lessonInfoEl) return;

    if (now.getDay() === 0 || todayLessons.length === 0) {
        bellStatusEl.textContent = 'Сегодня занятий нет';
        lessonInfoEl.textContent = '';
        return;
    }

    let currentLes = null;
    let nextLes = null;
    let currentRange = null;
    let nextRange = null;

    for (const les of todayLessons) {
        const r = parseTimeRangeToMinutes(les.time);
        if (!r) continue;
        if (nowMins >= r.start && nowMins <= r.end) {
            currentLes = les;
            currentRange = r;
            break;
        }
        if (nowMins < r.start && !nextLes) {
            nextLes = les;
            nextRange = r;
        }
    }

    if (currentLes && currentRange) {
        const left = currentRange.end - nowMins;
        bellStatusEl.textContent = `Идёт пара • до конца ${left} мин.`;
        lessonInfoEl.textContent = `${currentLes.subject}${currentLes.room ? ' • ауд. ' + currentLes.room : ''}`;
    } else if (nextLes && nextRange) {
        const wait = nextRange.start - nowMins;
        bellStatusEl.textContent = `Перемена • следующая через ${wait} мин.`;
        lessonInfoEl.textContent = `Далее: ${nextLes.subject}${nextLes.room ? ' • ауд. ' + nextLes.room : ''}`;
    } else {
        bellStatusEl.textContent = 'Занятия на сегодня завершены';
        lessonInfoEl.textContent = '';
    }
}

// Фильтры по дням
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        selectedDayFilter = btn.dataset.day;
        renderSchedule();
    });
});

// ================= АДМИН-ПАНЕЛЬ И GITHUB API С АВТО-409 =================

document.getElementById('admin-login-trigger')?.addEventListener('click', () => {
    document.getElementById('admin-login-box')?.classList.toggle('hidden');
});

document.getElementById('btn-submit-login')?.addEventListener('click', () => {
    const val = document.getElementById('admin-pass-input')?.value.trim();
    if (val === ADMIN_CODE) {
        document.getElementById('admin-login-box')?.classList.add('hidden');
        document.getElementById('admin-panel')?.classList.remove('hidden');
        renderWeeksManager();
    } else {
        showStatus('Неверный код доступа.', true);
    }
});

document.getElementById('btn-logout-admin')?.addEventListener('click', () => {
    document.getElementById('admin-panel')?.classList.add('hidden');
});

document.getElementById('btn-gh-settings')?.addEventListener('click', () => {
    const box = document.getElementById('gh-form-box');
    box?.classList.toggle('hidden');
    document.getElementById('gh-repo-input').value = localStorage.getItem(GH_REPO_KEY) || '';
    document.getElementById('gh-branch-input').value = localStorage.getItem(GH_BRANCH_KEY) || 'main';
    document.getElementById('gh-token-input').value = localStorage.getItem(GH_TOKEN_KEY) || '';
});

document.getElementById('btn-save-gh')?.addEventListener('click', () => {
    localStorage.setItem(GH_REPO_KEY, document.getElementById('gh-repo-input').value.trim());
    localStorage.setItem(GH_BRANCH_KEY, document.getElementById('gh-branch-input').value.trim() || 'main');
    localStorage.setItem(GH_TOKEN_KEY, document.getElementById('gh-token-input').value.trim());
    document.getElementById('gh-form-box')?.classList.add('hidden');
    showStatus('Настройки GitHub сохранены.');
});

document.getElementById('btn-paste-code')?.addEventListener('click', () => {
    document.getElementById('code-form-box')?.classList.toggle('hidden');
});
document.getElementById('btn-close-code')?.addEventListener('click', () => {
    document.getElementById('code-form-box')?.classList.add('hidden');
});

document.getElementById('btn-manage-weeks')?.addEventListener('click', () => {
    document.getElementById('weeks-manager-box')?.classList.toggle('hidden');
    renderWeeksManager();
});

function parseJsObjectText(text) {
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first === -1 || last === -1 || last <= first) {
        throw new Error('Не найден объект расписания в файле.');
    }
    return JSON.parse(text.slice(first, last + 1));
}

function decodeBase64Utf8(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
}

function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}

async function fetchRemoteWeeksAndSha() {
    const repo = (localStorage.getItem(GH_REPO_KEY) || '').trim();
    const token = (localStorage.getItem(GH_TOKEN_KEY) || '').trim();
    const branch = (localStorage.getItem(GH_BRANCH_KEY) || 'main').trim();
    const path = (localStorage.getItem(GH_PATH_KEY) || 'data.js').trim();

    if (!repo || !token) throw new Error('Сначала настройте репозиторий и токен GitHub.');

    const url = `https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`;
    const resp = await fetch(url, {
        cache: 'no-store',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github+json',
            'Cache-Control': 'no-cache'
        }
    });

    if (resp.status === 404) return { sha: null, weeks: [] };
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(`Ошибка доступа к GitHub (${resp.status}): ${err.message || resp.statusText}`);
    }

    const json = await resp.json();
    let weeks = [];
    if (json.content) {
        const decoded = decodeBase64Utf8(json.content);
        weeks = normalizeScheduleData(parseJsObjectText(decoded));
    }
    return { sha: json.sha, weeks };
}

async function saveWeeksToGithubWithRetry(transformFn, message, maxRetries = 3) {
    const repo = (localStorage.getItem(GH_REPO_KEY) || '').trim();
    const token = (localStorage.getItem(GH_TOKEN_KEY) || '').trim();
    const branch = (localStorage.getItem(GH_BRANCH_KEY) || 'main').trim();
    const path = (localStorage.getItem(GH_PATH_KEY) || 'data.js').trim();

    if (!repo || !token) throw new Error('Настройте репозиторий и токен GitHub.');

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const remote = await fetchRemoteWeeksAndSha();
        const nextWeeks = transformFn(remote.weeks);
        const contentStr = `window.SCHEDULE_DATA = ${JSON.stringify({
            group: 'Э-250921',
            updatedAt: new Date().toISOString(),
            weeks: nextWeeks
        }, null, 2)};
`;

        const putResp = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
            method: 'PUT',
            cache: 'no-store',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/vnd.github+json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                message,
                content: encodeBase64Utf8(contentStr),
                branch,
                ...(remote.sha ? { sha: remote.sha } : {})
            })
        });

        if (putResp.ok) {
            allWeeks = nextWeeks;
            activeWeekIndex = Math.min(activeWeekIndex, Math.max(0, allWeeks.length - 1));
            renderWeekTabs();
            renderSchedule();
            renderWeeksManager();
            return;
        }

        if (putResp.status === 409 && attempt < maxRetries) {
            await new Promise(r => setTimeout(r, 500 * attempt));
            continue;
        }

        const err = await putResp.json().catch(() => ({}));
        throw new Error(`Не удалось сохранить файл (${putResp.status}): ${err.message || putResp.statusText}`);
    }
}

async function handleIncomingDataCode(codeText) {
    const parsed = parseJsObjectText(codeText);
    const incomingWeeks = normalizeScheduleData(parsed);
    if (incomingWeeks.length === 0) throw new Error('В загруженном файле не найдено недель расписания.');

    showStatus('Публикация расписания на GitHub...');
    await saveWeeksToGithubWithRetry((remoteWeeks) => {
        const merged = [...remoteWeeks];
        incomingWeeks.forEach(iw => {
            const idx = merged.findIndex(rw => (iw.id && rw.id === iw.id) || (iw.title && rw.title === iw.title));
            if (idx !== -1) merged[idx] = iw;
            else merged.push(iw);
        });
        return merged;
    }, 'Обновлено расписание группы Э-250921');

    showStatus('Расписание успешно обновлено для всех!');
}

document.getElementById('upload-datajs-input')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
        const txt = await file.text();
        await handleIncomingDataCode(txt);
    } catch (err) {
        showStatus('Ошибка: ' + err.message, true);
    } finally {
        e.target.value = '';
    }
});

document.getElementById('btn-apply-code')?.addEventListener('click', async () => {
    try {
        const txt = document.getElementById('paste-code-area').value;
        await handleIncomingDataCode(txt);
        document.getElementById('code-form-box')?.classList.add('hidden');
    } catch (err) {
        showStatus('Ошибка: ' + err.message, true);
    }
});

function renderWeeksManager() {
    const box = document.getElementById('weeks-manager-list');
    if (!box) return;
    if (!allWeeks.length) {
        box.innerHTML = '<div class="subtitle">Нет загруженных недель.</div>';
        return;
    }
    box.innerHTML = '';
    allWeeks.forEach((w, idx) => {
        const row = document.createElement('div');
        row.className = 'wm-row';
        row.innerHTML = `
            <label class="wm-left">
                <input type="checkbox" class="wm-check" data-idx="${idx}">
                <span>${escapeHtml(w.title || 'Неделя ' + (idx + 1))}</span>
            </label>
            <button type="button" class="btn btn-danger btn-sm wm-del-one">Удалить</button>
        `;
        row.querySelector('.wm-del-one').addEventListener('click', async () => {
            try {
                showStatus(`Удаление недели «${w.title}»...`);
                await saveWeeksToGithubWithRetry(
                    (remote) => remote.filter((_, i) => i !== idx),
                    `Удалена неделя: ${w.title}`
                );
                showStatus('Неделя удалена.');
            } catch (e) {
                showStatus('Ошибка: ' + e.message, true);
            }
        });
        box.appendChild(row);
    });
}

document.getElementById('btn-delete-selected-weeks')?.addEventListener('click', async () => {
    const checks = Array.from(document.querySelectorAll('.wm-check:checked'));
    if (!checks.length) {
        showStatus('Отметьте галочками недели для удаления.', true);
        return;
    }
    const toRemove = new Set(checks.map(c => parseInt(c.dataset.idx, 10)));
    try {
        showStatus('Удаление выбранных недель...');
        await saveWeeksToGithubWithRetry(
            (remote) => remote.filter((_, i) => !toRemove.has(i)),
            'Удалены выбранные недели расписания'
        );
        showStatus('Выбранные недели удалены.');
    } catch (e) {
        showStatus('Ошибка: ' + e.message, true);
    }
});

// Инициализация
allWeeks = normalizeScheduleData(window.SCHEDULE_DATA);
activeWeekIndex = findCurrentWeekIndex(allWeeks);
renderWeekTabs();
renderSchedule();
updateClockAndLessons();
setInterval(updateClockAndLessons, 1000);
