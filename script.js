const ADMIN_CODE = '250921';
const STORAGE_KEY = 'custom_schedule_data_e250921';

const fileInput = document.getElementById('datajs-upload');
const pasteCodeBtn = document.getElementById('paste-code-btn');
const pasteModal = document.getElementById('paste-modal');
const pasteTextarea = document.getElementById('paste-textarea');
const applyPasteBtn = document.getElementById('apply-paste-btn');
const cancelPasteBtn = document.getElementById('cancel-paste-btn');
const downloadDataBtn = document.getElementById('download-data-btn');
const resetDataBtn = document.getElementById('reset-data-btn');
const adminControls = document.getElementById('admin-controls');
const adminToggleBtn = document.getElementById('admin-toggle-btn');
const scheduleGrid = document.getElementById('schedule-grid');
const periodTitle = document.getElementById('period-title');
const statusMessage = document.getElementById('status-message');
const filterBtns = document.querySelectorAll('.filter-btn');

let defaultSchedule = typeof SCHEDULE_DATA !== 'undefined' ? SCHEDULE_DATA : null;
let currentSchedule = null;
let selectedDayFilter = 'all';

window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('admin') === '1') {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
    }

    const savedCustom = localStorage.getItem(STORAGE_KEY);
    if (savedCustom) {
        try {
            currentSchedule = JSON.parse(savedCustom);
            resetDataBtn.classList.remove('hidden');
            downloadDataBtn.classList.remove('hidden');
        } catch (e) {
            currentSchedule = defaultSchedule;
        }
    } else {
        currentSchedule = defaultSchedule;
    }

    if (currentSchedule) {
        renderSchedule(currentSchedule);
    } else {
        periodTitle.textContent = 'Расписание не загружено';
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Расписание пока не опубликовано.</p></div>';
    }
});

adminToggleBtn.addEventListener('click', () => {
    const code = prompt('Введите код администратора:');
    if (code === ADMIN_CODE) {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
        showStatus('Режим управления включен. Выберите новый файл data.js или вставьте его код, чтобы заменить расписание.', 'info');
    } else if (code !== null) {
        alert('Неверный код');
    }
});

// Загрузка файла data.js с устройства
fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
        const text = await file.text();
        applyNewDataJsText(text);
    } catch (err) {
        showStatus('Ошибка чтения файла: ' + err.message, 'error');
    } finally {
        fileInput.value = '';
    }
});

// Открытие поля для вставки кода вручную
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

applyPasteBtn.addEventListener('click', () => {
    const text = pasteTextarea.value.trim();
    if (!text) {
        showStatus('Вставьте текст из файла data.js в поле выше.', 'error');
        return;
    }
    try {
        applyNewDataJsText(text);
        pasteModal.classList.add('hidden');
        pasteTextarea.value = '';
    } catch (err) {
        showStatus('Ошибка: ' + err.message, 'error');
    }
});

// Разбор и замена данных из нового data.js
function applyNewDataJsText(rawText) {
    let parsed = null;

    // Пробуем распарсить как чистый JSON или вырезать объект из const SCHEDULE_DATA = { ... };
    try {
        parsed = JSON.parse(rawText);
    } catch (_) {
        const startIdx = rawText.indexOf('{');
        const endIdx = rawText.lastIndexOf('}');
        if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
            throw new Error('Неверный формат файла data.js. Внутри должен быть объект SCHEDULE_DATA.');
        }
        const jsonPart = rawText.slice(startIdx, endIdx + 1);
        try {
            parsed = JSON.parse(jsonPart);
        } catch (e) {
            // Запасной вариант через Function, если в объекте есть JS-комментарии или ключи без кавычек
            parsed = (new Function('return (' + jsonPart + ')'))();
        }
    }

    if (!parsed || !Array.isArray(parsed.days)) {
        throw new Error('В загруженном data.js отсутствует список дней (days).');
    }

    currentSchedule = parsed;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    renderSchedule(parsed);

    resetDataBtn.classList.remove('hidden');
    downloadDataBtn.classList.remove('hidden');
    showStatus('Новое расписание из data.js успешно применено! Чтобы его увидели все на GitHub, замените там старый файл data.js на новый.', 'success');
}

// Сброс к файлу data.js с сервера
resetDataBtn.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    currentSchedule = defaultSchedule;
    resetDataBtn.classList.add('hidden');
    downloadDataBtn.classList.add('hidden');
    if (currentSchedule) {
        renderSchedule(currentSchedule);
        showStatus('Возвращено основное расписание с сайта.', 'info');
    }
});

// Скачать текущий data.js
downloadDataBtn.addEventListener('click', () => {
    if (!currentSchedule) return;
    const fileContent = 'const SCHEDULE_DATA = ' + JSON.stringify(currentSchedule, null, 2) + ';\n';
    const blob = new Blob([fileContent], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'data.js';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
});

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

    const daysToRender = selectedDayFilter === 'all' 
        ? data.days 
        : [data.days[parseInt(selectedDayFilter, 10)]].filter(Boolean);

    if (daysToRender.length === 0) {
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Нет данных для выбранного дня.</p></div>';
        return;
    }

    daysToRender.forEach(day => {
        const card = document.createElement('div');
        card.className = 'day-card';

        const header = document.createElement('div');
        header.className = 'day-header';
        header.innerHTML = `<span class="day-title">${escapeHtml(day.dayName)}</span>`;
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
