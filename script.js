(() => {
"use strict";

const $ = id => document.getElementById(id);
const KEY = "taskbloom_complete_v5";
const fmt = dt => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const today = () => fmt(new Date()); // local date, not UTC
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[c]));

const base = {
  tasks: [], habits: [], checks: {}, plans: [], notes: [],
  goals: [], moods: {}, trash: [], diary: [], sessions: [], awarded: {}, pin: "",
  layout: {hidden: [], order: [], fav: []}, xp: 0, activity: {},
  theme: "default",
  profile: {name:"", email:"", bio:"", photo:""},
  notified: []
};

let d;
let firstVisit = false;
try {
  firstVisit = !localStorage.getItem(KEY);
  d = {...base, ...JSON.parse(localStorage.getItem(KEY) || "{}")};
  d.profile = {...base.profile, ...(d.profile || {})};
  if (!Array.isArray(d.diary)) d.diary = [];
} catch {
  d = {...base};
}

function normalize() {
  d.diary = Array.isArray(d.diary) ? d.diary : [];
  d.sessions = Array.isArray(d.sessions) ? d.sessions : [];
  d.awarded = d.awarded || {};
  d.pin = d.pin || "";
  d.water = d.water || {};
  d.layout = {hidden: [], order: [], fav: [], ...(d.layout || {})};
}
normalize();
if (firstVisit) d.onboarded = false;

/* XP can only be earned once per action, so toggling can't farm points */
function award(key, points) {
  if (d.awarded[key]) return false;
  d.awarded[key] = 1;
  d.xp += points;
  return true;
}

let cal = new Date();
let minutes = 25;
let seconds = 1500;
let tick = null;
let audio = null;
let osc = null;
let editingEntry = null;

const THEMES = [
  ["default", "Midnight Rose", "#ff8fc2", "#36233d"],
  ["lavender", "Lavender Dream", "#c5a8ff", "#302747"],
  ["peach", "Peach Cream", "#ffb69b", "#3b2a30"],
  ["light", "Cotton Candy", "#ee79b6", "#d9d2fa"],
  ["mint", "Mint Garden", "#9de2c2", "#293a36"],
  ["ocean", "Ocean Breeze", "#5cc8ff", "#173047"],
  ["sunset", "Sunset Glow", "#ff9a5c", "#3d2218"],
  ["forest", "Forest Calm", "#8fdc8a", "#1b3123"]
];

const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(d)); }
  catch { toast("Storage is full or blocked. Download a backup."); }
};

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

  while (d.activity[fmt(date)]) {
    count++;
    date.setDate(date.getDate() - 1);
  }
  return count;
}

function stats() {
  reports();
  renderDash();
  renderChallenges();
  renderAnalytics();
  const done = d.tasks.filter(t => t.done).length;

  $("total").textContent = d.tasks.length;
  $("completed").textContent = done;
  const sk = streak();
  $("streak").textContent = sk + (sk === 1 ? " day" : " days");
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
        <button class="mini" title="Move to the recycle bin (can be restored)" onclick="TB.del('${t.id}')">♻ Move to bin</button>
        <button class="mini danger" title="Delete permanently - cannot be undone" onclick="TB.purge('${t.id}', this)">🗑 Delete forever</button>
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
      award("t" + task.id, 10);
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
    award("t" + task.id, 10);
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
  const box = document.createElement("dialog");
  box.className = "editbox";
  box.innerHTML = `<form method="dialog"><label>Edit task name<input></label>
    <div class="actions"><button class="primary" value="ok">Save</button><button class="soft" value="no">Cancel</button></div></form>`;
  const input = box.querySelector("input");
  input.value = task.title;
  box.onclose = () => {
    if (box.returnValue === "ok" && input.value.trim()) {
      task.title = input.value.trim();
      save();
      renderTasks();
    }
    box.remove();
  };
  document.body.append(box);
  box.showModal();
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
    award("h" + id + today(), 5);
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
  renderDiaryCal();
  const query = $("diarySearch").value.toLowerCase();

  const entries = d.diary
    .filter(e => (e.title + " " + e.text).toLowerCase().includes(query) && (!diaryDay || e.date === diaryDay))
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
    award("d" + today(), 5);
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

  const key = fmt(since);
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
  renderGreeting();

  if (p.photo) { $("avatar").src = p.photo; $("topAvatar").src = p.photo; }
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
  renderSessions();
  renderWidgets();
  renderLock();
}

function applyTheme(value) {
  d.theme = value;

  document.body.classList.remove(...THEMES.map(t => "theme-" + t[0]));

  if (value !== "default") {
    document.body.classList.add("theme-" + value);
  }

  $("theme").value = value;
  $("themeToggle").classList.toggle("light", value === "light");
  renderThemes();
  save();
}

const quotes = [
  "Small consistent efforts create big results. 🌸",
  "Small steps still move you forward. 🌱",
  "Progress, not perfection. 💗",
  "Your future self is cheering for you. ✨",
  "Take a breath. You are doing better than you think. 🪷",
  "A little effort every day creates lovely things. 🌼"
];

function updateClock() {
  const text = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  $("clock").textContent = text;
  $("miniClock").textContent = text;
  $("miniStart").textContent = tick ? "⏸" : "▶";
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
      $("start").textContent = "Start";
      $("timerStatus").textContent = "Session complete! Take a little break 🌸";
      finishSession();
    }
  }, 1000);
}

let src = null;
let soundMode = 0;
const SOUNDS = ["Off", "Soft hum", "Rain"];

function stopSound() {
  try { if (osc) osc.stop(); if (src) src.stop(); if (audio) audio.close(); } catch {}
  osc = src = audio = null;
}

function sound() {
  try {
    stopSound();
    soundMode = (soundMode + 1) % SOUNDS.length;

    if (soundMode) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      const gain = audio.createGain();
      gain.connect(audio.destination);

      if (soundMode === 1) {
        osc = audio.createOscillator();
        osc.frequency.value = 110;
        gain.gain.value = 0.018;
        osc.connect(gain);
        osc.start();
      } else {
        const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        src = audio.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const filter = audio.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 1400;
        gain.gain.value = 0.05;
        src.connect(filter);
        filter.connect(gain);
        src.start();
      }
    }
    $("sound").textContent = "♫ Focus sound: " + SOUNDS[soundMode];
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

      normalize();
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
  d.tasks.forEach(task => {
    if (
      task.reminder &&
      !task.done &&
      !d.notified.includes(task.id) &&
      new Date(task.reminder) <= new Date()
    ) {
      toast("⏰ Reminder: " + task.title);
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("TaskBloom reminder", {body: task.title});
      }
      d.notified.push(task.id);
      save();
    }
  });
}

/* INITIAL DATE */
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

$("start").onclick = () => { startTimer(); updateClock(); };
$("miniStart").onclick = () => { startTimer(); updateClock(); };
$("miniReset").onclick = resetTimer;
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
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const s = Math.min(1, 256 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      d.profile.photo = c.toDataURL("image/jpeg", 0.8); // compressed
      save();
      profile();
      toast("Photo saved");
    };
    img.onerror = () => toast("Could not read that image");
    img.src = reader.result;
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
      award("g" + id, 15);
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

/* ===================== NEW FEATURES ===================== */

/* ---------- VIEWS (sidebar navigation) ---------- */
const VIEWS = [
  ["home", "🏠", "Dashboard"], ["tasks", "✅", "Tasks"], ["board", "🗂️", "Board"],
  ["calendar", "📅", "Calendar"], ["focus", "🍅", "Focus"], ["habits", "🌿", "Habits"],
  ["notes", "📝", "Notes"], ["diary", "📔", "Diary"], ["goals", "🎯", "Goals"],
  ["insights", "📊", "Insights"], ["profile", "🪞", "Profile"]
];

function showView() {
  let v = (location.hash || "").replace("#v-", "");
  if (!VIEWS.some(x => x[0] === v)) v = "home";

  document.querySelectorAll(".view").forEach(el => el.classList.toggle("active", el.id === "view-" + v));
  document.querySelectorAll(".side nav a").forEach(a => a.classList.toggle("active", a.dataset.view === v));
  $("gresults").hidden = true;

  if (v !== "diary" && d.pin) { unlocked = false; renderLock(); } // re-lock when leaving the diary
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", showView);

/* ---------- ANALYTICS ---------- */
const countDone = key => d.tasks.filter(t => t.completedAt === key).length;

function bars(el, items) {
  const max = Math.max(1, ...items.map(i => i.v));
  el.innerHTML = items.map(i => `
    <div class="col"><b>${i.v}</b>
      <div class="fill"><i style="height:${Math.round(i.v / max * 100)}%"></i></div>
      <span>${esc(i.l)}</span></div>`).join("");
}

function renderAnalytics() {
  const days = [...Array(7)].map((_, i) => {
    const x = new Date();
    x.setDate(x.getDate() - (6 - i));
    return {l: x.toLocaleDateString(undefined, {weekday: "short"}), v: countDone(fmt(x))};
  });
  bars($("dailyChart"), days);

  const months = [...Array(6)].map((_, i) => {
    const x = new Date();
    x.setDate(1);
    x.setMonth(x.getMonth() - (5 - i));
    const p = x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0");
    return {l: x.toLocaleDateString(undefined, {month: "short"}), v: d.tasks.filter(t => (t.completedAt || "").startsWith(p)).length};
  });
  bars($("monthlyChart"), months);

  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const tally = Array(7).fill(0);
  d.tasks.filter(t => t.completedAt).forEach(t => tally[new Date(t.completedAt + "T00:00:00").getDay()]++);
  const best = Math.max(...tally);
  const done = d.tasks.filter(t => t.done).length;
  const weekFocus = d.sessions.filter(s => s.min === 25 && s.date >= fmt(new Date(Date.now() - 6 * 864e5))).reduce((a, s) => a + s.min, 0);

  $("anaCards").innerHTML = `
    <div>Completion rate <b>${d.tasks.length ? Math.round(done / d.tasks.length * 100) : 0}%</b></div>
    <div>Most productive day <b>${best ? names[tally.indexOf(best)] : "-"}</b></div>
    <div>Tasks completed <b>${done}</b></div>
    <div>Focus this week <b>${weekFocus} min</b></div>`;
}

/* ---------- CHALLENGES ---------- */
const weekStart = () => { const x = new Date(); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return fmt(x); };
const focusCount = test => d.sessions.filter(s => s.min === 25 && test(s.date)).length;

function challengeList() {
  const t = today(), w = weekStart();
  return {
    daily: [
      {k: "c-t3" + t, t: "Complete 3 tasks", g: 3, v: countDone(t), xp: 10},
      {k: "c-h2" + t, t: "Check 2 habits", g: 2, v: (d.checks[t] || []).length, xp: 10},
      {k: "c-d1" + t, t: "Write a diary entry", g: 1, v: d.diary.filter(e => e.date === t).length, xp: 10},
      {k: "c-f1" + t, t: "Finish a focus session", g: 1, v: focusCount(x => x === t), xp: 15}
    ],
    weekly: [
      {k: "c-wt" + w, t: "Complete 10 tasks this week", g: 10, v: d.tasks.filter(x => x.completedAt && x.completedAt >= w).length, xp: 40},
      {k: "c-wf" + w, t: "Finish 5 focus sessions", g: 5, v: focusCount(x => x >= w), xp: 40},
      {k: "c-wd" + w, t: "Write 3 diary entries", g: 3, v: d.diary.filter(e => e.date >= w).length, xp: 30}
    ]
  };
}

function challengeRow(c) {
  const claimed = !!d.awarded[c.k], ready = c.v >= c.g && !claimed;
  return `<div class="item ch"><div>${esc(c.t)} <small>${Math.min(c.v, c.g)}/${c.g}</small>
    <div class="progress"><span style="width:${Math.min(100, c.v / c.g * 100)}%"></span></div></div>
    <button class="mini" ${ready ? "" : "disabled"} onclick="TB.claim('${c.k}', ${c.xp})">${claimed ? "✓ Claimed" : ready ? "Claim +" + c.xp + " XP" : "+" + c.xp + " XP"}</button></div>`;
}

function renderChallenges() {
  const c = challengeList();
  $("dailyCh").innerHTML = c.daily.map(challengeRow).join("");
  $("weeklyCh").innerHTML = c.weekly.map(challengeRow).join("");
}

/* ---------- FOCUS HISTORY / FULL SCREEN ---------- */
function finishSession() {
  const label = document.querySelector("[data-min].active").textContent;
  d.sessions.unshift({date: today(), min: minutes, label, at: Date.now()});
  d.sessions = d.sessions.slice(0, 200);

  if (minutes === 25) { d.xp += 10; activity(); }

  save();
  stats();
  renderSessions();
  updateClock();
  toast(minutes === 25 ? "+10 XP focus session" : "Break complete 🌸");
}

function renderSessions() {
  const t = today();
  const focus = d.sessions.filter(s => s.min === 25);
  $("sessionStats").textContent =
    `Today: ${focus.filter(s => s.date === t).reduce((a, s) => a + s.min, 0)} min focused · All time: ${focus.length} sessions, ${focus.reduce((a, s) => a + s.min, 0)} min`;
  $("sessionList").innerHTML = d.sessions.slice(0, 8).map(s =>
    `<div class="item"><span><b>${esc(s.label)}</b> · ${s.min} min</span><span>${esc(s.date)}</span></div>`
  ).join("") || '<p class="hint">Finish a Pomodoro and it will appear here.</p>';
}

$("fs").onclick = () => {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  const el = $("pomodoro");
  if (el.requestFullscreen) el.requestFullscreen().catch(() => toast("Full screen is blocked here"));
  else toast("Full screen not supported");
};

$("zen").onclick = () => {
  document.body.classList.toggle("zen");
  $("zen").textContent = document.body.classList.contains("zen") ? "↩ Exit distraction-free" : "🧘 Distraction-free";
};

/* ---------- DIARY CALENDAR ---------- */
let dcal = new Date();
let diaryDay = "";

function renderDiaryCal() {
  const y = dcal.getFullYear(), m = dcal.getMonth();
  const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
  $("dmonth").textContent = dcal.toLocaleDateString(undefined, {month: "long", year: "numeric"});

  let out = "";
  for (let i = 0; i < 42; i++) {
    const dt = new Date(start);
    dt.setDate(start.getDate() + i);
    const k = fmt(dt);
    const es = d.diary.filter(e => e.date === k);
    out += `<button type="button" data-date="${k}" class="day dd ${dt.getMonth() !== m ? "out" : ""} ${k === today() ? "today" : ""} ${es.length ? "active" : ""} ${k === diaryDay ? "picked" : ""}">${dt.getDate()}${es.length ? `<i>${esc(es[0].mood)}</i>` : ""}</button>`;
  }
  $("dcalGrid").innerHTML = out;

  const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
  const mem = d.diary.filter(e => e.date.startsWith(prefix));
  const tally = {};
  mem.forEach(e => tally[e.mood] = (tally[e.mood] || 0) + 1);
  $("memories").textContent = mem.length
    ? `${mem.length} ${mem.length === 1 ? "memory" : "memories"} this month · ` + Object.entries(tally).map(([k, v]) => k + " " + v).join("  ")
    : "No memories saved this month yet.";

  $("moodHistory").innerHTML = d.diary.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14).reverse()
    .map(e => `<span title="${esc(e.date)}">${esc(e.mood)}</span>`).join("") || '<span class="hint">Your mood history will appear here.</span>';

  $("dayInfo").textContent = diaryDay ? `Showing entries for ${diaryDay}.` : "Tap a date to see (or write) that day's entry.";
  $("dayClear").hidden = !diaryDay;
}

$("dcalGrid").onclick = event => {
  const b = event.target.closest("[data-date]");
  if (!b) return;
  diaryDay = b.dataset.date;
  $("diaryDate").value = diaryDay;
  renderDiary();
};
$("dayClear").onclick = () => { diaryDay = ""; renderDiary(); };
$("dprev").onclick = () => { dcal.setMonth(dcal.getMonth() - 1); renderDiaryCal(); };
$("dnext").onclick = () => { dcal.setMonth(dcal.getMonth() + 1); renderDiaryCal(); };

/* ---------- DIARY PIN LOCK ---------- */
let unlocked = false;

async function hashPin(pin) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("taskbloom:" + pin));
    return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join("");
  } catch {
    let h = 5381;
    for (const c of "taskbloom:" + pin) h = ((h << 5) + h + c.charCodeAt(0)) | 0;
    return "x" + h;
  }
}

function renderLock() {
  const locked = !!d.pin && !unlocked;
  $("lock").hidden = !locked;
  $("diaryWrap").hidden = locked;
}

$("unlockForm").onsubmit = async event => {
  event.preventDefault();
  if (await hashPin($("pinInput").value) === d.pin) {
    unlocked = true;
    $("pinInput").value = "";
    $("lockMsg").textContent = "";
    renderLock();
  } else {
    $("lockMsg").textContent = "Wrong PIN, try again.";
  }
};

$("pinForm").onsubmit = async event => {
  event.preventDefault();
  const pin = $("pinNew").value.trim();
  if (pin.length < 4) { toast("PIN needs at least 4 characters"); return; }
  d.pin = await hashPin(pin);
  unlocked = true;
  save();
  $("pinNew").value = "";
  toast("PIN saved 🔒");
};

$("pinOff").onclick = () => { d.pin = ""; save(); renderLock(); toast("PIN removed"); };
$("lockNow").onclick = () => {
  if (!d.pin) { toast("Set a PIN first"); return; }
  unlocked = false;
  renderLock();
};

/* ---------- DASHBOARD (matches the design) ---------- */
let dashCat = "All";
let mcal = new Date();

function renderGreeting(typed) {
  const h = new Date().getHours();
  const name = ((typed ?? d.profile.name) || "").trim() || "Navvulhuu";
  $("topName").textContent = name;
  $("greet").textContent = "Good " + (h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening") + ",";
  $("greetName").textContent = name;
}

function dashRow(t) {
  return `<div class="drow ${t.done ? "done" : ""}">
    <input type="checkbox" ${t.done ? "checked" : ""} onchange="TB.toggle('${t.id}', this.checked)">
    <span>${esc(t.title)}</span>
    <button class="trash" title="Move to bin" onclick="TB.del('${t.id}')">🗑</button></div>`;
}

function renderDash() {
  renderGreeting();
  const t = today();
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
  const tm = fmt(tmr);

  const todayAll = d.tasks.filter(x => x.due ? x.due === t || (x.due < t && !x.done) : (!x.done || x.completedAt === t));
  const tomAll = d.tasks.filter(x => x.due === tm);
  const inCat = x => dashCat === "All" || x.cat === dashCat;

  $("dashChips").innerHTML = ["All", "Study", "Work", "Health", "Personal"].map(c =>
    `<button class="pill ${c === dashCat ? "on" : ""}" onclick="TB.dcat('${c}')">${c}${c === "All" ? " (" + (todayAll.length + tomAll.length) + ")" : ""}</button>`).join("");

  const block = (name, list, cls) => {
    const L = list.filter(inCat);
    return `<div class="dblock ${cls}"><div class="dhead"><b>${name}</b><span>${L.filter(x => x.done).length}/${L.length}</span></div>
      ${L.map(dashRow).join("") || '<p class="hint">Nothing here yet 🌱</p>'}</div>`;
  };
  $("dashTasks").innerHTML = block("Today", todayAll, "today") + block("Tomorrow", tomAll, "");

  const done = todayAll.filter(x => x.done).length, tot = todayAll.length;
  const pct = tot ? Math.round(done / tot * 100) : 0;
  $("ring").style.background = `conic-gradient(var(--accent) ${pct * 3.6}deg, var(--input) 0)`;
  $("ringPct").textContent = pct + "%";
  $("ringText").textContent = tot ? `${done} of ${tot} tasks completed` : "No tasks for today";

  const mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  $("habitBars").innerHTML = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((n, i) => {
    const x = new Date(mon); x.setDate(mon.getDate() + i);
    const p = d.habits.length ? Math.min(100, Math.round((d.checks[fmt(x)] || []).length / d.habits.length * 100)) : 0;
    return `<div class="hcol"><b>${p}%</b><div class="hfill"><i style="height:${Math.max(p, 4)}%"></i></div><span>${n}</span></div>`;
  }).join("");

  $("diaryCount").textContent = d.diary.length
    ? `${d.diary.length} ${d.diary.length === 1 ? "entry" : "entries"} written so far. Keep going! ✍️`
    : "Write, reflect and track your thoughts...";

  const due = d.tasks.filter(x => !x.done && x.due && x.due <= t).length;
  $("bellDot").hidden = !due;
  $("bell").title = due ? due + " task(s) due" : "No reminders";

  renderMiniCal();
  renderWater();
}

function renderMiniCal() {
  const y = mcal.getFullYear(), m = mcal.getMonth();
  $("miniMonth").textContent = mcal.toLocaleDateString(undefined, {month: "short", year: "numeric"});
  let out = "";
  for (let i = 0; i < new Date(y, m, 1).getDay(); i++) out += "<span></span>";
  for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) {
    const k = fmt(new Date(y, m, n));
    const has = d.activity[k] || d.tasks.some(t => t.due === k) || d.diary.some(e => e.date === k);
    out += `<span class="md ${k === today() ? "now" : ""} ${has ? "has" : ""}">${n}</span>`;
  }
  $("miniGrid").innerHTML = out;
}
$("miniPrev").onclick = () => { mcal.setMonth(mcal.getMonth() - 1); renderMiniCal(); };
$("miniNext").onclick = () => { mcal.setMonth(mcal.getMonth() + 1); renderMiniCal(); };

/* ---------- WATER TRACKER ---------- */
function renderWater() {
  const n = d.water[today()] || 0;
  $("waterDrops").innerHTML = [...Array(8)].map((_, i) =>
    `<button class="drop ${i < n ? "full" : ""}" onclick="TB.water(${i})" aria-label="Glass ${i + 1}">💧</button>`).join("");
  $("waterText").textContent = n + "/8 glasses";
}

/* ---------- THEME PICKER ---------- */
function renderThemes() {
  const html = THEMES.map(([id, name, c1, c2]) =>
    `<button class="sw ${d.theme === id ? "on" : ""}" onclick="TB.theme('${id}')" title="${name}">
      <i style="background:linear-gradient(135deg, ${c1} 50%, ${c2} 50%)"></i><span>${name}</span></button>`).join("");
  $("themeMenu").innerHTML = html;
  $("themeGrid").innerHTML = html;
}
$("themeBtn").onclick = () => { $("themeMenu").hidden = !$("themeMenu").hidden; };
document.addEventListener("click", e => {
  if (!e.target.closest(".themewrap")) $("themeMenu").hidden = true;
});

/* live name: greeting + top bar follow what you type in Profile (saved with "Save profile") */
$("profileName").oninput = () => renderGreeting($("profileName").value);

/* ---------- TOP BAR: search, bell, light/dark ---------- */
$("gsearch").oninput = () => {
  const q = $("gsearch").value.trim().toLowerCase();
  const box = $("gresults");
  if (!q) { box.hidden = true; return; }

  const hits = [
    ...d.tasks.filter(t => t.title.toLowerCase().includes(q)).map(t => ["✅", t.title, "tasks"]),
    ...d.notes.filter(n => (n.title + " " + n.text).toLowerCase().includes(q)).map(n => ["📝", n.title, "notes"]),
    ...((!d.pin || unlocked) ? d.diary.filter(e => (e.title + " " + e.text).toLowerCase().includes(q)).map(e => ["📔", e.title, "diary"]) : [])
  ].slice(0, 8);

  box.innerHTML = hits.map(h => `<a href="#v-${h[2]}">${h[0]} ${esc(h[1])}</a>`).join("") || "<p class='hint'>No matches</p>";
  box.hidden = false;
};
document.addEventListener("click", e => {
  if (!e.target.closest(".searchbox")) $("gresults").hidden = true;
  else if (e.target.closest("#gresults a")) { $("gresults").hidden = true; $("gsearch").value = ""; }
});

$("bell").onclick = () => {
  const t = today();
  const list = d.tasks.filter(x => !x.done && x.due && x.due <= t);
  toast(list.length ? "⏰ Due: " + list.slice(0, 3).map(x => x.title).join(", ") : "No reminders right now 🌸");
};

$("themeToggle").onclick = () => applyTheme(d.theme === "light" ? "default" : "light");

/* ---------- DASHBOARD CARDS: show / hide ---------- */
const WN = {
  diary: "My Diary", focus: "Today's Focus", habits: "Habit Success Rate", tasks: "My Tasks",
  calendar: "Calendar", pomo: "Pomodoro Focus", quote: "Daily Motivation"
};

function renderWidgets() {
  Object.keys(WN).forEach(id => {
    const el = document.querySelector(`[data-w="${id}"]`);
    if (el) el.hidden = d.layout.hidden.includes(id);
  });
  $("cardList").innerHTML = Object.entries(WN).map(([id, n]) =>
    `<label class="chip"><input type="checkbox" ${d.layout.hidden.includes(id) ? "" : "checked"} onchange="TB.wShow('${id}', this.checked)"> ${n}</label>`).join("");
}

Object.assign(window.TB, {
  claim: (key, points) => {
    const c = [...challengeList().daily, ...challengeList().weekly].find(x => x.k === key);
    if (c && c.v >= c.g && award(key, points)) {
      save();
      stats();
      toast("+" + points + " XP claimed 🏆");
    }
  },
  wShow: (id, on) => {
    d.layout.hidden = d.layout.hidden.filter(x => x !== id);
    if (!on) d.layout.hidden.push(id);
    save();
    renderWidgets();
  },
  dcat: c => { dashCat = c; renderDash(); },
  theme: id => { applyTheme(id); toast("Theme: " + THEMES.find(t => t[0] === id)[1] + " 🎨"); },
  water: i => {
    const n = d.water[today()] || 0;
    d.water[today()] = (i + 1 === n) ? i : i + 1;
    save();
    renderWater();
  }
});

/* ---------- WELCOME SCREEN ---------- */
const blankAvatar = $("avatar").getAttribute("src");

function openWelcome() {
  $("wName").value = d.profile.name;
  $("wEmail").value = d.profile.email;
  $("wPhoto").value = "";
  if (!$("welcome").open) $("welcome").showModal();
}

const shrink = file => new Promise((done, fail) => {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    const s = Math.min(1, 256 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    done(c.toDataURL("image/jpeg", 0.8));
  };
  img.onerror = fail;
  img.src = url;
});

$("welcome").oncancel = e => { if (d.onboarded === false) e.preventDefault(); };
$("welcomeForm").onsubmit = async event => {
  event.preventDefault();
  const name = $("wName").value.trim();
  if (!name) { $("wName").value = ""; $("wName").reportValidity(); return; }
  d.profile.name = name;
  d.profile.email = $("wEmail").value.trim();
  const file = $("wPhoto").files[0];
  if (file) {
    try { d.profile.photo = await shrink(file); }
    catch { toast("Could not read that image"); }
  }
  d.onboarded = true;
  save();
  profile();
  $("welcome").close();
};
$("wOpen").onclick = openWelcome;
$("wReset").onclick = event => confirmClick(event.currentTarget, "Reset", () => {
  d.profile = {...base.profile};
  d.onboarded = false;
  save();
  $("avatar").src = $("topAvatar").src = blankAvatar;
  profile();
  openWelcome();
});

/* START APP */
renderAll();
showView();
if (d.onboarded === false) openWelcome();

if ("Notification" in window && Notification.permission === "default") {
  Notification.requestPermission();
}

setInterval(reminders, 30000);

})();

/* ---------- SPARKLES (tap or click on text, buttons, headings, cards) ---------- */
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const HIT = "h1,h2,h3,p,b,span,small,label,a,button,summary,em,li,article,.card,.panel,.item,.task,.entry,.drow,.day";
  const ICONS = ["✨", "✦", "♡", "🌸"];
  let from = null, live = 0;

  addEventListener("pointerdown", e => from = [e.clientX, e.clientY], {capture: true, passive: true});
  addEventListener("pointerup", e => {
    // a finger that moved is scrolling, not tapping
    if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) return;
    if (still.matches || !e.target.closest(HIT) || e.target.closest("input,select,textarea")) return;
    const host = e.target.closest("dialog") || document.fullscreenElement || document.documentElement;
    for (let i = 0; i < 7 && live < 42; i++) {
      const s = document.createElement("i");
      s.className = "spark";
      s.setAttribute("aria-hidden", "true");
      s.textContent = ICONS[Math.floor(Math.random() * ICONS.length)];
      s.style.left = e.clientX + "px";
      s.style.top = e.clientY + "px";
      s.style.fontSize = 10 + Math.random() * 9 + "px";
      host.append(s);
      live++;
      const a = Math.PI * 2 * i / 7 + Math.random(), r = 24 + Math.random() * 30;
      s.animate([
        {transform: "translate(-50%,-50%) scale(.3)", opacity: 1},
        {transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px)) scale(1.1) rotate(${Math.random() * 120 - 60}deg)`, opacity: 0}
      ], {duration: 650 + Math.random() * 250, easing: "cubic-bezier(.2,.7,.3,1)"}).onfinish = () => { s.remove(); live--; };
    }
  }, {capture: true, passive: true});
})();
/* =====================================
   TASKBLOOM - RESPONSIVE MOBILE NAV
===================================== */

(() => {
  "use strict";

  const sidebar = document.getElementById("sidebar");
  const menuBtn = document.getElementById("mobileMenuBtn");
  const closeBtn = document.getElementById("sidebarClose");
  const overlay = document.getElementById("sidebarOverlay");

  if (!sidebar || !menuBtn || !overlay) return;

  function openSidebar() {
    document.body.classList.add("nav-open");

    menuBtn.setAttribute("aria-expanded", "true");
    sidebar.setAttribute("aria-hidden", "false");

    if (closeBtn) {
      closeBtn.focus();
    }
  }

  function closeSidebar() {
    document.body.classList.remove("nav-open");

    menuBtn.setAttribute("aria-expanded", "false");
    sidebar.setAttribute("aria-hidden", "true");

    menuBtn.focus();
  }

  menuBtn.addEventListener("click", () => {
    const isOpen = document.body.classList.contains("nav-open");

    if (isOpen) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", closeSidebar);
  }

  overlay.addEventListener("click", closeSidebar);

  // Close sidebar after selecting a navigation item
  sidebar.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      if (window.innerWidth <= 899) {
        closeSidebar();
      }
    });
  });

  // Close sidebar using Escape key
  document.addEventListener("keydown", event => {
    if (
      event.key === "Escape" &&
      document.body.classList.contains("nav-open")
    ) {
      closeSidebar();
    }
  });

  // Close sidebar when switching to desktop
  window.addEventListener("resize", () => {
    if (window.innerWidth > 899) {
      document.body.classList.remove("nav-open");
      menuBtn.setAttribute("aria-expanded", "false");
    }
  });

  // Initial state
  sidebar.setAttribute("aria-hidden", "true");
  menuBtn.setAttribute("aria-expanded", "false");

})();
