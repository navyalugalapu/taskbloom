(() => {
"use strict";

const $ = id => document.getElementById(id);
const KEY = "taskbloom_complete_v5";
const today = () => new Date().toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[c]));

const base = {
  tasks: [], habits: [], checks: {}, plans: [], notes: [],
  goals: [], moods: {}, trash: [], diary: [], xp: 0, activity: {},
  theme: "default",
  profile: {name:"", email:"", bio:"", photo:""},
  notified: []
};

let d;
try {
  d = {...base, ...JSON.parse(localStorage.getItem(KEY) || "{}")};
  d.profile = {...base.profile, ...(d.profile || {})};
  if (!Array.isArray(d.diary)) d.diary = [];
} catch {
  d = {...base};
}

let cal = new Date();
let minutes = 25;
let seconds = 1500;
let tick = null;
let audio = null;
let osc = null;
let editingEntry = null;

const save = () => localStorage.setItem(KEY, JSON.stringify(d));

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("toast").classList.remove("show"), 2200);
}

/* Two-click confirmation (works everywhere, no popups) */
function confirmClick(btn, label, action) {
  if (btn.dataset.sure) {
    action();
    return;
  }
  const original = btn.textContent;
  btn.dataset.sure = "1";
  btn.textContent = "Sure? Click again";
  btn.classList.add("sure");
  setTimeout(() => {
    if (!btn.isConnected) return;
    delete btn.dataset.sure;
    btn.textContent = original;
    btn.classList.remove("sure");
  }, 3000);
}

function activity() {
  d.activity[today()] = true;
}

function streak() {
  let count = 0;
  let date = new Date();

  if (!d.activity[today()]) date.setDate(date.getDate() - 1);

  while (d.activity[date.toISOString().slice(0, 10)]) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

function stats() {
  const done = d.tasks.filter(t => t.done).length;

  $("total").textContent = d.tasks.length;
  $("completed").textContent = done;
  $("streak").textContent = streak() + " days";
  $("xp").textContent = d.xp + " XP";

  const level = Math.floor(d.xp / 100) + 1;
  $("level").textContent = "Level " + level;
  $("xpText").textContent = d.xp + " XP";
  $("xpBar").style.width = (d.xp % 100) + "%";

  const badges = [
    ["🌱 First task", d.tasks.length > 0],
    ["🌸 First bloom", done > 0],
    ["🔥 3-day streak", streak() >= 3],
    ["⭐ 100 XP", d.xp >= 100],
    ["🏆 10 completed", done >= 10],
    ["🌿 Habit hero", Object.values(d.checks).some(a => a.length >= 5)],
    ["📔 Diary keeper", d.diary.length >= 3]
  ];

  $("badges").innerHTML = badges.map(([name, earned]) =>
    `<span class="badge ${earned ? "earned" : ""}">${name}${earned ? " ✓" : " 🔒"}</span>`
  ).join("");
}

function renderTasks() {
  const query = $("search").value.toLowerCase();
  const filter = $("filter").value;

  const tasks = d.tasks.filter(t => {
    const text = (t.title + " " + t.subs.map(s => s.title).join(" ")).toLowerCase();
    const matchesSearch = text.includes(query);
    const matchesFilter =
      filter === "all" ||
      (filter === "done" && t.done) ||
      (filter === "pending" && !t.done);

    return matchesSearch && matchesFilter;
  });

  $("taskList").innerHTML = tasks.map(t => `
    <article class="task">
      <div class="taskhead">
        <input type="checkbox" ${t.done ? "checked" : ""}
          onchange="TB.toggle('${t.id}', this.checked)">

        <div class="taskname ${t.done ? "done" : ""}">
          ${esc(t.title)}

          <div class="meta">
            <span class="tag">${esc(t.cat)}</span>
            <span class="tag ${esc(t.priority)}">${esc(t.priority)}</span>
            ${t.due ? `<span class="tag">Due ${esc(t.due)}</span>` : ""}
            ${t.subs.length ? `<span class="tag">${t.subs.filter(s => s.done).length}/${t.subs.length} steps</span>` : ""}
          </div>
        </div>
      </div>

      ${t.subs.length ? `
        <div class="subtasks">
          ${t.subs.map(s => `
            <label>
              <input type="checkbox" ${s.done ? "checked" : ""}
                onchange="TB.sub('${t.id}', '${s.id}', this.checked)">
              ${esc(s.title)}
            </label>
          `).join("")}
        </div>
      ` : ""}

      <div class="actions">
        <button class="mini" onclick="TB.edit('${t.id}')">Edit</button>
        <button class="mini" onclick="TB.move('${t.id}')">Move stage</button>
        <button class="mini" onclick="TB.del('${t.id}')">Recycle</button>
        <button class="mini danger" onclick="TB.purge('${t.id}', this)">🗑 Delete</button>
      </div>
    </article>
  `).join("");

  $("empty").style.display = tasks.length ? "none" : "block";

  renderBoard();
  renderCalendar();
  stats();
}

function complete(task, checked) {
  task.done = checked;
  task.status = checked ? "done" : (task.status === "done" ? "todo" : task.status);

  if (checked) {
    task.subs.forEach(s => s.done = true);

    if (!task.completedAt) {
      task.completedAt = today();
      activity();
      d.xp += 10;
    }
  } else {
    task.completedAt = null;
    task.subs.forEach(s => s.done = false);
  }
}

function addTask(event) {
  event.preventDefault();

  const title = $("taskName").value.trim();
  if (!title) return;

  const subtasks = $("subtasks").value
    .split("\n")
    .map(x => x.trim())
    .filter(Boolean)
    .map(title => ({id: uid(), title, done: false}));

  d.tasks.unshift({
    id: uid(),
    title,
    cat: $("category").value,
    priority: $("priority").value,
    due: $("due").value,
    reminder: $("reminder").value,
    subs: subtasks,
    done: false,
    status: "todo",
    createdAt: today(),
    completedAt: null
  });

  save();
  $("taskForm").reset();
  renderTasks();
  toast("Task planted 🌱");
}

function toggle(id, checked) {
  const task = d.tasks.find(t => t.id === id);
  if (!task) return;

  complete(task, checked);
  save();
  renderTasks();
}

function sub(id, subId, checked) {
  const task = d.tasks.find(t => t.id === id);
  const item = task?.subs.find(s => s.id === subId);

  if (!item) return;

  item.done = checked;

  if (task.subs.length && task.subs.every(s => s.done) && !task.done) {
    task.done = true;
    task.status = "done";
    task.completedAt = today();
    activity();
    d.xp += 10;
  } else if (!task.subs.every(s => s.done) && task.done) {
    task.done = false;
    task.completedAt = null;
    task.status = "doing";
  }

  save();
  renderTasks();
}

function edit(id) {
  const task = d.tasks.find(t => t.id === id);
  if (!task) return;
  const value = prompt("Edit task name:", task.title);

  if (value?.trim()) task.title = value.trim();

  save();
  renderTasks();
}

/* Move to recycle bin (can be restored) */
function del(id) {
  const index = d.tasks.findIndex(t => t.id === id);

  if (index >= 0) {
    d.trash.unshift({
      ...d.tasks.splice(index, 1)[0],
      deletedAt: Date.now()
    });
  }

  save();
  renderAll();
  toast("Moved to recycle bin");
}

/* Delete permanently (asks to click twice) */
function purge(id, btn) {
  confirmClick(btn, "Delete", () => {
    d.tasks = d.tasks.filter(t => t.id !== id);
    save();
    renderAll();
    toast("Task deleted 🗑");
  });
}

function clearCompleted(btn) {
  confirmClick(btn, "Delete completed", () => {
    const count = d.tasks.filter(t => t.done).length;
    d.tasks = d.tasks.filter(t => !t.done);
    save();
    renderAll();
    toast(count + " completed task(s) deleted");
  });
}

function move(id) {
  const task = d.tasks.find(t => t.id === id);
  if (!task) return;
  const next = {todo:"doing", doing:"done", done:"todo"}[task.status];

  task.status = next;

  if (next === "done") complete(task, true);
  else if (task.done) complete(task, false);

  save();
  renderTasks();
}

function status(id, value) {
  const task = d.tasks.find(t => t.id === id);
  if (!task) return;
  task.status = value;

  if (value === "done") complete(task, true);
  else if (task.done) complete(task, false);

  save();
  renderTasks();
}

function renderBoard() {
  ["todo", "doing", "done"].forEach(stage => {
    $(stage).innerHTML = d.tasks
      .filter(t => t.status === stage)
      .map(t => `
        <div class="item">
          ${esc(t.title)}
          <select onchange="TB.status('${t.id}', this.value)">
            <option value="todo" ${stage === "todo" ? "selected" : ""}>To do</option>
            <option value="doing" ${stage === "doing" ? "selected" : ""}>In progress</option>
            <option value="done" ${stage === "done" ? "selected" : ""}>Done</option>
          </select>
        </div>
      `).join("");
  });
}

function renderCalendar() {
  const year = cal.getFullYear();
  const month = cal.getMonth();
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());

  $("month").textContent = cal.toLocaleDateString(undefined, {
    month: "long", year: "numeric"
  });

  let output = "";

  for (let i = 0; i < 42; i++) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);

    const key = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;

    const active = !!d.activity[key] || d.tasks.some(t => t.due === key) || d.diary.some(e => e.date === key);

    output += `
      <div class="day
        ${date.getMonth() !== month ? "out" : ""}
        ${key === today() ? "today" : ""}
        ${active ? "active" : ""}">
        ${date.getDate()}
        ${active ? '<i class="dot"></i>' : ""}
      </div>
    `;
  }

  $("calendarGrid").innerHTML = output;
}

function renderHabits() {
  $("habitsList").innerHTML = d.habits.map(h => `
    <div class="item">
      <label>
        <input type="checkbox"
          ${(d.checks[today()] || []).includes(h.id) ? "checked" : ""}
          onchange="TB.check('${h.id}', this.checked)">
        ${esc(h.name)}
      </label>
      <button class="mini" onclick="TB.rmHabit('${h.id}')">Remove</button>
    </div>
  `).join("") || '<p class="hint">Add a tiny habit to begin.</p>';
}

function checkHabit(id, checked) {
  const list = d.checks[today()] || [];
  const exists = list.includes(id);

  if (checked && !exists) {
    list.push(id);
    d.xp += 5;
    activity();
  }

  if (!checked && exists) {
    list.splice(list.indexOf(id), 1);
  }

  d.checks[today()] = list;
  save();
  renderHabits();
  stats();
  reports();
}

function renderPlans() {
  $("plans").innerHTML = d.plans
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time))
    .map(p => `
      <div class="item">
        <span><b>${esc(p.time)}</b> · ${esc(p.text)}</span>
        <button class="mini" onclick="TB.rmPlan('${p.id}')">Remove</button>
      </div>
    `).join("");
}

function renderNotes() {
  $("notesList").innerHTML = d.notes.map(n => `
    <div class="item">
      <span><b>${esc(n.title)}</b><br>${esc(n.text)}</span>
      <button class="mini danger" onclick="TB.rmNote('${n.id}')">Delete</button>
    </div>
  `).join("");
}

/* ---------- DIARY ---------- */
function resetDiaryForm() {
  editingEntry = null;
  $("diaryForm").reset();
  $("diaryDate").value = today();
  $("diarySave").textContent = "Save entry";
  $("diaryCancel").hidden = true;
}

function renderDiary() {
  const query = $("diarySearch").value.toLowerCase();

  const entries = d.diary
    .filter(e => (e.title + " " + e.text).toLowerCase().includes(query))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  $("diaryList").innerHTML = entries.map(e => `
    <article class="entry">
      <div class="entry-head">
        <b>${esc(e.mood)} ${esc(e.title)}</b>
        <span class="entry-date">${esc(e.date)}</span>
      </div>
      <p>${esc(e.text)}</p>
      <div class="actions">
        <button class="mini" onclick="TB.editDiary('${e.id}')">Edit</button>
        <button class="mini danger" onclick="TB.rmDiary('${e.id}', this)">🗑 Delete</button>
      </div>
    </article>
  `).join("") || '<p class="hint">Your diary is waiting for its first page. 📔</p>';
}

function saveDiary(event) {
  event.preventDefault();

  const entry = {
    date: $("diaryDate").value || today(),
    mood: $("diaryMood").value,
    title: $("diaryTitle").value.trim(),
    text: $("diaryText").value.trim()
  };

  if (!entry.title || !entry.text) return;

  if (editingEntry) {
    const existing = d.diary.find(e => e.id === editingEntry);
    if (existing) Object.assign(existing, entry);
    toast("Diary entry updated");
  } else {
    d.diary.unshift({id: uid(), createdAt: Date.now(), ...entry});
    d.xp += 5;
    activity();
    toast("Diary entry saved 📔");
  }

  save();
  resetDiaryForm();
  renderDiary();
  renderCalendar();
  stats();
}

function editDiary(id) {
  const entry = d.diary.find(e => e.id === id);
  if (!entry) return;

  editingEntry = id;
  $("diaryDate").value = entry.date;
  $("diaryMood").value = entry.mood;
  $("diaryTitle").value = entry.title;
  $("diaryText").value = entry.text;
  $("diarySave").textContent = "Update entry";
  $("diaryCancel").hidden = false;
  $("diaryForm").scrollIntoView({behavior: "smooth", block: "center"});
}

function rmDiary(id, btn) {
  confirmClick(btn, "Delete", () => {
    d.diary = d.diary.filter(e => e.id !== id);
    if (editingEntry === id) resetDiaryForm();
    save();
    renderDiary();
    renderCalendar();
    stats();
    toast("Diary entry deleted");
  });
}

function renderGoals() {
  $("goalsList").innerHTML = d.goals.map(g => `
    <div class="item">
      <label>
        <input type="checkbox" ${g.done ? "checked" : ""}
          onchange="TB.goal('${g.id}', this.checked)">
        ${esc(g.text)}
      </label>
      <button class="mini" onclick="TB.rmGoal('${g.id}')">Remove</button>
    </div>
  `).join("");
}

function renderMood() {
  const mood = d.moods[today()] || "";

  document.querySelectorAll("[data-mood]").forEach(button => {
    button.classList.toggle("selected", button.dataset.mood === mood);
  });

  $("moodText").textContent = mood
    ? `Today you feel ${mood.toLowerCase()}. Be kind to yourself. 💗`
    : "Your feelings matter. Be kind to yourself. 💗";
}

function reports() {
  const since = new Date();
  since.setDate(since.getDate() - 6);

  const key = since.toISOString().slice(0, 10);
  const recent = d.tasks.filter(t => t.createdAt >= key);
  const completed = recent.filter(t => t.completedAt && t.completedAt >= key).length;

  $("weekDone").textContent = completed;
  $("weekRate").textContent =
    (recent.length ? Math.round(completed / recent.length * 100) : 0) + "%";

  $("weekHabits").textContent = (d.checks[today()] || []).length;
}

function profile() {
  const p = d.profile;

  $("profileName").value = p.name;
  $("profileEmail").value = p.email;
  $("bio").value = p.bio;

  $("profileDisplay").textContent = p.name || "Your name";
  $("bioDisplay").textContent = p.bio || "Add a little introduction.";
  $("welcome").textContent = p.name ? `Make today bloom, ${p.name}.` : "Make today bloom.";

  if (p.photo) $("avatar").src = p.photo;
}

function renderTrash() {
  $("trash").innerHTML = d.trash.map(t => `
    <div class="item">
      <span>${esc(t.title || "Deleted item")}</span>
      <span>
        <button class="mini" onclick="TB.restore('${t.id}')">Restore</button>
        <button class="mini danger" onclick="TB.forever('${t.id}')">Delete forever</button>
      </span>
    </div>
  `).join("") || '<p class="hint">Recycle bin is empty.</p>';
}

function renderAll() {
  renderTasks();
  renderHabits();
  renderPlans();
  renderNotes();
  renderDiary();
  renderGoals();
  renderMood();
  reports();
  renderTrash();
  profile();
  applyTheme(d.theme);
  stats();
}

function applyTheme(value) {
  d.theme = value;

  document.body.classList.remove(
    "theme-lavender", "theme-peach", "theme-light", "theme-mint"
  );

  if (value !== "default") {
    document.body.classList.add("theme-" + value);
  }

  $("theme").value = value;
  save();
}

const quotes = [
  "Small steps still move you forward. 🌱",
  "Progress, not perfection. 💗",
  "Your future self is cheering for you. ✨",
  "Take a breath. You are doing better than you think. 🪷",
  "A little effort every day creates lovely things. 🌼"
];

function updateClock() {
  $("clock").textContent =
    String(Math.floor(seconds / 60)).padStart(2, "0") + ":" +
    String(seconds % 60).padStart(2, "0");
}

function resetTimer() {
  clearInterval(tick);
  tick = null;
  seconds = minutes * 60;
  $("start").textContent = "Start";
  updateClock();
}

function startTimer() {
  if (tick) {
    clearInterval(tick);
    tick = null;
    $("start").textContent = "Resume";
    return;
  }

  $("start").textContent = "Pause";

  tick = setInterval(() => {
    seconds--;
    updateClock();

    if (seconds <= 0) {
      clearInterval(tick);
      tick = null;
      d.xp += 10;
      save();
      stats();

      $("start").textContent = "Start";
      $("timerStatus").textContent = "Session complete! Take a little break 🌸";
      toast("+10 XP focus session");
    }
  }, 1000);
}

function sound() {
  try {
    if (osc) {
      osc.stop();
      osc = null;
      audio.close();
      audio = null;
      $("sound").textContent = "♫ Focus sound: Off";
      return;
    }

    audio = new (window.AudioContext || window.webkitAudioContext)();
    osc = audio.createOscillator();

    const gain = audio.createGain();
    osc.frequency.value = 110;
    gain.gain.value = 0.018;

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();

    $("sound").textContent = "♫ Focus sound: On";
  } catch {
    toast("Audio unavailable");
  }
}

function exportData() {
  const blob = new Blob([JSON.stringify(d, null, 2)], {
    type: "application/json"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "taskbloom-backup.json";
  link.click();

  URL.revokeObjectURL(url);
}

function importData(file) {
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.tasks)) throw new Error("Invalid backup");

      d = {
        ...base,
        ...data,
        diary: Array.isArray(data.diary) ? data.diary : [],
        profile: {...base.profile, ...(data.profile || {})}
      };

      save();
      renderAll();
      toast("Backup restored");
    } catch {
      toast("Invalid backup file");
    }
  };

  reader.readAsText(file);
}

function reminders() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  d.tasks.forEach(task => {
    if (
      task.reminder &&
      !task.done &&
      !d.notified.includes(task.id) &&
      new Date(task.reminder) <= new Date()
    ) {
      new Notification("TaskBloom reminder", {body: task.title});
      d.notified.push(task.id);
      save();
    }
  });
}

/* INITIAL DATE */
$("today").textContent = new Date().toLocaleDateString(undefined, {
  weekday: "long",
  year: "numeric",
  month: "long",
  day: "numeric"
});
$("diaryDate").value = today();

/* TASKS */
$("taskForm").onsubmit = addTask;
$("search").oninput = renderTasks;
$("filter").onchange = renderTasks;
$("clearDone").onclick = event => clearCompleted(event.currentTarget);

/* CALENDAR */
$("prev").onclick = () => {
  cal.setMonth(cal.getMonth() - 1);
  renderCalendar();
};

$("next").onclick = () => {
  cal.setMonth(cal.getMonth() + 1);
  renderCalendar();
};

/* HABITS */
$("habitForm").onsubmit = event => {
  event.preventDefault();

  d.habits.push({
    id: uid(),
    name: $("habitName").value.trim()
  });

  event.target.reset();
  save();
  renderHabits();
};

/* PLANNER */
$("planForm").onsubmit = event => {
  event.preventDefault();

  d.plans.push({
    id: uid(),
    time: $("planTime").value,
    text: $("planText").value.trim()
  });

  event.target.reset();
  save();
  renderPlans();
};

/* NOTES */
$("noteForm").onsubmit = event => {
  event.preventDefault();

  d.notes.unshift({
    id: uid(),
    title: $("noteTitle").value,
    text: $("noteText").value
  });

  event.target.reset();
  save();
  renderNotes();
};

/* DIARY */
$("diaryForm").onsubmit = saveDiary;
$("diaryCancel").onclick = resetDiaryForm;
$("diarySearch").oninput = renderDiary;

/* GOALS */
$("goalForm").onsubmit = event => {
  event.preventDefault();

  d.goals.push({
    id: uid(),
    text: $("goalText").value,
    done: false
  });

  event.target.reset();
  save();
  renderGoals();
};

/* THEME SWITCHER */
$("theme").onchange = event => applyTheme(event.target.value);

/* MOTIVATION */
$("newQuote").onclick = () => {
  $("quote").textContent = quotes[Math.floor(Math.random() * quotes.length)];
};

/* POMODORO MODES */
document.querySelectorAll("[data-min]").forEach(button => {
  button.onclick = () => {
    document.querySelectorAll("[data-min]").forEach(b => b.classList.remove("active"));
    button.classList.add("active");

    clearInterval(tick);
    tick = null;

    minutes = Number(button.dataset.min);
    seconds = minutes * 60;
    $("start").textContent = "Start";
    updateClock();
  };
});

$("start").onclick = startTimer;
$("reset").onclick = resetTimer;
$("sound").onclick = sound;

/* MOOD */
$("moods").onclick = event => {
  const button = event.target.closest("[data-mood]");
  if (!button) return;

  d.moods[today()] = button.dataset.mood;
  activity();
  save();
  renderMood();
};

/* STUDY ASSISTANT */
$("suggest").onclick = () => {
  const task = d.tasks.find(t => !t.done);

  $("suggestion").textContent = task
    ? `Try this next: ${task.title}. Focus for 25 minutes, then take a short break. 🌱`
    : "Your task list is clear! Add a learning goal to get started. ✨";
};

/* PROFILE */
$("profileForm").onsubmit = event => {
  event.preventDefault();

  d.profile.name = $("profileName").value;
  d.profile.email = $("profileEmail").value;
  d.profile.bio = $("bio").value;

  save();
  profile();
  toast("Profile saved");
};

$("photo").onchange = event => {
  const file = event.target.files[0];
  if (!file) return;

  if (file.size > 1500000) {
    toast("Choose a photo under 1.5 MB");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    d.profile.photo = reader.result;
    save();
    profile();
  };

  reader.readAsDataURL(file);
};

/* BACKUP */
$("export").onclick = exportData;
$("import").onchange = event => importData(event.target.files[0]);

/* GLOBAL BUTTON ACTIONS */
window.TB = {
  toggle,
  sub,
  edit,
  del,
  purge,
  move,
  status,
  editDiary,
  rmDiary,

  check: checkHabit,

  rmHabit: id => {
    d.habits = d.habits.filter(x => x.id !== id);
    save();
    renderHabits();
  },

  rmPlan: id => {
    d.plans = d.plans.filter(x => x.id !== id);
    save();
    renderPlans();
  },

  rmNote: id => {
    d.notes = d.notes.filter(x => x.id !== id);
    save();
    renderNotes();
  },

  goal: (id, checked) => {
    const goal = d.goals.find(x => x.id === id);
    if (!goal) return;

    if (checked && !goal.done) {
      d.xp += 15;
      activity();
    }

    goal.done = checked;
    save();
    renderGoals();
    stats();
  },

  rmGoal: id => {
    d.goals = d.goals.filter(x => x.id !== id);
    save();
    renderGoals();
  },

  restore: id => {
    const index = d.trash.findIndex(x => x.id === id);

    if (index >= 0) {
      const task = d.trash.splice(index, 1)[0];
      delete task.deletedAt;
      d.tasks.unshift(task);

      save();
      renderAll();
    }
  },

  forever: id => {
    d.trash = d.trash.filter(x => x.id !== id);
    save();
    renderTrash();
  }
};

/* START APP */
renderAll();

if ("Notification" in window && Notification.permission === "default") {
  Notification.requestPermission();
}

setInterval(reminders, 30000);

})();
