
const $ = id => document.getElementById(id);

let tasks = JSON.parse(localStorage.getItem("tb_tasks") || "[]");
let habits = JSON.parse(localStorage.getItem("tb_habits") || "[]");
let diary = JSON.parse(localStorage.getItem("tb_diary") || "[]");
let notes = JSON.parse(localStorage.getItem("tb_notes") || "[]");
let goals = JSON.parse(localStorage.getItem("tb_goals") || "[]");

let selectedCategory = "All";
let monthDate = new Date();
let timerSeconds = 25 * 60;
let timerRunning = false;
let timerInterval = null;

function save() {
  localStorage.setItem("tb_tasks", JSON.stringify(tasks));
  localStorage.setItem("tb_habits", JSON.stringify(habits));
  localStorage.setItem("tb_diary", JSON.stringify(diary));
  localStorage.setItem("tb_notes", JSON.stringify(notes));
  localStorage.setItem("tb_goals", JSON.stringify(goals));
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;",
    '"':"&quot;", "'":"&#39;"
  })[char]);
}

function renderTasks() {
  const list = $("taskList");
  const todayList = $("todayTasks");
  list.innerHTML = "";
  todayList.innerHTML = "";

  let filtered = tasks.filter(task =>
    selectedCategory === "All" || task.category === selectedCategory
  );

  const search = $("search").value.toLowerCase();

  filtered = filtered.filter(task =>
    task.name.toLowerCase().includes(search)
  );

  filtered.forEach(task => {
    const item = document.createElement("div");
    item.className = "task-item" + (task.done ? " done" : "");

    item.innerHTML = `
      <input type="checkbox" ${task.done ? "checked" : ""}>
      <span>${escapeHTML(task.name)}
        <small class="task-meta">
          ${escapeHTML(task.category)} · ${escapeHTML(task.priority)}
        </small>
      </span>
      <button title="Delete task">🗑️</button>
    `;

    item.querySelector("input").addEventListener("change", e => {
      task.done = e.target.checked;
      save();
      renderAll();
    });

    item.querySelector("button").addEventListener("click", () => {
      if (confirm("Delete this task?")) {
        tasks = tasks.filter(t => t.id !== task.id);
        save();
        renderAll();
      }
    });

    list.appendChild(item);

    if (task.due === todayKey()) {
      todayList.appendChild(item.cloneNode(true));
    }
  });

  const todayTasks = tasks.filter(t => t.due === todayKey());
  $("todayCount").textContent =
    `${todayTasks.filter(t => t.done).length}/${todayTasks.length}`;

  $("allCount").textContent = tasks.length;
  $("total").textContent = tasks.length;

  const completed = tasks.filter(t => t.done).length;
  $("completed").textContent = completed;

  $("focusPercent").textContent = tasks.length
    ? Math.round(completed / tasks.length * 100) + "%"
    : "0%";

  $("focusSummary").textContent =
    `${completed} of ${tasks.length} tasks completed`;

  document.querySelector(".donut").style.background =
    `conic-gradient(var(--pink) ${tasks.length ? completed/tasks.length*100 : 0}%, var(--card2) 0%)`;

  $("xp").textContent = completed * 15 + " XP";
  $("streak").textContent = completed ? "1 day" : "0 days";

  renderCalendar();
  renderHabitBars();
}

function renderAll() {
  renderTasks();
  renderHabits();
  renderDiary();
  renderNotes();
  renderGoals();
  renderInsights();
}

$("taskForm").addEventListener("submit", e => {
  e.preventDefault();

  const name = $("taskName").value.trim();
  if (!name) return;

  tasks.push({
    id: Date.now(),
    name,
    category: $("category").value,
    priority: $("priority").value,
    due: $("due").value || todayKey(),
    done: false
  });

  $("taskName").value = "";
  save();
  renderAll();
});

$("search").addEventListener("input", renderTasks);

document.querySelectorAll("[data-cat]").forEach(button => {
  button.addEventListener("click", () => {
    selectedCategory = button.dataset.cat;

    document.querySelectorAll("[data-cat]").forEach(b =>
      b.classList.remove("selected")
    );

    button.classList.add("selected");
    renderTasks();
  });
});

function renderCalendar() {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();

  $("monthName").textContent =
    monthDate.toLocaleDateString("en", {
      month: "long",
      year: "numeric"
    });

  const first = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();

  let html = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]
    .map(d => `<span>${d}</span>`).join("");

  for (let i = 0; i < first; i++) {
    html += "<button disabled></button>";
  }

  for (let day = 1; day <= days; day++) {
    const key = `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    const isToday = key === todayKey();

    html += `<button class="${isToday ? "today" : ""}"
      data-date="${key}">${day}</button>`;
  }

  $("calendarGrid").innerHTML = html;
}

$("prevMonth").onclick = () => {
  monthDate.setMonth(monthDate.getMonth() - 1);
  renderCalendar();
};

$("forwardMonth").onclick = () => {
  monthDate.setMonth(monthDate.getMonth() + 1);
  renderCalendar();
};

$("nextMonth").onclick = () => {
  monthDate.setMonth(monthDate.getMonth() + 1);
  renderCalendar();
};

function renderHabits() {
  $("habitsList").innerHTML = habits.map((habit, i) => `
    <div class="task-item">
      <input type="checkbox" ${habit.done ? "checked" : ""} data-habit="${i}">
      <span>${escapeHTML(habit.name)}</span>
      <button data-delete-habit="${i}">🗑️</button>
    </div>
  `).join("");

  $("habitsList").querySelectorAll("[data-habit]").forEach(input => {
    input.onchange = () => {
      habits[input.dataset.habit].done = input.checked;
      save();
      renderAll();
    };
  });

  $("habitsList").querySelectorAll("[data-delete-habit]").forEach(button => {
    button.onclick = () => {
      habits.splice(button.dataset.deleteHabit, 1);
      save();
      renderAll();
    };
  });
}

$("habitForm").onsubmit = e => {
  e.preventDefault();

  habits.push({
    name: $("habitName").value.trim(),
    done: false
  });

  $("habitName").value = "";
  save();
  renderAll();
};

function renderHabitBars() {
  const values = [70, 85, 65, 95, 75, 90, 80];

  $("habitBars").innerHTML = values.map((value, i) => `
    <div>${value}%
      <span style="height:${value}px"></span>
      ${["M","T","W","T","F","S","S"][i]}
    </div>
  `).join("");
}

function renderDiary() {
  $("diaryEntries").innerHTML = diary.map((entry, i) => `
    <div>
      <b>${escapeHTML(entry.title)}</b>
      <p>${escapeHTML(entry.text)}</p>
      <small>${escapeHTML(entry.date)}</small>
      <button data-delete-diary="${i}">🗑️</button>
    </div>
  `).join("");

  $("diaryEntries").querySelectorAll("[data-delete-diary]").forEach(button => {
    button.onclick = () => {
      diary.splice(button.dataset.deleteDiary, 1);
      save();
      renderDiary();
    };
  });
}

$("saveDiary").onclick = () => {
  const title = $("diaryTitle").value.trim();
  const text = $("diaryText").value.trim();

  if (!title || !text) {
    alert("Please enter a title and diary entry.");
    return;
  }

  diary.unshift({
    title,
    text,
    date: new Date().toLocaleDateString()
  });

  $("diaryTitle").value = "";
  $("diaryText").value = "";

  save();
  renderDiary();
};

function renderNotes() {
  $("notesList").innerHTML = notes.map((note, i) => `
    <div>${escapeHTML(note)}
      <button data-delete-note="${i}">🗑️</button>
    </div>
  `).join("");

  $("notesList").querySelectorAll("[data-delete-note]").forEach(button => {
    button.onclick = () => {
      notes.splice(button.dataset.deleteNote, 1);
      save();
      renderNotes();
    };
  });
}

$("saveNote").onclick = () => {
  const value = $("quickNote").value.trim();
  if (!value) return;

  notes.unshift(value);
  $("quickNote").value = "";

  save();
  renderNotes();
};

function renderGoals() {
  $("goalList").innerHTML = goals.map((goal, i) => `
    <div>
      🎯 ${escapeHTML(goal)}
      <button data-delete-goal="${i}">🗑️</button>
    </div>
  `).join("");

  $("goalList").querySelectorAll("[data-delete-goal]").forEach(button => {
    button.onclick = () => {
      goals.splice(button.dataset.deleteGoal, 1);
      save();
      renderGoals();
    };
  });
}

$("addGoal").onclick = () => {
  const value = $("goalInput").value.trim();
  if (!value) return;

  goals.push(value);
  $("goalInput").value = "";

  save();
  renderGoals();
};

function renderInsights() {
  const done = tasks.filter(t => t.done).length;

  $("insightText").textContent =
    `${done} tasks completed out of ${tasks.length}. Keep blooming! 🌸`;
}

function updateClock() {
  const minutes = Math.floor(timerSeconds / 60);
  const seconds = timerSeconds % 60;

  $("clock").textContent =
    `${String(minutes).padStart(2,"0")}:${String(seconds).padStart(2,"0")}`;
}

$("startTimer").onclick = () => {
  if (timerRunning) {
    clearInterval(timerInterval);
    timerRunning = false;
    $("startTimer").textContent = "▶";
    return;
  }

  timerRunning = true;
  $("startTimer").textContent = "Ⅱ";

  timerInterval = setInterval(() => {
    if (timerSeconds > 0) {
      timerSeconds--;
      updateClock();
    } else {
      clearInterval(timerInterval);
      timerRunning = false;
      $("startTimer").textContent = "▶";
      alert("Focus session completed! 🌸");
    }
  }, 1000);
};

$("resetTimer").onclick = () => {
  clearInterval(timerInterval);
  timerRunning = false;
  timerSeconds = 25 * 60;
  $("startTimer").textContent = "▶";
  updateClock();
};

$("themeBtn").onclick = () => {
  document.body.classList.toggle("light-mode");
};

$("themeBtn").addEventListener("click", () => {
  if (document.body.classList.contains("light-mode")) {
    document.documentElement.style.setProperty("--bg", "#f9e9f2");
    document.documentElement.style.setProperty("--sidebar", "#f2d9e9");
    document.documentElement.style.setProperty("--card", "#fff5fa");
    document.documentElement.style.setProperty("--card2", "#f3d5e7");
    document.documentElement.style.setProperty("--text", "#492d43");
    document.documentElement.style.setProperty("--muted", "#795d73");
  } else {
    document.documentElement.style.setProperty("--bg", "#160e19");
    document.documentElement.style.setProperty("--sidebar", "#211523");
    document.documentElement.style.setProperty("--card", "#35243a");
    document.documentElement.style.setProperty("--card2", "#472d4b");
    document.documentElement.style.setProperty("--text", "#fff0f8");
    document.documentElement.style.setProperty("--muted", "#cbb4ca");
  }
});

$("todayCount").textContent = "0/0";
$("today").textContent = new Date().toDateString();

renderAll();
updateClock();
