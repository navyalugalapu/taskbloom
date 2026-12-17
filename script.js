
/* ==========================================
   TASKBLOOM - COMPLETE JAVASCRIPT
========================================== */

const STORAGE_KEY = "taskbloom_complete_v2";

const defaults = {
    tasks: [],
    habits: [],
    habitChecks: {},
    planner: [],
    notes: [],
    goals: [],
    moods: {},
    trash: [],
    xp: 0,
    earned: [],
    theme: "default",
    profile: {
        name: "",
        email: "",
        bio: ""
    }
};

function loadData() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return saved
            ? { ...structuredClone(defaults), ...saved }
            : structuredClone(defaults);
    } catch {
        return structuredClone(defaults);
    }
}

let data = loadData();
let calendarDate = new Date();
let audioContext = null;
let soundNode = null;
let soundGain = null;

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function createId() {
    return Date.now().toString(36) +
        Math.random().toString(36).slice(2, 7);
}

function today() {
    const date = new Date();
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000)
        .toISOString().slice(0, 10);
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

function toast(message) {
    const element = document.getElementById("toast");
    element.textContent = message;
    element.hidden = false;

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
        element.hidden = true;
    }, 2500);
}

function awardXP(amount) {
    data.xp += amount;
}

function completedTasks() {
    return data.tasks.filter(task => task.completed).length;
}

function level() {
    return Math.floor(data.xp / 100) + 1;
}

/* ==========================================
   1. TASK MANAGER
========================================== */

document.getElementById("task-form").addEventListener("submit", function(event) {
    event.preventDefault();

    const title = document.getElementById("task-title").value.trim();

    if (!title) return;

    const subtasks = document.getElementById("task-subtasks")
        .value.split("\n")
        .map(item => item.trim())
        .filter(Boolean)
        .map(item => ({
            id: createId(),
            title: item,
            completed: false
        }));

    const task = {
        id: createId(),
        title: title,
        priority: document.getElementById("task-priority").value,
        category: document.getElementById("task-category").value,
        dueDate: document.getElementById("task-date").value,
        subtasks: subtasks,
        completed: false,
        status: "todo",
        createdAt: today(),
        completedAt: null,
        xpAwarded: false
    };

    data.tasks.push(task);

    this.reset();

    saveData();
    render();

    toast("New task added successfully! 🌸");
});

function updateTaskCompletion(task) {
    if (task.subtasks.length > 0) {
        task.completed = task.subtasks.every(item => item.completed);
    }

    if (task.completed) {
        task.status = "done";
        task.completedAt = today();

        if (!task.xpAwarded) {
            awardXP(10);
            task.xpAwarded = true;
        }
    } else {
        task.status = "todo";
        task.completedAt = null;
        task.xpAwarded = false;
    }
}

function toggleMainTask(taskId, checked) {
    const task = data.tasks.find(item => item.id === taskId);

    if (!task) return;

    task.completed = checked;

    task.subtasks.forEach(subtask => {
        subtask.completed = checked;
    });

    if (checked) {
        task.status = "done";
        task.completedAt = today();

        if (!task.xpAwarded) {
            awardXP(10);
            task.xpAwarded = true;
        }
    } else {
        task.status = "todo";
        task.completedAt = null;
        task.xpAwarded = false;
    }

    saveData();
    render();
}

function toggleSubtask(taskId, subtaskId, checked) {
    const task = data.tasks.find(item => item.id === taskId);

    if (!task) return;

    const subtask = task.subtasks.find(item => item.id === subtaskId);

    if (!subtask) return;

    subtask.completed = checked;

    updateTaskCompletion(task);

    saveData();
    render();
}

function deleteTask(taskId) {
    const index = data.tasks.findIndex(item => item.id === taskId);

    if (index === -1) return;

    data.trash.push(data.tasks.splice(index, 1)[0]);

    saveData();
    render();

    toast("Task moved to Recycle Bin.");
}

function editTask(taskId) {
    const task = data.tasks.find(item => item.id === taskId);

    if (!task) return;

    const updatedTitle = prompt("Edit your task:", task.title);

    if (updatedTitle === null || !updatedTitle.trim()) return;

    task.title = updatedTitle.trim();

    saveData();
    render();
}

function taskCard(task) {
    const subtasksHTML = task.subtasks.map(subtask => `
        <label class="subtask-row">
            <input
                type="checkbox"
                ${subtask.completed ? "checked" : ""}
                onchange="toggleSubtask('${task.id}','${subtask.id}',this.checked)"
            >
            <span>${escapeHTML(subtask.title)}</span>
        </label>
    `).join("");

    return `
        <article class="task-item">

            <label class="task-main">
                <input
                    type="checkbox"
                    ${task.completed ? "checked" : ""}
                    onchange="toggleMainTask('${task.id}',this.checked)"
                >
                <strong>${escapeHTML(task.title)}</strong>
            </label>

            <div class="task-meta">
                <span>${escapeHTML(task.priority)}</span>
                <span>${escapeHTML(task.category)}</span>
                ${task.dueDate ? `<span>📅 ${escapeHTML(task.dueDate)}</span>` : ""}
            </div>

            ${subtasksHTML ? `
                <div class="subtasks">
                    ${subtasksHTML}
                </div>
            ` : ""}

            <div class="row task-actions">
                <button onclick="editTask('${task.id}')">Edit</button>
                <button onclick="deleteTask('${task.id}')">Delete</button>
            </div>

        </article>
    `;
}

function renderTasks() {
    const list = document.getElementById("task-list");
    const filter = document.getElementById("task-filter").value;

    const tasks = data.tasks.filter(task => {
        if (filter === "completed") return task.completed;
        if (filter === "pending") return !task.completed;
        return true;
    });

    list.innerHTML = tasks.length
        ? tasks.map(taskCard).join("")
        : "<p>No tasks found. Add your first task! 🌷</p>";
}

document.getElementById("task-filter").addEventListener("change", renderTasks);

/* ==========================================
   2. KANBAN BOARD
========================================== */

function renderBoard() {
    const todo = document.getElementById("todo-list");
    const doing = document.getElementById("doing-list");
    const done = document.getElementById("done-list");

    todo.innerHTML = "";
    doing.innerHTML = "";
    done.innerHTML = "";

    data.tasks.forEach(task => {
        const card = document.createElement("div");
        card.className = "kanban-task";

        const title = document.createElement("strong");
        title.textContent = task.title;

        const select = document.createElement("select");

        select.innerHTML = `
            <option value="todo">To Do</option>
            <option value="doing">In Progress</option>
            <option value="done">Completed</option>
        `;

        select.value = task.status;

        select.addEventListener("change", function() {
            if (this.value === "done") {
                toggleMainTask(task.id, true);
                return;
            }

            task.status = this.value;
            task.completed = false;
            task.completedAt = null;
            task.xpAwarded = false;

            task.subtasks.forEach(item => {
                item.completed = false;
            });

            saveData();
            render();
        });

        card.append(title, select);

        if (task.status === "todo") todo.appendChild(card);
        if (task.status === "doing") doing.appendChild(card);
        if (task.status === "done") done.appendChild(card);
    });

    if (!todo.children.length) todo.innerHTML = "<p>No tasks</p>";
    if (!doing.children.length) doing.innerHTML = "<p>No tasks</p>";
    if (!done.children.length) done.innerHTML = "<p>No tasks</p>";
}

/* ==========================================
   3. CALENDAR
========================================== */

document.getElementById("prev-month").addEventListener("click", function() {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
});

document.getElementById("next-month").addEventListener("click", function() {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
});

function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    document.getElementById("month-label").textContent =
        calendarDate.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        });

    const grid = document.getElementById("calendar-grid");

    grid.innerHTML = "";

    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(day => {
        const heading = document.createElement("div");
        heading.className = "calendar-day";
        heading.textContent = day;
        grid.appendChild(heading);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < firstDay; i++) {
        grid.appendChild(document.createElement("div"));
    }

    for (let day = 1; day <= totalDays; day++) {
        const date = [
            year,
            String(month + 1).padStart(2, "0"),
            String(day).padStart(2, "0")
        ].join("-");

        const tasks = data.tasks.filter(task => task.dueDate === date);
        const completed = tasks.filter(task => task.completed).length;

        const cell = document.createElement("div");
        cell.className = "day";
        cell.textContent = day;

        if (date === today()) cell.classList.add("today");
        if (completed > 0) cell.classList.add("progress");

        if (tasks.length > 0 && completed === tasks.length) {
            cell.classList.add("all-done");
        }

        cell.title = tasks.length
            ? `${completed}/${tasks.length} tasks completed`
            : date;

        grid.appendChild(cell);
    }
}

/* ==========================================
   4. HABIT TRACKER
========================================== */

document.getElementById("habit-form").addEventListener("submit", function(event) {
    event.preventDefault();

    const name = document.getElementById("habit-name").value.trim();

    if (!name) return;

    data.habits.push({
        id: createId(),
        name: name
    });

    this.reset();

    saveData();
    renderHabits();
});

function renderHabits() {
    const list = document.getElementById("habit-list");
    const checks = data.habitChecks[today()] || {};

    list.innerHTML = data.habits.map(habit => `
        <div class="habit-item">

            <label>
                <input
                    type="checkbox"
                    ${checks[habit.id] ? "checked" : ""}
                    onchange="toggleHabit('${habit.id}',this.checked)"
                >
                ${escapeHTML(habit.name)}
            </label>

            <button onclick="deleteHabit('${habit.id}')">Delete</button>

        </div>
    `).join("") || "<p>Add your first habit 🌱</p>";
}

function toggleHabit(habitId, checked) {
    if (!data.habitChecks[today()]) {
        data.habitChecks[today()] = {};
    }

    const wasChecked = !!data.habitChecks[today()][habitId];

    data.habitChecks[today()][habitId] = checked;

    if (checked && !wasChecked) {
        awardXP(5);
    }

    saveData();
    renderStats();
    renderRewards();
}

function deleteHabit(habitId) {
    data.habits = data.habits.filter(item => item.id !== habitId);

    saveData();
    renderHabits();
}

/* ==========================================
   5. DAILY PLANNER
========================================== */

document.getElementById("planner-form").addEventListener("submit", function(event) {
    event.preventDefault();

    data.planner.push({
        id: createId(),
        time: document.getElementById("planner-time").value,
        task: document.getElementById("planner-task").value.trim()
    });

    this.reset();

    saveData();
    renderPlanner();
});

function renderPlanner() {
    const list = document.getElementById("planner-list");

    data.planner.sort((a, b) => a.time.localeCompare(b.time));

    list.innerHTML = data.planner.map(item => `
        <div class="planner-item">
            <strong>${escapeHTML(item.time)}</strong>
            <span>${escapeHTML(item.task)}</span>
            <button onclick="deletePlanner('${item.id}')">Delete</button>
        </div>
    `).join("") || "<p>No activities planned yet.</p>";
}

function deletePlanner(itemId) {
    data.planner = data.planner.filter(item => item.id !== itemId);

    saveData();
    renderPlanner();
}

/* ==========================================
   6. QUICK NOTES
========================================== */

document.getElementById("note-form").addEventListener("submit", function(event) {
    event.preventDefault();

    data.notes.push({
        id: createId(),
        title: document.getElementById("note-title").value.trim(),
        content: document.getElementById("note-content").value.trim()
    });

    this.reset();

    saveData();
    renderNotes();
});

function renderNotes() {
    const list = document.getElementById("notes-list");

    list.innerHTML = data.notes.map(note => `
        <div class="note-item">
            <h3>${escapeHTML(note.title)}</h3>
            <p>${escapeHTML(note.content)}</p>
            <button onclick="deleteNote('${note.id}')">Delete</button>
        </div>
    `).join("") || "<p>No notes saved yet.</p>";
}

function deleteNote(noteId) {
    data.notes = data.notes.filter(note => note.id !== noteId);

    saveData();
    renderNotes();
}

/* ==========================================
   7. GOAL TRACKER
========================================== */

document.getElementById("goal-form").addEventListener("submit", function(event) {
    event.preventDefault();

    data.goals.push({
        id: createId(),
        name: document.getElementById("goal-name").value.trim(),
        completed: false
    });

    this.reset();

    saveData();
    renderGoals();
});

function renderGoals() {
    const list = document.getElementById("goals-list");

    list.innerHTML = data.goals.map(goal => `
        <div class="goal-item">
            <label>
                <input
                    type="checkbox"
                    ${goal.completed ? "checked" : ""}
                    onchange="toggleGoal('${goal.id}',this.checked)"
                >
                ${escapeHTML(goal.name)}
            </label>

            <button onclick="deleteGoal('${goal.id}')">Delete</button>
        </div>
    `).join("") || "<p>Add your goals here 🎯</p>";
}

function toggleGoal(goalId, checked) {
    const goal = data.goals.find(item => item.id === goalId);

    if (!goal) return;

    if (checked && !goal.completed) awardXP(15);

    goal.completed = checked;

    saveData();
    renderStats();
    renderRewards();
}

function deleteGoal(goalId) {
    data.goals = data.goals.filter(item => item.id !== goalId);

    saveData();
    renderGoals();
}

/* ==========================================
   8. MOOD TRACKER
========================================== */

document.querySelectorAll("[data-mood]").forEach(button => {
    button.addEventListener("click", function() {
        const mood = this.dataset.mood;

        data.moods[today()] = mood;

        document.getElementById("mood-message").textContent =
            `Your mood today: ${mood} 💗`;

        saveData();
    });
});

function renderMood() {
    const mood = data.moods[today()];

    document.getElementById("mood-message").textContent =
        mood ? `Your mood today: ${mood} 💗` : "Choose your mood for today.";
}

/* ==========================================
   9. FOCUS MUSIC
========================================== */

function stopSound() {
    if (soundNode) {
        try {
            soundNode.stop();
        } catch (error) {
            // Sound was already stopped.
        }

        soundNode = null;
    }

    if (soundGain) {
        soundGain.disconnect();
        soundGain = null;
    }

    document.getElementById("sound-status").textContent = "Sound is off.";
}

function startTone(frequency) {
    stopSound();

    const AudioClass = window.AudioContext || window.webkitAudioContext;

    if (!AudioClass) {
        toast("Audio is not supported by this browser.");
        return;
    }

    audioContext = audioContext || new AudioClass();

    audioContext.resume();

    soundNode = audioContext.createOscillator();
    soundGain = audioContext.createGain();

    soundNode.type = "sine";
    soundNode.frequency.value = frequency;

    soundGain.gain.value = 0.025;

    soundNode.connect(soundGain);
    soundGain.connect(audioContext.destination);

    soundNode.start();

    document.getElementById("sound-status").textContent =
        "Focus sound is playing 🎵";
}

document.getElementById("rain-sound").addEventListener("click", function() {
    startTone(110);
});

document.getElementById("focus-sound").addEventListener("click", function() {
    startTone(220);
});

document.getElementById("stop-sound").addEventListener("click", stopSound);

/* ==========================================
   10. WEEKLY REPORTS
========================================== */

function renderReport() {
    const startDate = new Date();

    startDate.setDate(startDate.getDate() - 6);
    startDate.setHours(0, 0, 0, 0);

    const recent = data.tasks.filter(task => {
        const date = task.completedAt || task.createdAt;

        return date &&
            new Date(date + "T00:00:00") >= startDate;
    });

    const completed = recent.filter(task => task.completed).length;

    const percentage = recent.length
        ? Math.round(completed / recent.length * 100)
        : 0;

    document.getElementById("weekly-report").innerHTML = `
        <div class="report-item">
            <h3>${recent.length}</h3>
            <p>Tasks worked on</p>
        </div>

        <div class="report-item">
            <h3>${completed}</h3>
            <p>Tasks completed</p>
        </div>

        <div class="report-item">
            <h3>${percentage}%</h3>
            <p>Completion rate</p>
        </div>
    `;
}

/* ==========================================
   11. DAILY STREAK
========================================== */

function streakCount() {
    const activeDays = new Set(
        data.tasks
            .filter(task => task.completedAt)
            .map(task => task.completedAt)
    );

    let count = 0;
    const date = new Date();

    if (!activeDays.has(today())) {
        date.setDate(date.getDate() - 1);
    }

    while (activeDays.has(date.toLocaleDateString("en-CA"))) {
        count++;
        date.setDate(date.getDate() - 1);
    }

    return count;
}

/* ==========================================
   12. XP AND ACHIEVEMENTS
========================================== */

const achievements = [
    {
        id: "first",
        name: "First Bloom",
        icon: "🌸",
        check: () => completedTasks() >= 1
    },
    {
        id: "five",
        name: "Task Master",
        icon: "⭐",
        check: () => completedTasks() >= 5
    },
    {
        id: "ten",
        name: "Super Star",
        icon: "🌟",
        check: () => completedTasks() >= 10
    },
    {
        id: "habit",
        name: "Habit Builder",
        icon: "🌱",
        check: () => Object.values(data.habitChecks)
            .some(day => Object.values(day).some(Boolean))
    },
    {
        id: "goal",
        name: "Dream Chaser",
        icon: "🎯",
        check: () => data.goals.some(goal => goal.completed)
    },
    {
        id: "xp",
        name: "XP Collector",
        icon: "🏆",
        check: () => data.xp >= 100
    }
];

function renderRewards() {
    const currentLevel = level();
    const currentXP = data.xp % 100;

    document.getElementById("reward-level").textContent =
        `Level ${currentLevel}`;

    document.getElementById("reward-xp").textContent =
        `${data.xp} XP earned`;

    document.getElementById("xp-progress").style.width =
        `${currentXP}%`;

    achievements.forEach(item => {
        if (item.check() && !data.earned.includes(item.id)) {
            data.earned.push(item.id);
        }
    });

    document.getElementById("badges").innerHTML =
        achievements.map(item => {
            const unlocked = data.earned.includes(item.id);

            return `
                <div class="badge">
                    <span>${unlocked ? item.icon : "🔒"}</span>
                    <p>${escapeHTML(item.name)}</p>
                    <small>${unlocked ? "Unlocked" : "Locked"}</small>
                </div>
            `;
        }).join("");
}

/* ==========================================
   13. STUDY ASSISTANT
========================================== */

document.getElementById("study-suggestion").addEventListener("click", function() {
    const pending = data.tasks.filter(task => !task.completed);

    let suggestion;

    if (pending.length > 0) {
        suggestion =
            `Your next task is "${pending[0].title}". ` +
            "Try focusing on it for 25 minutes. You can do it! 🌷";
    } else {
        suggestion =
            "Amazing! You have completed all your tasks. " +
            "Take a small break or add a new learning goal. 💗";
    }

    document.getElementById("assistant-answer").textContent = suggestion;
});

/* ==========================================
   14. RECYCLE BIN
========================================== */

function renderTrash() {
    const list = document.getElementById("trash-list");

    list.innerHTML = data.trash.map(item => `
        <div class="note-item">
            <p>${escapeHTML(item.title)}</p>
            <button onclick="restoreTask('${item.id}')">Restore</button>
            <button onclick="permanentDelete('${item.id}')">Delete Forever</button>
        </div>
    `).join("") || "<p>Recycle Bin is empty.</p>";
}

function restoreTask(taskId) {
    const task = data.trash.find(item => item.id === taskId);

    if (!task) return;

    data.tasks.push(task);
    data.trash = data.trash.filter(item => item.id !== taskId);

    saveData();
    render();

    toast("Task restored! 🌸");
}

function permanentDelete(taskId) {
    data.trash = data.trash.filter(item => item.id !== taskId);

    saveData();
    renderTrash();
}

/* ==========================================
   15. CUSTOM THEMES
========================================== */

document.getElementById("theme-select").addEventListener("change", function() {
    data.theme = this.value;

    applyTheme();
    saveData();
});

function applyTheme() {
    document.body.classList.remove(
        "theme-light",
        "theme-lavender",
        "theme-peach"
    );

    if (data.theme !== "default") {
        document.body.classList.add(data.theme);
    }

    document.getElementById("theme-select").value = data.theme;
}

/* ==========================================
   16. PROFILE
========================================== */

document.getElementById("profile-form").addEventListener("submit", function(event) {
    event.preventDefault();

    data.profile = {
        name: document.getElementById("profile-name").value,
        email: document.getElementById("profile-email").value,
        bio: document.getElementById("profile-bio").value
    };

    saveData();

    toast("Profile saved successfully! 💗");
});

function renderProfile() {
    document.getElementById("profile-name").value =
        data.profile.name || "";

    document.getElementById("profile-email").value =
        data.profile.email || "";

    document.getElementById("profile-bio").value =
        data.profile.bio || "";
}

/* ==========================================
   17. SEARCH TASKS
========================================== */

document.getElementById("search-form").addEventListener("submit", function(event) {
    event.preventDefault();

    const query = document.getElementById("search-input")
        .value.trim().toLowerCase();

    const results = document.getElementById("search-results");

    results.hidden = false;

    if (!query) {
        results.innerHTML = "<p>Please enter a task name.</p>";
        return;
    }

    const found = data.tasks.filter(task =>
        task.title.toLowerCase().includes(query) ||
        task.subtasks.some(item =>
            item.title.toLowerCase().includes(query)
        )
    );

    results.innerHTML = found.length
        ? found.map(taskCard).join("")
        : "<p>No matching tasks found.</p>";
});

document.getElementById("clear-search").addEventListener("click", function() {
    document.getElementById("search-input").value = "";
    document.getElementById("search-results").hidden = true;
});

/* ==========================================
   18. BACKUP AND RESTORE
========================================== */

document.getElementById("export-backup").addEventListener("click", function() {
    const file = new Blob(
        [JSON.stringify(data, null, 2)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(file);

    const link = document.createElement("a");
    link.href = url;
    link.download = "taskbloom-backup.json";
    link.click();

    URL.revokeObjectURL(url);

    toast("Backup downloaded! 💾");
});

document.getElementById("import-backup").addEventListener("change", async function() {
    const file = this.files[0];

    if (!file) return;

    try {
        const imported = JSON.parse(await file.text());

        if (
            !imported ||
            !Array.isArray(imported.tasks) ||
            !Array.isArray(imported.habits) ||
            !Array.isArray(imported.notes)
        ) {
            throw new Error("Invalid backup");
        }

        data = {
            ...structuredClone(defaults),
            ...imported
        };

        saveData();
        render();

        toast("Backup restored successfully! 💗");

    } catch (error) {
        toast("Invalid backup file.");
    }

    this.value = "";
});

/* ==========================================
   19. DASHBOARD STATISTICS
========================================== */

function renderStats() {
    const total = data.tasks.length;
    const completed = completedTasks();

    document.getElementById("total-count").textContent = total;
    document.getElementById("completed-count").textContent = completed;
    document.getElementById("pending-count").textContent = total - completed;
    document.getElementById("streak-count").textContent = streakCount() + " 🔥";
    document.getElementById("xp-count").textContent = data.xp;
    document.getElementById("level-count").textContent = level();
}

/* ==========================================
   20. MAIN RENDER FUNCTION
========================================== */

function render() {
    renderTasks();
    renderBoard();
    renderCalendar();
    renderHabits();
    renderPlanner();
    renderNotes();
    renderGoals();
    renderMood();
    renderReport();
    renderRewards();
    renderTrash();
    renderProfile();
    renderStats();
    applyTheme();

    saveData();
}

/* ==========================================
   START TASKBLOOM
========================================== */

render();

console.log("TaskBloom loaded successfully! 🪷");
