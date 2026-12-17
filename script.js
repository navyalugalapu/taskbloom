
/* ==========================================
   TASKBLOOM 🪷
   COMPLETE JAVASCRIPT
========================================== */

"use strict";

// ==========================================
// 1. STORAGE
// ==========================================

const STORAGE_KEY = "taskbloom_data_v2";

let appData = {
    tasks: [],
    profile: {
        name: "",
        email: "",
        bio: "",
        photo: ""
    },
    theme: "dark"
};

function loadData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (saved) {
            const parsed = JSON.parse(saved);

            appData = {
                ...appData,
                ...parsed,
                profile: {
                    ...appData.profile,
                    ...(parsed.profile || {})
                },
                tasks: Array.isArray(parsed.tasks)
                    ? parsed.tasks
                    : []
            };
        }
    } catch (error) {
        console.error("Unable to load saved data:", error);
    }
}

function saveData() {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(appData)
        );
        return true;
    } catch (error) {
        console.error("Unable to save data:", error);
        showToast("Storage full! Download a backup and remove some data.");
        return false;
    }
}

loadData();


// ==========================================
// 2. HELPER FUNCTIONS
// ==========================================

function getElement(id) {
    return document.getElementById(id);
}

function showToast(message) {
    let toast = getElement("taskbloom-toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "taskbloom-toast";

        Object.assign(toast.style, {
            position: "fixed",
            bottom: "25px",
            left: "50%",
            transform: "translateX(-50%)",
            background: "#ff8fc2",
            color: "#321d2b",
            padding: "13px 22px",
            borderRadius: "12px",
            fontWeight: "800",
            zIndex: "9999",
            boxShadow: "0 5px 20px rgba(0,0,0,.25)",
            maxWidth: "90%",
            textAlign: "center"
        });

        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.style.display = "block";

    clearTimeout(toast.hideTimer);

    toast.hideTimer = setTimeout(() => {
        toast.style.display = "none";
    }, 3000);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function createId() {
    return Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);
}


// ==========================================
// 3. THEME SWITCHER
// ==========================================

function applyTheme() {
    document.documentElement.setAttribute(
        "data-theme",
        appData.theme === "light" ? "light" : "dark"
    );

    const button = getElement("theme-toggle");

    if (button) {
        button.textContent =
            appData.theme === "light"
                ? "☀️ Light"
                : "🌙 Dark";
    }
}

getElement("theme-toggle")?.addEventListener("click", () => {
    appData.theme =
        appData.theme === "dark" ? "light" : "dark";

    applyTheme();
    saveData();
});


// ==========================================
// 4. TASK MANAGEMENT
// ==========================================

const taskForm = getElement("task-form");
const taskInput = getElement("task-input");
const taskList = getElement("task-list");

let currentFilter = "all";
let currentCategory = "all";
let currentSearch = "";
let editingTaskId = null;

taskForm?.addEventListener("submit", event => {
    event.preventDefault();

    const title = taskInput.value.trim();

    if (!title) {
        showToast("Please enter a task!");
        return;
    }

    const priority = getElement("task-priority").value;
    const category = getElement("task-category").value;
    const dueDate = getElement("task-due-date").value;
    const reminder = getElement("task-reminder").value;

    if (editingTaskId) {
        const task = appData.tasks.find(
            item => item.id === editingTaskId
        );

        if (task) {
            Object.assign(task, {
                title,
                priority,
                category,
                dueDate,
                reminder
            });
        }

        editingTaskId = null;
        getElement("add-task-btn").textContent = "+ Add Task";

        showToast("Task updated successfully!");
    } else {
        appData.tasks.push({
            id: createId(),
            title,
            priority,
            category,
            dueDate,
            reminder,
            completed: false,
            notified: false,
            createdAt: new Date().toISOString()
        });

        showToast("New task added! ✨");
    }

    taskForm.reset();

    saveData();
    renderAll();
});


// ==========================================
// 5. DISPLAY TASKS
// ==========================================

function renderTasks() {
    if (!taskList) return;

    let tasks = [...appData.tasks];

    if (currentFilter === "pending") {
        tasks = tasks.filter(task => !task.completed);
    }

    if (currentFilter === "completed") {
        tasks = tasks.filter(task => task.completed);
    }

    if (currentCategory !== "all") {
        tasks = tasks.filter(
            task => task.category === currentCategory
        );
    }

    if (currentSearch) {
        tasks = tasks.filter(task =>
            task.title.toLowerCase().includes(currentSearch) ||
            task.category.toLowerCase().includes(currentSearch)
        );
    }

    tasks.sort((a, b) => {
        const dateA = a.dueDate || "9999-12-31";
        const dateB = b.dueDate || "9999-12-31";

        return dateA.localeCompare(dateB);
    });

    const emptyMessage = getElement("empty-message");

    if (emptyMessage) {
        emptyMessage.style.display =
            tasks.length === 0 ? "block" : "none";

        emptyMessage.textContent = currentSearch
            ? "No matching tasks found."
            : "No tasks yet. Add your first task! 🌷";
    }

    taskList.innerHTML = tasks.map(task => `
        <div class="task-item ${task.completed ? "completed" : ""}"
             data-id="${escapeHTML(task.id)}">

            <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:0;">

                <input
                    type="checkbox"
                    class="complete-task"
                    data-id="${escapeHTML(task.id)}"
                    ${task.completed ? "checked" : ""}
                    aria-label="Complete task"
                >

                <div style="min-width:0;">

                    <div class="task-title">
                        ${escapeHTML(task.title)}
                    </div>

                    <div class="task-meta">
                        ${escapeHTML(task.category)}
                        · ${escapeHTML(task.priority)}
                        ${task.dueDate
                            ? " · Due: " + escapeHTML(task.dueDate)
                            : ""}
                    </div>

                    <div style="margin-top:7px; display:flex; gap:6px; flex-wrap:wrap;">

                        <span class="priority">
                            ${escapeHTML(task.priority)}
                        </span>

                        <span class="category">
                            ${escapeHTML(task.category)}
                        </span>

                        <span class="status">
                            ${task.completed ? "Completed" : "Pending"}
                        </span>

                    </div>

                </div>

            </div>

            <div class="task-actions">

                <button
                    type="button"
                    class="edit-task"
                    data-id="${escapeHTML(task.id)}">
                    Edit
                </button>

                <button
                    type="button"
                    class="delete-btn delete-task"
                    data-id="${escapeHTML(task.id)}">
                    Delete
                </button>

            </div>

        </div>
    `).join("");

    renderStats();
}


// ==========================================
// 6. COMPLETE / EDIT / DELETE TASKS
// ==========================================

taskList?.addEventListener("change", event => {
    if (!event.target.matches(".complete-task")) return;

    const id = event.target.dataset.id;

    const task = appData.tasks.find(
        item => item.id === id
    );

    if (!task) return;

    task.completed = event.target.checked;

    saveData();
    renderAll();

    showToast(
        task.completed
            ? "Great job! Task completed 🎉"
            : "Task moved to pending."
    );
});

taskList?.addEventListener("click", event => {
    const editButton = event.target.closest(".edit-task");
    const deleteButton = event.target.closest(".delete-task");

    if (editButton) {
        const task = appData.tasks.find(
            item => item.id === editButton.dataset.id
        );

        if (!task) return;

        taskInput.value = task.title;
        getElement("task-priority").value = task.priority;
        getElement("task-category").value = task.category;
        getElement("task-due-date").value = task.dueDate || "";
        getElement("task-reminder").value = task.reminder || "";

        editingTaskId = task.id;

        getElement("add-task-btn").textContent = "Update Task";

        taskInput.focus();
        getElement("tasks").scrollIntoView({
            behavior: "smooth"
        });
    }

    if (deleteButton) {
        const confirmed = confirm(
            "Are you sure you want to delete this task?"
        );

        if (!confirmed) return;

        appData.tasks = appData.tasks.filter(
            item => item.id !== deleteButton.dataset.id
        );

        saveData();
        renderAll();
        showToast("Task deleted.");
    }
});


// ==========================================
// 7. TASK FILTERS
// ==========================================

document.querySelectorAll(".filter-btn").forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;

        document.querySelectorAll(".filter-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        renderTasks();
    });
});

getElement("category-filter")?.addEventListener("change", event => {
    currentCategory = event.target.value;
    renderTasks();
});


// ==========================================
// 8. SEARCH TASKS
// ==========================================

const searchForm = getElement("search-form");
const searchInput = getElement("search-input");
const searchResults = getElement("search-results");

searchForm?.addEventListener("submit", event => {
    event.preventDefault();

    currentSearch = searchInput.value.trim().toLowerCase();

    if (!currentSearch) {
        showToast("Enter something to search!");
        return;
    }

    const results = appData.tasks.filter(task =>
        task.title.toLowerCase().includes(currentSearch) ||
        task.category.toLowerCase().includes(currentSearch)
    );

    searchResults.classList.add("visible");

    searchResults.innerHTML = `
        <div class="panel">
            <h2>Search Results 🔍</h2>
            <p style="color:var(--muted); margin-bottom:15px;">
                ${results.length} task(s) found.
            </p>
            <div id="search-result-list" class="task-list"></div>
        </div>
    `;

    const resultList = getElement("search-result-list");

    resultList.innerHTML = results.map(task => `
        <div class="task-item ${task.completed ? "completed" : ""}">

            <div>
                <div class="task-title">
                    ${escapeHTML(task.title)}
                </div>

                <div class="task-meta">
                    ${escapeHTML(task.category)}
                    · ${escapeHTML(task.priority)}
                    · ${task.completed ? "Completed" : "Pending"}
                </div>
            </div>

            <button
                type="button"
                class="search-open-task"
                data-id="${escapeHTML(task.id)}">
                View Task
            </button>

        </div>
    `).join("") || `
        <p style="color:var(--muted);">
            No matching tasks found.
        </p>
    `;

    searchResults.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
});

searchResults?.addEventListener("click", event => {
    const button = event.target.closest(".search-open-task");

    if (!button) return;

    currentSearch = "";
    searchInput.value = "";
    searchResults.classList.remove("visible");
    searchResults.innerHTML = "";

    currentFilter = "all";
    currentCategory = "all";

    getElement("category-filter").value = "all";

    document.querySelectorAll(".filter-btn").forEach(btn => {
        btn.classList.toggle(
            "active",
            btn.dataset.filter === "all"
        );
    });

    renderTasks();

    getElement("tasks").scrollIntoView({
        behavior: "smooth"
    });
});

getElement("clear-search")?.addEventListener("click", () => {
    searchInput.value = "";
    currentSearch = "";

    searchResults.classList.remove("visible");
    searchResults.innerHTML = "";

    renderTasks();
});


// ==========================================
// 9. PRODUCTIVITY STATISTICS
// ==========================================

function renderStats() {
    const total = appData.tasks.length;

    const completed = appData.tasks.filter(
        task => task.completed
    ).length;

    const pending = total - completed;

    const percentage = total
        ? Math.round((completed / total) * 100)
        : 0;

    getElement("total-count").textContent = total;
    getElement("completed-count").textContent = completed;
    getElement("pending-count").textContent = pending;
    getElement("progress-count").textContent = percentage + "%";
}


// ==========================================
// 10. CALENDAR
// ==========================================

let calendarDate = new Date();
let selectedCalendarDate = null;

function renderCalendar() {
    const container = getElement("calendar-container");

    if (!container) return;

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    getElement("calendar-month").textContent =
        calendarDate.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        });

    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    let html = weekdays.map(day => `
        <div style="color:var(--accent); font-weight:900;">
            ${day}
        </div>
    `).join("");

    for (let i = 0; i < firstDay; i++) {
        html += `<div></div>`;
    }

    const today = new Date();

    for (let day = 1; day <= totalDays; day++) {
        const date = new Date(year, month, day);
        const dateString = [
            year,
            String(month + 1).padStart(2, "0"),
            String(day).padStart(2, "0")
        ].join("-");

        const isToday =
            date.toDateString() === today.toDateString();

        const hasTask = appData.tasks.some(
            task => task.dueDate === dateString
        );

        const isSelected = selectedCalendarDate === dateString;

        html += `
            <button
                type="button"
                class="calendar-day ${isToday ? "today" : ""} ${hasTask ? "has-task" : ""}"
                data-date="${dateString}"
                style="
                    background:${isSelected ? "var(--accent)" : ""};
                    color:${isSelected ? "#321d2b" : ""};
                    position:relative;
                ">
                ${day}
                ${hasTask ? '<span style="color:var(--accent);"> ●</span>' : ""}
            </button>
        `;
    }

    container.innerHTML = html;

    renderCalendarDayTasks();
}

function renderCalendarDayTasks() {
    const output = getElement("calendar-day-tasks");

    if (!output) return;

    if (!selectedCalendarDate) {
        output.innerHTML = `
            <p style="color:var(--muted);">
                Select a date to view your tasks.
            </p>
        `;
        return;
    }

    const tasks = appData.tasks.filter(
        task => task.dueDate === selectedCalendarDate
    );

    output.innerHTML = `
        <h3 style="margin-bottom:10px;">
            Tasks on ${escapeHTML(selectedCalendarDate)}
        </h3>

        ${tasks.length
            ? tasks.map(task => `
                <p style="padding:8px 0; border-bottom:1px solid var(--border);">
                    ${task.completed ? "☑" : "○"}
                    ${escapeHTML(task.title)}
                </p>
            `).join("")
            : '<p style="color:var(--muted);">No tasks on this date.</p>'
        }
    `;
}

getElement("calendar-container")?.addEventListener("click", event => {
    const button = event.target.closest(".calendar-day");

    if (!button) return;

    selectedCalendarDate = button.dataset.date;

    renderCalendar();
});

getElement("prev-month")?.addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
});

getElement("next-month")?.addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
});


// ==========================================
// 11. POMODORO TIMER
// ==========================================

let timerSeconds = 25 * 60;
let timerInterval = null;
let selectedMinutes = 25;

function updateTimerDisplay() {
    const minutes = Math.floor(timerSeconds / 60);
    const seconds = timerSeconds % 60;

    getElement("timer-display").textContent =
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0");
}

function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
}

function startTimer() {
    if (timerInterval) return;

    if (timerSeconds <= 0) {
        timerSeconds = selectedMinutes * 60;
    }

    timerInterval = setInterval(() => {
        timerSeconds--;

        updateTimerDisplay();

        if (timerSeconds <= 0) {
            stopTimer();

            showToast("Time is up! Great work! 🎉");

            if ("Notification" in window &&
                Notification.permission === "granted") {
                new Notification("TaskBloom", {
                    body: "Your timer is complete!"
                });
            }
        }
    }, 1000);
}

getElement("start-timer")?.addEventListener("click", startTimer);

getElement("pause-timer")?.addEventListener("click", () => {
    stopTimer();
});

getElement("reset-timer")?.addEventListener("click", () => {
    stopTimer();
    timerSeconds = selectedMinutes * 60;
    updateTimerDisplay();
});

document.querySelectorAll(".mode-btn").forEach(button => {
    button.addEventListener("click", () => {
        stopTimer();

        selectedMinutes = Number(button.dataset.minutes);
        timerSeconds = selectedMinutes * 60;

        document.querySelectorAll(".mode-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        const labels = {
            25: "Focus Time",
            5: "Short Break",
            15: "Long Break"
        };

        getElement("timer-mode-label").textContent =
            labels[selectedMinutes] || "Focus Time";

        updateTimerDisplay();
    });
});


// ==========================================
// 12. DAILY MOTIVATION
// ==========================================

const quotes = [
    "Small steps every day lead to big achievements.",
    "Believe in yourself and everything is possible.",
    "Your only limit is your mind.",
    "Don't stop until you are proud.",
    "Dream big. Start small. Act now.",
    "Progress is better than perfection.",
    "Every day is a fresh start.",
    "You are stronger than your excuses.",
    "Focus on your goals, not your distractions.",
    "Make yourself proud today!"
];

function newQuote() {
    const randomIndex = Math.floor(
        Math.random() * quotes.length
    );

    getElement("quote-text").textContent =
        "“" + quotes[randomIndex] + "”";
}

getElement("new-quote-btn")?.addEventListener("click", newQuote);


// ==========================================
// 13. PROFILE MANAGEMENT
// ==========================================

const profileForm = getElement("profile-form");
const photoInput = getElement("profile-photo");

function renderProfile() {
    const profile = appData.profile;

    getElement("profile-name").value = profile.name || "";
    getElement("profile-email").value = profile.email || "";
    getElement("profile-bio").value = profile.bio || "";

    const preview = getElement("profile-preview");
    const placeholder = getElement("profile-placeholder");

    if (profile.photo) {
        preview.src = profile.photo;
        preview.style.display = "block";

        if (placeholder) {
            placeholder.style.display = "none";
        }
    } else {
        preview.style.display = "none";

        if (placeholder) {
            placeholder.style.display = "flex";
        }
    }

    getElement("welcome-heading").innerHTML =
        profile.name
            ? `Welcome back, <span>${escapeHTML(profile.name)}</span>! 🪷`
            : `Welcome to <span>TaskBloom!</span> 🪷`;
}

photoInput?.addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        showToast("Please select a valid image.");
        return;
    }

    if (file.size > 1024 * 1024) {
        showToast("Please select an image smaller than 1 MB.");
        photoInput.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = () => {
        appData.profile.photo = reader.result;

        if (saveData()) {
            renderProfile();
            showToast("Profile photo saved!");
        }
    };

    reader.onerror = () => {
        showToast("Unable to read this image.");
    };

    reader.readAsDataURL(file);
});

profileForm?.addEventListener("submit", event => {
    event.preventDefault();

    appData.profile.name =
        getElement("profile-name").value.trim();

    appData.profile.email =
        getElement("profile-email").value.trim();

    appData.profile.bio =
        getElement("profile-bio").value.trim();

    if (saveData()) {
        renderProfile();
        showToast("Profile saved successfully! 💗");
    }
});


// ==========================================
// 14. DUE DATE REMINDERS
// ==========================================

function checkReminders() {
    const now = new Date();

    appData.tasks.forEach(task => {
        if (!task.reminder || task.completed || task.notified) {
            return;
        }

        const reminderTime = new Date(task.reminder);

        if (
            !Number.isNaN(reminderTime.getTime()) &&
            reminderTime <= now
        ) {
            showToast("Reminder: " + task.title);

            if (
                "Notification" in window &&
                Notification.permission === "granted"
            ) {
                new Notification("TaskBloom Reminder", {
                    body: task.title
                });
            }

            task.notified = true;
            saveData();
        }
    });
}

if ("Notification" in window &&
    Notification.permission === "default") {

    // Ask only when the user chooses to enable reminders.
    // Browser notifications may require HTTPS or localhost.
}

const reminderPermissionButton = document.createElement("button");
reminderPermissionButton.type = "button";
reminderPermissionButton.textContent = "Enable Notifications";
reminderPermissionButton.style.marginTop = "10px";

reminderPermissionButton.addEventListener("click", async () => {
    if (!("Notification" in window)) {
        showToast("Notifications are not supported in this browser.");
        return;
    }

    const permission = await Notification.requestPermission();

    showToast(
        permission === "granted"
            ? "Notifications enabled!"
            : "Notification permission not granted."
    );
});

getElement("tasks")?.appendChild(reminderPermissionButton);

setInterval(checkReminders, 15000);


// ==========================================
// 15. LOCAL BACKUP - DOWNLOAD
// ==========================================

getElement("export-backup")?.addEventListener("click", () => {
    const backup = {
        ...appData,
        backupDate: new Date().toISOString(),
        appName: "TaskBloom"
    };

    const blob = new Blob(
        [JSON.stringify(backup, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download =
        "TaskBloom-Backup-" +
        new Date().toISOString().slice(0, 10) +
        ".json";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    getElement("backup-status").textContent =
        "Backup downloaded successfully!";

    showToast("Your backup is ready! 💾");
});


// ==========================================
// 16. LOCAL BACKUP - RESTORE
// ==========================================

getElement("import-backup")?.addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
        try {
            const backup = JSON.parse(reader.result);

            if (
                !backup ||
                !Array.isArray(backup.tasks) ||
                typeof backup.profile !== "object"
            ) {
                throw new Error("Invalid backup format.");
            }

            const confirmed = confirm(
                "Restore this backup? Current TaskBloom data will be replaced."
            );

            if (!confirmed) {
                event.target.value = "";
                return;
            }

            appData = {
                tasks: backup.tasks,
                profile: {
                    name: backup.profile?.name || "",
                    email: backup.profile?.email || "",
                    bio: backup.profile?.bio || "",
                    photo: backup.profile?.photo || ""
                },
                theme: backup.theme === "light" ? "light" : "dark"
            };

            if (saveData()) {
                applyTheme();
                renderAll();

                getElement("backup-status").textContent =
                    "Backup restored successfully!";

                showToast("Your data has been restored! 🌷");
            }

        } catch (error) {
            showToast("Invalid backup file. Please select a valid JSON backup.");
        }

        event.target.value = "";
    };

    reader.readAsText(file);
});


// ==========================================
// 17. CLOUD BACKUP - PLACEHOLDER
// ==========================================

// These buttons do not perform cloud operations yet.
// Firebase Authentication and Firestore must be configured.

function cloudNotConfigured() {
    showToast(
        "Cloud backup is not configured yet. Connect Firebase first."
    );
}

[
    "cloud-signup",
    "cloud-login",
    "cloud-backup",
    "cloud-restore",
    "cloud-logout"
].forEach(id => {
    getElement(id)?.addEventListener("click", cloudNotConfigured);
});


// ==========================================
// 18. NAVIGATION SHORTCUTS
// ==========================================

document.querySelectorAll(".topbar nav a").forEach(link => {
    link.addEventListener("click", () => {
        document.querySelectorAll(".topbar nav a").forEach(item => {
            item.classList.remove("active");
        });

        link.classList.add("active");
    });
});


// ==========================================
// 19. RENDER ALL DATA
// ==========================================

function renderAll() {
    renderTasks();
    renderCalendar();
    renderProfile();
    updateTimerDisplay();
    applyTheme();
}


// ==========================================
// 20. INITIALIZE TASKBLOOM
// ==========================================

renderAll();

checkReminders();

console.log("TaskBloom successfully initialized! 🪷");
