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
const progressWrap = document.getElementById('progress-wrap');
const progressText = document.getElementById('progress-text');
const progressFill = document.getElementById('progress-fill');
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
        showStatus('Режим администратора включен. Загрузите PDF или скриншоты расписания, затем скачайте data.js и замените его на сайте.', 'info');
    } else if (code !== null) {
        alert('Неверный код');
    }
});

fileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    showStatus('Анализ загруженных файлов...', 'info');
    downloadDataBtn.classList.add('hidden');

    try {
        const parsedData = await processUploadedFiles(files);
        hideProgress();

        if (!parsedData.days || parsedData.days.length === 0) {
            throw new Error('Группа Э-250921 не найдена. Попробуйте загрузить более четкий PDF или скриншот.');
        }

        currentSchedule = parsedData;
        renderSchedule(parsedData);
        downloadDataBtn.classList.remove('hidden');
        showStatus('Расписание успешно обновлено! Нажмите «Скачать data.js» и замените файл в репозитории, чтобы его увидели все.', 'success');
    } catch (err) {
        hideProgress();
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

function setProgress(percent, text) {
    progressWrap.classList.remove('hidden');
    progressFill.style.width = Math.min(100, Math.max(0, percent)) + '%';
    if (text) progressText.textContent = text;
}

function hideProgress() {
    progressWrap.classList.add('hidden');
}

async function processUploadedFiles(files) {
    const combinedDays = [];
    let detectedTitle = '';
    let lastDayHeaders = [];

    for (let fIdx = 0; fIdx < files.length; fIdx++) {
        const file = files[fIdx];

        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
            const buffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

            for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                setProgress(((pageNum - 1) / pdf.numPages) * 100, `Проверка страницы ${pageNum} из ${pdf.numPages}...`);
                const page = await pdf.getPage(pageNum);
                const textContent = await page.getTextContent();

                let items = textContent.items
                    .map(item => ({
                        str: item.str.trim(),
                        x: item.transform[4],
                        top: -item.transform[5],
                        width: item.width
                    }))
                    .filter(item => item.str.length > 0);

                let res = { title: '', dayHeaders: [], days: [] };

                // Сначала пробуем извлечь как обычный текстовый PDF
                if (items.length >= 15) {
                    res = extractGroupFromItems(items, lastDayHeaders);
                }

                // Если в PDF нет текстового слоя (скан/картинки) ИЛИ группа не нашлась из-за кривой кодировки -> распознаем страницу как фото (OCR)
                if (items.length < 15 || res.days.length === 0) {
                    setProgress(((pageNum - 1) / pdf.numPages) * 100, `Распознаем страницу ${pageNum} из ${pdf.numPages} как изображение (OCR)...`);
                    const viewport = page.getViewport({ scale: 2.2 });
                    const canvas = document.createElement('canvas');
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;
                    const ctx = canvas.getContext('2d');
                    await page.render({ canvasContext: ctx, viewport }).promise;

                    const ocrItems = await recognizeImageItems(canvas, (p) => {
                        setProgress(((pageNum - 1 + p) / pdf.numPages) * 100, `OCR страницы ${pageNum}/${pdf.numPages}: ${Math.round(p * 100)}%`);
                    });

                    res = extractGroupFromItems(ocrItems, lastDayHeaders);
                }

                if (res.title) detectedTitle = res.title;
                if (res.dayHeaders.length) lastDayHeaders = res.dayHeaders;
                if (res.days.length) combinedDays.push(...res.days);
            }
        } else if (file.type.startsWith('image/')) {
            setProgress((fIdx / files.length) * 100, `Распознаем изображение ${fIdx + 1} из ${files.length}...`);
            const img = await loadImageElement(file);
            const canvas = preprocessImageToCanvas(img);
            const ocrItems = await recognizeImageItems(canvas, (p) => {
                setProgress(((fIdx + p) / files.length) * 100, `OCR картинки ${fIdx + 1}/${files.length}: ${Math.round(p * 100)}%`);
            });

            const res = extractGroupFromItems(ocrItems, lastDayHeaders);
            if (res.title) detectedTitle = res.title;
            if (res.dayHeaders.length) lastDayHeaders = res.dayHeaders;
            if (res.days.length) combinedDays.push(...res.days);
        }
    }

    return {
        title: detectedTitle || 'РАСПИСАНИЕ УЧЕБНЫХ ЗАНЯТИЙ',
        days: combinedDays
    };
}

function loadImageElement(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Не удалось открыть изображение')); };
        img.src = url;
    });
}

function preprocessImageToCanvas(img) {
    const scale = img.width < 1600 ? 2 : 1.5;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
}

async function recognizeImageItems(canvas, onProgress) {
    const result = await Tesseract.recognize(canvas, 'rus', {
        logger: m => {
            if (m.status === 'recognizing text' && onProgress) {
                onProgress(m.progress || 0);
            }
        }
    });

    const normFactor = 842 / canvas.width;
    const words = result.data.words || [];
    return words
        .map(w => ({
            str: (w.text || '').trim(),
            x: w.bbox.x0 * normFactor,
            top: w.bbox.y0 * normFactor,
            width: (w.bbox.x1 - w.bbox.x0) * normFactor
        }))
        .filter(w => w.str.length > 0 && w.str !== '|' && w.str !== '—');
}

function normalizeStr(s) {
    return s.toUpperCase()
        .replace(/E/g, 'Е')
        .replace(/[\u2010-\u2015\u2212\u00AD\s_-]+/g, '');
}

function isTargetGroupLabel(item, allItems) {
    if (item.x > 115) return false;
    const norm = normalizeStr(item.str);
    if (norm.includes('Э' + TARGET_DIGITS) || norm.includes('Е' + TARGET_DIGITS) || norm.includes('3' + TARGET_DIGITS)) {
        return true;
    }
    if (norm.includes(TARGET_DIGITS)) {
        const nearby = allItems.filter(other =>
            other !== item && other.x < 115 && Math.abs(other.top - item.top) < 35
        );
        const hasYu = nearby.some(o => normalizeStr(o.str).includes('Ю'));
        if (!hasYu) return true;
    }
    return false;
}

function extractGroupFromItems(items, fallbackDayHeaders) {
    let title = '';
    const dayNames = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];

    const dayWordItems = items
        .filter(i => dayNames.some(d => i.str.toLowerCase().startsWith(d.toLowerCase().slice(0, 6))))
        .sort((a, b) => a.x - b.x);

    const dayHeaders = dayWordItems.map(dw => {
        const dateNearby = items.find(other =>
            other !== dw &&
            Math.abs(other.top - dw.top) < 15 &&
            other.x > dw.x &&
            other.x - dw.x < 150 &&
            /\d{2}\.\d{2}\.\d{2}/.test(other.str)
        );
        return {
            str: dateNearby ? `${dw.str} ${dateNearby.str}` : dw.str,
            x: dw.x,
            top: dw.top
        };
    });

    const activeHeaders = dayHeaders.length > 0 ? dayHeaders : fallbackDayHeaders;

    const titleLine = items.filter(i => i.top < (activeHeaders[0]?.top || 120) && /РАСПИСАНИЕ/i.test(i.str));
    if (titleLine.length > 0) {
        const tTop = titleLine[0].top;
        title = items
            .filter(i => Math.abs(i.top - tTop) < 12)
            .sort((a, b) => a.x - b.x)
            .map(i => i.str)
            .join(' ');
    }

    if (activeHeaders.length === 0) return { title, dayHeaders, days: [] };

    const groupItem = items.find(i => isTargetGroupLabel(i, items));
    if (!groupItem) return { title, dayHeaders, days: [] };

    const allGroupCodes = items
        .filter(i => i.x < 115 && /\d{6}/.test(i.str.replace(/\s+/g, '')))
        .sort((a, b) => a.top - b.top);

    let yStart = groupItem.top - 55;
    let yEnd = groupItem.top + 95;

    const currentIndex = allGroupCodes.findIndex(g => Math.abs(g.top - groupItem.top) < 25);
    if (currentIndex !== -1) {
        const prevGroup = allGroupCodes[currentIndex - 1];
        const nextGroup = allGroupCodes[currentIndex + 1];

        const timeSlots = findTimeSlots(items, 55, 160,
            prevGroup ? prevGroup.top + 35 : 0,
            nextGroup ? nextGroup.top - 8 : Infinity
        );

        if (timeSlots.length > 0) {
            yStart = timeSlots[0].top - 12;
            yEnd = timeSlots[timeSlots.length - 1].top + 38;
        }
    }

    const rowTimes = findTimeSlots(items, 55, 160, yStart, yEnd);
    if (rowTimes.length === 0) return { title, dayHeaders, days: [] };

    const dayColumns = activeHeaders.map((dayHeader, idx) => {
        const xMin = idx === 0 ? 125 : (activeHeaders[idx - 1].x + dayHeader.x) / 2 - 25;
        const xMax = idx === activeHeaders.length - 1 ? 1000 : (dayHeader.x + activeHeaders[idx + 1].x) / 2 - 25;
        return { dayName: dayHeader.str, xMin, xMax, lessons: [] };
    });

    for (let tIdx = 0; tIdx < rowTimes.length; tIdx++) {
        const timeItem = rowTimes[tIdx];
        const slotTop = timeItem.top - 10;
        const slotBottom = tIdx < rowTimes.length - 1 ? rowTimes[tIdx + 1].top - 8 : yEnd;

        dayColumns.forEach(col => {
            const localTimes = findTimeSlots(items, col.xMin, col.xMax, slotTop, slotBottom);
            const lessonTime = localTimes.length > 0 ? localTimes[0].str : timeItem.str;

            const cellItems = items.filter(i =>
                i.x >= col.xMin && i.x <= col.xMax &&
                i.top >= slotTop && i.top <= slotBottom &&
                !isPartOfTime(i, col.xMin)
            ).sort((a, b) => Math.abs(a.top - b.top) < 6 ? a.x - b.x : a.top - b.top);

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
                col.lessons.push({ time: lessonTime, subject, teacher, room });
            }
        });
    }

    return { title, dayHeaders, days: dayColumns };
}

function findTimeSlots(items, xMin, xMax, yMin, yMax) {
    const zoneItems = items.filter(i => i.x >= xMin && i.x <= xMax && i.top >= yMin && i.top <= yMax);
    const lines = [];
    zoneItems.sort((a, b) => a.top - b.top || a.x - b.x).forEach(it => {
        const line = lines.find(l => Math.abs(l.top - it.top) < 8);
        if (line) {
            line.parts.push(it);
        } else {
            lines.push({ top: it.top, parts: [it] });
        }
    });

    return lines
        .map(l => ({
            top: l.top,
            str: l.parts.sort((a, b) => a.x - b.x).map(p => p.str).join(' ').replace(/\s*-\s*/g, ' - ').trim()
        }))
        .filter(l => /\d{2}[.:]\d{2}\s*-\s*\d{2}[.:]\d{2}/.test(l.str));
}

function isPartOfTime(item, xMin) {
    if (/^\d{2}[.:]\d{2}\s*-\s*\d{2}[.:]\d{2}$/.test(item.str)) return true;
    if (item.x > xMin + 65) return false;
    return /^(\d{2}[.:]\d{2}|-)$/.test(item.str);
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
