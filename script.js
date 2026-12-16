pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const TARGET_DIGITS = '250921';
const ADMIN_CODE = '250921';

const fileInput = document.getElementById('pdf-upload');
const downloadDataBtn = document.getElementById('download-data-btn');
const adminControls = document.getElementById('admin-controls');
const adminToggleBtn = document.getElementById('admin-toggle-btn');
const scheduleGrid = document.getElementById('schedule-grid');
const periodTitle = document.getElementById('period-title');
const statusMessage = document.getElementById('status-message');
const filterBtns = document.querySelectorAll('.filter-btn');

let currentSchedule = typeof SCHEDULE_DATA !== 'undefined' ? SCHEDULE_DATA : null;
let selectedDayFilter = 'all';

window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('admin') === '1') {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
    }

    if (currentSchedule) {
        renderSchedule(currentSchedule);
    } else {
        periodTitle.textContent = 'Расписание не загружено';
        scheduleGrid.innerHTML = '<div class="empty-state"><p>Расписание пока не опубликовано.</p></div>';
    }
});

adminToggleBtn.addEventListener('click', () => {
    const code = prompt('Введите код администратора для обновления расписания:');
    if (code === ADMIN_CODE) {
        adminControls.classList.remove('hidden');
        adminToggleBtn.classList.add('hidden');
        showStatus('Режим администратора включен. Загрузите PDF, а затем скачайте обновленный файл data.js и замените его на сайте.', 'info');
    } else if (code !== null) {
        alert('Неверный код');
    }
});

fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    showStatus('Обработка PDF-файла...', 'info');

    try {
        const arrayBuffer = await file.arrayBuffer();
        const parsedData = await parseSchedulePDF(arrayBuffer);
        
        if (!parsedData.days || parsedData.days.length === 0) {
            throw new Error('Группа Э-250921 не найдена в этом файле.');
        }

        currentSchedule = parsedData;
        renderSchedule(parsedData);
        downloadDataBtn.classList.remove('hidden');
        showStatus('Расписание обновлено! Нажмите «Скачать data.js» и загрузите этот файл на хостинг (GitHub), чтобы его увидели все.', 'success');
    } catch (err) {
        console.error(err);
        showStatus('Ошибка: ' + err.message, 'error');
    } finally {
        fileInput.value = '';
    }
});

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

function normalizeStr(s) {
    return s.toUpperCase()
        .replace(/E/g, 'Е')
        .replace(/Э/g, 'Э')
        .replace(/[\u2010-\u2015\u2212\u00AD\s_-]+/g, '');
}

function isTargetGroupLabel(item, allItems) {
    if (item.x > 110) return false;
    const norm = normalizeStr(item.str);
    
    // Вариант 1: слитная или почти слитная строка (Э-250921, Э250921, E-250921)
    if (norm.includes('Э' + TARGET_DIGITS) || norm.includes('Е' + TARGET_DIGITS)) {
        return true;
    }

    // Вариант 2: только цифры 250921 в левой колонке, а буква Э рядом (сверху/слева) и это не Ю-250921
    if (norm === TARGET_DIGITS) {
        const nearby = allItems.filter(other => 
            other !== item &&
            other.x < 110 &&
            Math.abs(other.top - item.top) < 35
        );
        const hasYu = nearby.some(o => normalizeStr(o.str).includes('Ю'));
        if (!hasYu) return true;
    }

    return false;
}

async function parseSchedulePDF(arrayBuffer) {
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const allDays = [];
    let titleText = 'Расписание учебных занятий';
    let currentDayHeaders = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        
        const items = textContent.items
            .map(item => ({
                str: item.str.trim(),
                x: item.transform[4],
                top: -item.transform[5],
                width: item.width
            }))
            .filter(item => item.str.length > 0);

        const headerItem = items.find(i => i.str.includes('РАСПИСАНИЕ УЧЕБНЫХ ЗАНЯТИЙ'));
        if (headerItem) {
            titleText = headerItem.str;
        }

        const dayNames = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
        const foundDayHeaders = items
            .filter(i => dayNames.some(d => i.str.startsWith(d)))
            .sort((a, b) => a.x - b.x);

        if (foundDayHeaders.length > 0) {
            currentDayHeaders = foundDayHeaders;
        }

        if (currentDayHeaders.length === 0) {
            continue;
        }

        // Ищем ячейку с группой Э-250921 (с учетом переносов строк и разных дефисов)
        const groupItem = items.find(i => isTargetGroupLabel(i, items));
        if (!groupItem) {
            continue;
        }

        // Находим все коды групп (6 цифр подряд, например 250921, 240931) в левой колонке страницы
        const allGroupCodesOnPage = items
            .filter(i => i.x < 110 && /\d{6}/.test(i.str.replace(/\s+/g, '')))
            .sort((a, b) => a.top - b.top);

        let yStart = groupItem.top - 55;
        let yEnd = groupItem.top + 85;

        const currentIndex = allGroupCodesOnPage.findIndex(g => Math.abs(g.top - groupItem.top) < 25);
        if (currentIndex !== -1) {
            const prevGroup = allGroupCodesOnPage[currentIndex - 1];
            const nextGroup = allGroupCodesOnPage[currentIndex + 1];

            const timeSlotsNearGroup = items.filter(i => 
                i.x > 55 && i.x < 155 && 
                /\d{2}[.:]\d{2}\s*-\s*\d{2}[.:]\d{2}/.test(i.str) &&
                (!prevGroup || i.top > prevGroup.top + 35) &&
                (!nextGroup || i.top < nextGroup.top - 10)
            ).sort((a, b) => a.top - b.top);

            if (timeSlotsNearGroup.length > 0) {
                yStart = timeSlotsNearGroup[0].top - 12;
                yEnd = timeSlotsNearGroup[timeSlotsNearGroup.length - 1].top + 35;
            }
        }

        const rowTimes = items
            .filter(i => i.x > 55 && i.x < 155 && i.top >= yStart && i.top <= yEnd && /\d{2}[.:]\d{2}\s*-\s*\d{2}[.:]\d{2}/.test(i.str))
            .sort((a, b) => a.top - b.top);

        // Если времени в общей колонке нет (редкий случай), берем стандартные интервалы по вертикали
        if (rowTimes.length === 0) {
            continue;
        }

        const dayColumns = currentDayHeaders.map((dayHeader, idx) => {
            const xMin = idx === 0 ? 125 : (currentDayHeaders[idx - 1].x + dayHeader.x) / 2 - 25;
            const xMax = idx === currentDayHeaders.length - 1 ? 1000 : (dayHeader.x + currentDayHeaders[idx + 1].x) / 2 - 25;
            return {
                dayName: dayHeader.str,
                xMin,
                xMax,
                lessons: []
            };
        });

        for (let tIdx = 0; tIdx < rowTimes.length; tIdx++) {
            const timeItem = rowTimes[tIdx];
            const slotTop = timeItem.top - 10;
            const slotBottom = tIdx < rowTimes.length - 1 ? rowTimes[tIdx + 1].top - 8 : yEnd;

            dayColumns.forEach(col => {
                const localTimeItems = items.filter(i => 
                    i.x >= col.xMin && i.x <= col.xMax &&
                    i.top >= slotTop && i.top <= slotBottom &&
                    /\d{2}[.:]\d{2}\s*-\s*\d{2}[.:]\d{2}/.test(i.str)
                );

                const lessonTime = localTimeItems.length > 0 
                    ? localTimeItems.map(i => i.str).join(' ') 
                    : timeItem.str;

                const cellItems = items.filter(i => 
                    i.x >= col.xMin && i.x <= col.xMax &&
                    i.top >= slotTop && i.top <= slotBottom &&
                    !localTimeItems.includes(i)
                ).sort((a, b) => a.top - b.top || a.x - b.x);

                if (cellItems.length === 0) return;

                const colWidth = col.xMax - col.xMin;
                const roomThreshold = col.xMax - colWidth * 0.16;
                const teacherThreshold = col.xMax - colWidth * 0.42;

                const subjectParts = [];
                const teacherParts = [];
                const roomParts = [];

                cellItems.forEach(item => {
                    if (item.x >= roomThreshold || /^(С\.?\s*зал|\d{2}\.\d|Чит\.?\s*зал)$/i.test(item.str)) {
                        roomParts.push(item.str);
                    } else if (item.x >= teacherThreshold) {
                        teacherParts.push(item.str);
                    } else {
                        subjectParts.push(item.str);
                    }
                });

                const subject = subjectParts.join(' ').replace(/\s+/g, ' ').trim();
                const teacher = teacherParts.join(' ').replace(/\s+/g, ' ').trim();
                const room = roomParts.join('').replace(/\s+/g, ' ').trim();

                if (subject) {
                    col.lessons.push({
                        time: lessonTime.replace(/\s+/g, ' '),
                        subject,
                        teacher,
                        room
                    });
                }
            });
        }

        allDays.push(...dayColumns);
    }

    return {
        title: titleText,
        days: allDays
    };
}

function renderSchedule(data) {
    periodTitle.textContent = data.title;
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
