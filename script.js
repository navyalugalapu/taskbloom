
// TASKBLOOM - COMPLETE JAVASCRIPT

const $ = id => document.getElementById(id);

const KEY = "taskbloom_data_v2";

let data = loadData();
let filter = "all";
let timer = 25 * 60;
let timerInterval = null;
let calendarDate = new Date();
let selectedDate = new Date().toISOString().slice(0,10);
let selectedPhoto = data.profile.photo || "";

function loadData() {
    try {
        const saved = JSON.parse(localStorage.getItem(KEY));
        if (saved && Array.isArray(saved.tasks)) return saved;
    } catch (error) {
        console.error(error);
    }

    return {
        tasks: [],
        profile: {},
        theme: "dark",
        quoteIndex: 0
    };
}

function saveData() {
    try {
        localStorage.setItem(KEY, JSON.stringify(data));
    } catch (error) {
        alert("Storage full. Please download a backup.");
    }
}

function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");

    clearTimeout(window.toastTimer);
    window.toastTimer = setTimeout(() => {
        el.classList.remove("show");
    }, 2500);
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// ADD TASK
$("task-form").addEventListener("submit", function(event) {
    event.preventDefault();

    const title = $("task-input").value.trim();

    if (!title) {
        toast("Please enter a task!");
        return;
    }

    data.tasks.unshift({
        id: Date.now().toString(),
        title: title,
        completed: false,
        priority: $("task-priority").value,
        category: $("task-category").value,
        dueDate: $("task-due-date").value,
        reminder: $("task-reminder").value,
        reminded: false
    });

    saveData();
    $("task-form").reset();
    $("task-priority").value = "medium";
    renderAll();
    toast("Task added successfully!");
});

// DISPLAY TASKS
function renderTasks() {
    const list = $("task-list");
    const category = $("category-filter").value;

    let tasks = data.tasks.filter(task => {
        const filterMatch =
            filter === "all" ||
            (filter === "pending" && !task.completed) ||
            (filter === "completed" && task.completed);

        const categoryMatch =
            category === "all" || task.category === category;

        return filterMatch && categoryMatch;
    });

    list.innerHTML = tasks.map(task => `
        <div class="task-item ${task.completed ? "completed" : ""}" data-id="${escapeHTML(task.id)}">

            <input class="task-check" type="checkbox"
                ${task.completed ? "checked" : ""}>

            <div>
                <p class="task-title">${escapeHTML(task.title)}</p>
                <div class="task-meta">
                    <span class="priority-${escapeHTML(task.priority)}">
                        ${escapeHTML(task.priority)} priority
                    </span>
                    <span>${escapeHTML(task.category)}</span>
                    <span>${task.dueDate ? "Due: " + escapeHTML(task.dueDate) : "No due date"}</span>
                </div>
            </div>

            <div class="task-actions">
                <button class="edit-task" type="button">Edit</button>
                <button class="delete-task" type="button">Delete</button>
            </div>
        </div>
    `).join("");

    $("empty-message").style.display = tasks.length ? "none" : "block";
}

$("task-list").addEventListener("change", function(event) {
    if (!event.target.classList.contains("task-check")) return;

    const id = event.target.closest(".task-item").dataset.id;
    const task = data.tasks.find(t => t.id === id);

    if (task) {
        task.completed = event.target.checked;
        saveData();
        renderAll();
    }
});

$("task-list").addEventListener("click", function(event) {
    const item = event.target.closest(".task-item");
    if (!item) return;

    const task = data.tasks.find(t => t.id === item.dataset.id);
    if (!task) return;

    if (event.target.classList.contains("delete-task")) {
        if (confirm("Delete this task?")) {
            data.tasks = data.tasks.filter(t => t.id !== task.id);
            saveData();
            renderAll();
            toast("Task deleted!");
        }
    }

    if (event.target.classList.contains("edit-task")) {
        const newTitle = prompt("Edit task:", task.title);

        if (newTitle && newTitle.trim()) {
            task.title = newTitle.trim();
            saveData();
            renderAll();
            toast("Task updated!");
        }
    }
});

// FILTERS
document.querySelectorAll(".filter-btn").forEach(button => {
    button.addEventListener("click", function() {
        filter = this.dataset.filter;

        document.querySelectorAll(".filter-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        this.classList.add("active");
        renderTasks();
    });
});

$("category-filter").addEventListener("change", renderTasks);

// DASHBOARD
function renderStats() {
    const total = data.tasks.length;
    const completed = data.tasks.filter(t => t.completed).length;
    const pending = total - completed;
    const progress = total ? Math.round(completed / total * 100) : 0;

    $("total-count").textContent = total;
    $("completed-count").textContent = completed;
    $("pending-count").textContent = pending;
    $("progress-count").textContent = progress + "%";
}

function renderAll() {
    renderTasks();
    renderStats();
    renderCalendar();
}

// SEARCH - ENTER BUTTON
$("search-form").addEventListener("submit", function(event) {
    event.preventDefault();

    const query = $("search-input").value.trim().toLowerCase();

    const results = data.tasks.filter(task =>
        (task.title + " " + task.category + " " + task.priority)
        .toLowerCase().includes(query)
    );

    const box = $("search-results");
    box.classList.add("visible");

    box.innerHTML = `
        <h3>${results.length} search result(s)</h3>
        ${results.map(task => `
            <p>${task.completed ? "✓" : "○"} ${escapeHTML(task.title)}
            — ${escapeHTML(task.category)}</p>
        `).join("") || "<p>No matching tasks found.</p>"}
    `;
});

$("clear-search").addEventListener("click", function() {
    $("search-input").value = "";
    $("search-results").classList.remove("visible");
    $("search-results").innerHTML = "";
});

// THEME SWITCHER
function applyTheme() {
    document.body.classList.toggle("light", data.theme === "light");
    $("theme-toggle").textContent =
        data.theme === "light" ? "☾" : "☀";
}

$("theme-toggle").addEventListener("click", function() {
    data.theme = data.theme === "light" ? "dark" : "light";
    saveData();
    applyTheme();
});

// PROFILE
function renderProfile() {
    const p = data.profile;

    $("profile-name").value = p.name || "";
    $("profile-email").value = p.email || "";
    $("profile-bio").value = p.bio || "";

    $("welcome-heading").textContent =
        p.name ? "Hello, " + p.name + "!" : "Hello, welcome back!";

    $("profile-placeholder").textContent =
        (p.name || "N").charAt(0).toUpperCase();

    if (p.photo) {
        $("profile-preview").src = p.photo;
        $("profile-preview").hidden = false;
        $("profile-placeholder").hidden = true;
    } else {
        $("profile-preview").hidden = true;
        $("profile-placeholder").hidden = false;
    }
}

$("profile-form").addEventListener("submit", function(event) {
    event.preventDefault();

    data.profile = {
        name: $("profile-name").value.trim(),
        email: $("profile-email").value.trim(),
        bio: $("profile-bio").value.trim(),
        photo: selectedPhoto
    };

    saveData();
    renderProfile();
    toast("Profile saved!");
});

$("profile-photo").addEventListener("change", function(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/") || file.size > 1000000) {
        toast("Choose an image under 1 MB.");
        return;
    }

    const reader = new FileReader();

    reader.onload = function() {
        selectedPhoto = reader.result;
        $("profile-preview").src = selectedPhoto;
        $("profile-preview").hidden = false;
        $("profile-placeholder").hidden = true;
    };

    reader.readAsDataURL(file);
});

// POMODORO
function updateTimer() {
    const minutes = Math.floor(timer / 60);
    const seconds = timer % 60;

    $("timer-display").textContent =
        String(minutes).padStart(2,"0") + ":" +
        String(seconds).padStart(2,"0");
}

document.querySelectorAll(".mode-btn").forEach(button => {
    button.addEventListener("click", function() {
        clearInterval(timerInterval);
        timerInterval = null;

        document.querySelectorAll(".mode-btn").forEach(b => b.classList.remove("active"));
        this.classList.add("active");

        timer = Number(this.dataset.minutes) * 60;
        $("timer-mode-label").textContent = "Ready to focus";
        updateTimer();
    });
});

$("start-timer").addEventListener("click", function() {
    if (timerInterval) return;

    timerInterval = setInterval(function() {
        timer--;
        updateTimer();

        if (timer <= 0) {
            clearInterval(timerInterval);
            timerInterval = null;
            $("timer-mode-label").textContent = "Session completed!";
            toast("Great work! Time is up.");
        }
    }, 1000);
});

$("pause-timer").addEventListener("click", function() {
    clearInterval(timerInterval);
    timerInterval = null;
    $("timer-mode-label").textContent = "Paused";
});

$("reset-timer").addEventListener("click", function() {
    clearInterval(timerInterval);
    timerInterval = null;

    const active = document.querySelector(".mode-btn.active");
    timer = Number(active.dataset.minutes) * 60;

    $("timer-mode-label").textContent = "Ready to focus";
    updateTimer();
});

// DAILY MOTIVATION
const quotes = [
    "Small steps every day lead to big achievements.",
    "Believe in yourself and your dreams.",
    "Progress, not perfection.",
    "Every day is a new beginning.",
    "You are capable of amazing things!"
];

$("new-quote-btn").addEventListener("click", function() {
    data.quoteIndex = (data.quoteIndex + 1) % quotes.length;
    $("quote-text").textContent = quotes[data.quoteIndex];
    saveData();
});

function showQuote() {
    $("quote-text").textContent = quotes[data.quoteIndex % quotes.length];
}

// CALENDAR
function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    $("calendar-month").textContent =
        calendarDate.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        });

    const firstDay = new Date(year, month, 1).getDay();
    const days = new Date(year, month + 1, 0).getDate();

    let html = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]
        .map(day => `<div class="calendar-cell weekday">${day}</div>`)
        .join("");

    for (let i = 0; i < firstDay; i++) {
        html += `<div class="calendar-cell"></div>`;
    }

    for (let day = 1; day <= days; day++) {
        const key = [
            year,
            String(month + 1).padStart(2,"0"),
            String(day).padStart(2,"0")
        ].join("-");

        const hasTask = data.tasks.some(t => t.dueDate === key);
        const today = key === new Date().toLocaleDateString("en-CA");

        html += `
            <button type="button"
                class="calendar-cell ${hasTask ? "has-task" : ""} ${today ? "today" : ""} ${key === selectedDate ? "selected" : ""}"
                data-date="${key}">
                ${day}
            </button>
        `;
    }

    $("calendar-container").innerHTML = html;
    showCalendarTasks();
}

function showCalendarTasks() {
    const tasks = data.tasks.filter(t => t.dueDate === selectedDate);

    $("calendar-day-tasks").innerHTML =
        `<strong>${selectedDate}</strong><br>` +
        (tasks.length
            ? tasks.map(t => (t.completed ? "✓ " : "○ ") + escapeHTML(t.title)).join("<br>")
            : "No tasks due on this date.");
}

$("calendar-container").addEventListener("click", function(event) {
    const button = event.target.closest("[data-date]");
    if (!button) return;

    selectedDate = button.dataset.date;
    renderCalendar();
});

$("prev-month").addEventListener("click", function() {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
});

$("next-month").addEventListener("click", function() {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
});

// DUE DATE REMINDERS
function checkReminders() {
    const now = new Date();

    data.tasks.forEach(task => {
        if (task.reminder && !task.completed && !task.reminded &&
            new Date(task.reminder) <= now) {

            task.reminded = true;
            saveData();
            toast("Reminder: " + task.title);

            if ("Notification" in window &&
                Notification.permission === "granted") {
                new Notification("TaskBloom Reminder", {
                    body: task.title
                });
            }
        }
    });
}

setInterval(checkReminders, 30000);

// BACKUP DOWNLOAD
$("export-backup").addEventListener("click", function() {
    const backup = {
        app: "TaskBloom",
        date: new Date().toISOString(),
        data: data
    };

    const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "TaskBloom-Backup.json";
    link.click();

    URL.revokeObjectURL(url);
    $("backup-status").textContent = "Backup downloaded successfully!";
});

// BACKUP RESTORE
$("import-backup").addEventListener("change", async function(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
        const backup = JSON.parse(await file.text());
        const restored = backup.data || backup;

        if (!Array.isArray(restored.tasks)) {
            throw new Error("Invalid backup file");
        }

        if (!confirm("Restore backup? Current data will be replaced.")) return;

        data = {
            tasks: restored.tasks,
            profile: restored.profile || {},
            theme: restored.theme || "dark",
            quoteIndex: restored.quoteIndex || 0
        };

        selectedPhoto = data.profile.photo || "";
        saveData();
        applyTheme();
        renderProfile();
        showQuote();
        renderAll();

        $("backup-status").textContent = "Backup restored successfully!";
        toast("Backup restored!");
    } catch (error) {
        toast("Unable to restore this backup file.");
    }

    event.target.value = "";
});

// CLOUD BACKUP PLACEHOLDERS
// Firebase setup is required before these buttons can save cloud data.
["cloud-signup","cloud-login","cloud-backup","cloud-restore","cloud-logout"]
.forEach(id => {
    $(id).addEventListener("click", function() {
        $("cloud-account-status").textContent =
            "Firebase is not configured. Set up Firebase Authentication and Firestore first.";
        toast("Cloud backup setup required.");
    });
});

// INITIAL LOAD
$("today-date").textContent = new Date().toDateString();

applyTheme();
renderProfile();
showQuote();
updateTimer();
renderAll();
