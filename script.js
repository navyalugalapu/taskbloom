
'use strict';

const $ = id => document.getElementById(id);
const KEY = 'taskbloom_data_v3';

let data = JSON.parse(localStorage.getItem(KEY) || '{}');

const defaults = {
  tasks: [], trash: [], habits: [], planner: [],
  notes: [], goals: [], moods: {}, xp: 0,
  earned: [], theme: 'dark',
  profile: {name:'',email:'',bio:''}
};

data = {...defaults,...data};

const today = () => new Date().toLocaleDateString('en-CA');
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;',
    '"':'&quot;',"'":'&#39;'
  }[c]));
}

function toast(message) {
  let el = $('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2000);
}

let filter = 'all';
let editing = null;
let month = new Date();
let selectedDate = today();
let audio = null;
let soundSources = [];

function awardXP(task) {
  if (!task.xpAwarded) {
    task.xpAwarded = true;
    data.xp += 20;
    toast('+20 XP! 🌷');
  }
}

function completeTask(task, checked) {
  task.completed = checked;
  task.status = checked ? 'done' : 'todo';
  task.completedAt = checked ? new Date().toISOString() : null;

  if (checked) {
    task.subtasks.forEach(sub => sub.completed = true);
    awardXP(task);
  } else {
    task.subtasks.forEach(sub => sub.completed = false);
    task.xpAwarded = false;
  }
}

function streakCount() {
  const days = new Set(
    data.tasks.filter(t => t.completedAt)
      .map(t => new Date(t.completedAt).toLocaleDateString('en-CA'))
  );

  let date = new Date();
  let count = 0;

  if (!days.has(today())) date.setDate(date.getDate()-1);

  while (days.has(date.toLocaleDateString('en-CA'))) {
    count++;
    date.setDate(date.getDate()-1);
  }

  return count;
}

function renderStats() {
  const completed = data.tasks.filter(t => t.completed).length;
  const total = data.tasks.length;

  $('total-count').textContent = total;
  $('completed-count').textContent = completed;
  $('pending-count').textContent = total-completed;
  $('progress-count').textContent =
    (total ? Math.round(completed/total*100) : 0) + '%';

  $('streak-count').textContent = streakCount() + ' days';
  $('xp-count').textContent = data.xp;
}

function renderTasks() {
  const category = $('category-filter').value;

  const tasks = data.tasks.filter(task =>
    (filter === 'all' ||
      (filter === 'completed' ? task.completed : !task.completed)) &&
    (category === 'all' || task.category === category)
  );

  $('task-list').innerHTML = tasks.map(task => {
    const total = task.subtasks.length;
    const done = task.subtasks.filter(s => s.completed).length;

    return `
      <article class="task-card ${task.completed ? 'completed':''}"
        data-id="${escapeHTML(task.id)}">

        <div class="task-line">
          <input type="checkbox" data-main
            ${task.completed ? 'checked':''}>
          <div>
            <div class="task-title">${escapeHTML(task.title)}</div>
            <div class="meta">
              <span class="pill ${escapeHTML(task.priority)}">
                ${escapeHTML(task.priority)}
              </span>
              <span class="pill">${escapeHTML(task.category)}</span>
              ${task.dueDate ? `<span class="pill">Due ${escapeHTML(task.dueDate)}</span>`:''}
            </div>
          </div>
        </div>

        ${total ? `
          <div class="subtasks">
            ${task.subtasks.map((sub,index) => `
              <label class="subtask ${sub.completed?'done':''}">
                <input type="checkbox" data-sub="${index}"
                  ${sub.completed?'checked':''}>
                <span>${escapeHTML(sub.text)}</span>
              </label>
            `).join('')}
          </div>
          <div class="sub-progress">
            <span style="width:${Math.round(done/total*100)}%"></span>
          </div>
          <small>${done}/${total} subtasks completed</small>
        `:''}

        <div class="actions">
          <button class="mini" data-edit>Edit</button>
          <button class="mini" data-move>Move stage</button>
          <button class="mini" data-delete>Delete</button>
        </div>
      </article>
    `;
  }).join('');

  $('empty-message').hidden = tasks.length > 0;

  document.querySelectorAll('.task-card').forEach(card => {
    const task = data.tasks.find(t => t.id === card.dataset.id);

    card.querySelector('[data-main]').onchange = e => {
      completeTask(task,e.target.checked);
      render();
    };

    card.querySelectorAll('[data-sub]').forEach(box => {
      box.onchange = () => {
        task.subtasks[Number(box.dataset.sub)].completed = box.checked;

        if (task.subtasks.length &&
            task.subtasks.every(s => s.completed)) {
          task.completed = true;
          task.status = 'done';
          task.completedAt = new Date().toISOString();
          awardXP(task);
        } else {
          task.completed = false;
          task.status = 'todo';
          task.completedAt = null;
          task.xpAwarded = false;
        }

        render();
      };
    });

    card.querySelector('[data-edit]').onclick = () => editTask(task);

    card.querySelector('[data-move]').onclick = () => {
      task.status =
        task.status === 'todo' ? 'doing' :
        task.status === 'doing' ? 'done' : 'todo';

      if (task.status === 'done') completeTask(task,true);
      else {
        task.completed = false;
        task.completedAt = null;
        task.xpAwarded = false;
      }

      render();
    };

    card.querySelector('[data-delete]').onclick = () => {
      data.trash.push({...task});
      data.tasks = data.tasks.filter(t => t.id !== task.id);
      render();
    };
  });
}

function editTask(task) {
  editing = task.id;

  $('task-input').value = task.title;
  $('task-priority').value = task.priority;
  $('task-category').value = task.category;
  $('task-due-date').value = task.dueDate || '';
  $('task-start').value = task.startTime || '';
  $('task-end').value = task.endTime || '';
  $('task-subtasks').value =
    task.subtasks.map(s => s.text).join('\n');

  $('add-task-btn').textContent = 'Save Changes';
  $('cancel-edit').hidden = false;
  $('tasks').scrollIntoView({behavior:'smooth'});
}

$('task-form').onsubmit = e => {
  e.preventDefault();

  const title = $('task-input').value.trim();

  const subtasks = $('task-subtasks').value
    .split(/\n|,/)
    .map(x => x.trim())
    .filter(Boolean)
    .map(text => ({text,completed:false}));

  if (editing) {
    const task = data.tasks.find(t => t.id === editing);

    Object.assign(task,{
      title,
      priority:$('task-priority').value,
      category:$('task-category').value,
      dueDate:$('task-due-date').value,
      startTime:$('task-start').value,
      endTime:$('task-end').value,
      subtasks
    });

    task.completed = false;
    task.status = 'todo';
    task.completedAt = null;
    task.xpAwarded = false;
  } else {
    data.tasks.unshift({
      id:makeId(),
      title,
      priority:$('task-priority').value,
      category:$('task-category').value,
      dueDate:$('task-due-date').value,
      startTime:$('task-start').value,
      endTime:$('task-end').value,
      subtasks,
      completed:false,
      status:'todo',
      createdAt:new Date().toISOString()
    });
  }

  editing = null;
  $('task-form').reset();
  $('add-task-btn').textContent = '＋ Add Task';
  $('cancel-edit').hidden = true;

  render();
  toast('Task saved!');
};

$('cancel-edit').onclick = () => {
  editing = null;
  $('task-form').reset();
  $('add-task-btn').textContent = '＋ Add Task';
  $('cancel-edit').hidden = true;
};

$('task-filters').onclick = e => {
  if (!e.target.dataset.filter) return;

  filter = e.target.dataset.filter;
  document.querySelectorAll('.filter').forEach(b =>
    b.classList.toggle('active',b === e.target)
  );
  renderTasks();
};

$('category-filter').onchange = renderTasks;

function renderBoard() {
  const columns = [
    ['todo','kanban-todo'],
    ['doing','kanban-doing'],
    ['done','kanban-done']
  ];

  columns.forEach(([status,id]) => {
    $(id).innerHTML = data.tasks
      .filter(t => t.status === status)
      .map(t => `
        <article>
          ${escapeHTML(t.title)}
          <select data-stage="${escapeHTML(t.id)}">
            <option value="todo" ${status==='todo'?'selected':''}>To Do</option>
            <option value="doing" ${status==='doing'?'selected':''}>In Progress</option>
            <option value="done" ${status==='done'?'selected':''}>Done</option>
          </select>
        </article>
      `).join('') || '<small>Nothing here yet.</small>';
  });

  document.querySelectorAll('[data-stage]').forEach(select => {
    select.onchange = () => {
      const task = data.tasks.find(t => t.id === select.dataset.stage);
      if (select.value === 'done') completeTask(task,true);
      else {
        task.status = select.value;
        task.completed = false;
        task.completedAt = null;
      }
      render();
    };
  });
}

function renderCalendar() {
  const year = month.getFullYear();
  const mon = month.getMonth();
  const first = new Date(year,mon,1).getDay();
  const count = new Date(year,mon+1,0).getDate();

  $('calendar-month').textContent =
    month.toLocaleDateString(undefined,{month:'long',year:'numeric'});

  let html = '';

  for (let i=0;i<first;i++) html += '<span></span>';

  for (let day=1;day<=count;day++) {
    const date = new Date(year,mon,day).toLocaleDateString('en-CA');
    const tasks = data.tasks.filter(t => t.dueDate === date);
    const completed = tasks.filter(t => t.completed).length;

    let classes = 'day';

    if (date === today()) classes += ' today';
    if (tasks.length && completed === tasks.length) classes += ' all-done';
    else if (completed) classes += ' progress';
    if (date === selectedDate) classes += ' selected';

    html += `
      <button class="${classes}" data-date="${date}">
        ${day}${tasks.length ? '<i></i>':''}
      </button>
    `;
  }

  $('calendar-container').innerHTML = html;

  document.querySelectorAll('[data-date]').forEach(button => {
    button.onclick = () => {
      selectedDate = button.dataset.date;
      renderCalendar();
    };
  });

  const tasks = data.tasks.filter(t => t.dueDate === selectedDate);

  $('calendar-day-tasks').innerHTML =
    `<b>${selectedDate}</b><br>` +
    (tasks.map(t => (t.completed?'☑ ':'☐ ')+escapeHTML(t.title)).join('<br>')
      || 'No tasks due this day.');
}

$('prev-month').onclick = () => {
  month.setMonth(month.getMonth()-1);
  renderCalendar();
};

$('next-month').onclick = () => {
  month.setMonth(month.getMonth()+1);
  renderCalendar();
};

$('habit-form').onsubmit = e => {
  e.preventDefault();
  data.habits.push({id:makeId(),name:$('habit-input').value.trim(),days:[]});
  $('habit-form').reset();
  render();
};

function renderHabits() {
  $('habit-list').innerHTML = data.habits.map(h => `
    <div class="row">
      <label>
        <input type="checkbox" data-habit="${h.id}"
          ${(h.days||[]).includes(today())?'checked':''}>
        ${escapeHTML(h.name)}
      </label>
      <small>${(h.days||[]).length} check-ins</small>
      <button class="mini" data-habit-del="${h.id}">×</button>
    </div>
  `).join('') || '<small>Add a habit to build a routine.</small>';

  document.querySelectorAll('[data-habit]').forEach(box => {
    box.onchange = () => {
      const habit = data.habits.find(h => h.id === box.dataset.habit);
      habit.days = habit.days || [];
      habit.days = box.checked
        ? [...habit.days,today()]
        : habit.days.filter(x => x !== today());

      if (box.checked) data.xp += 5;
      render();
    };
  });

  document.querySelectorAll('[data-habit-del]').forEach(button => {
    button.onclick = () => {
      data.habits = data.habits.filter(h => h.id !== button.dataset.habitDel);
      render();
    };
  });
}

$('planner-form').onsubmit = e => {
  e.preventDefault();
  data.planner.push({
    id:makeId(),
    title:$('planner-title').value,
    time:$('planner-time').value,
    done:false
  });
  $('planner-form').reset();
  render();
};

function renderPlanner() {
  data.planner.sort((a,b)=>a.time.localeCompare(b.time));

  $('planner-list').innerHTML = data.planner.map(p => `
    <div class="row">
      <label>
        <input type="checkbox" data-plan="${p.id}" ${p.done?'checked':''}>
        ${escapeHTML(p.time)} · ${escapeHTML(p.title)}
      </label>
      <button class="mini" data-plan-del="${p.id}">×</button>
    </div>
  `).join('') || '<small>Add your time blocks.</small>';

  document.querySelectorAll('[data-plan]').forEach(box => {
    box.onchange = () => {
      data.planner.find(p => p.id === box.dataset.plan).done = box.checked;
      save();
    };
  });

  document.querySelectorAll('[data-plan-del]').forEach(button => {
    button.onclick = () => {
      data.planner = data.planner.filter(p => p.id !== button.dataset.planDel);
      render();
    };
  });
}

$('note-form').onsubmit = e => {
  e.preventDefault();
  data.notes.unshift({
    id:makeId(),
    title:$('note-title').value,
    body:$('note-body').value
  });
  $('note-form').reset();
  render();
};

function renderNotes() {
  $('notes-list').innerHTML = data.notes.map(note => `
    <article class="row">
      <div>
        <b>${escapeHTML(note.title)}</b>
        <p>${escapeHTML(note.body)}</p>
      </div>
      <button class="mini" data-note="${note.id}">Delete</button>
    </article>
  `).join('') || '<small>No notes saved.</small>';

  document.querySelectorAll('[data-note]').forEach(button => {
    button.onclick = () => {
      data.notes = data.notes.filter(n => n.id !== button.dataset.note);
      render();
    };
  });
}

$('goal-form').onsubmit = e => {
  e.preventDefault();
  data.goals.push({id:makeId(),text:$('goal-input').value,done:false});
  $('goal-form').reset();
  render();
};

function renderGoals() {
  $('goals-list').innerHTML = data.goals.map(goal => `
    <div class="row">
      <label>
        <input type="checkbox" data-goal="${goal.id}" ${goal.done?'checked':''}>
        ${escapeHTML(goal.text)}
      </label>
      <button class="mini" data-goal-del="${goal.id}">×</button>
    </div>
  `).join('') || '<small>Add a goal.</small>';

  document.querySelectorAll('[data-goal]').forEach(box => {
    box.onchange = () => {
      const goal = data.goals.find(g => g.id === box.dataset.goal);
      goal.done = box.checked;
      if (box.checked) data.xp += 15;
      render();
    };
  });

  document.querySelectorAll('[data-goal-del]').forEach(button => {
    button.onclick = () => {
      data.goals = data.goals.filter(g => g.id !== button.dataset.goalDel);
      render();
    };
  });
}

document.querySelectorAll('[data-mood]').forEach(button => {
  button.onclick = () => {
    data.moods[today()] = button.dataset.mood;
    render();
  };
});

function renderMood() {
  $('mood-status').textContent = data.moods[today()]
    ? 'Today: '+data.moods[today()]
    : 'No mood recorded today.';

  document.querySelectorAll('[data-mood]').forEach(button => {
    button.classList.toggle('selected',
      button.dataset.mood === data.moods[today()]);
  });
}

function playSound(kind) {
  soundSources.forEach(source => {
    try { source.stop(); } catch(e) {}
  });
  soundSources = [];

  if (audio) {
    audio.close();
    audio = null;
  }

  if (kind === 'stop') {
    $('sound-status').textContent = 'Sound is off.';
    return;
  }

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;

  audio = new AudioContextClass();

  if (kind === 'calm') {
    [220,277,330].forEach(frequency => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = .015;
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      soundSources.push(oscillator);
    });
  } else {
    const buffer = audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
    const samples = buffer.getChannelData(0);

    for (let i=0;i<samples.length;i++) {
      samples[i] = Math.random()*2-1;
    }

    const source = audio.createBufferSource();
    const filterNode = audio.createBiquadFilter();
    const gain = audio.createGain();

    source.buffer = buffer;
    source.loop = true;
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 650;
    gain.gain.value = .05;

    source.connect(filterNode);
    filterNode.connect(gain);
    gain.connect(audio.destination);
    source.start();
    soundSources.push(source);
  }

  $('sound-status').textContent = 'Ambient sound playing.';
}

document.querySelectorAll('[data-sound]').forEach(button => {
  button.onclick = () => playSound(button.dataset.sound);
});

function renderReport() {
  const start = new Date();
  start.setDate(start.getDate()-6);
  start.setHours(0,0,0,0);

  const created = data.tasks.filter(t => new Date(t.createdAt) >= start);
  const completed = data.tasks.filter(t =>
    t.completedAt && new Date(t.completedAt) >= start
  );

  $('week-created').textContent = created.length;
  $('week-completed').textContent = completed.length;
  $('week-rate').textContent =
    (created.length ? Math.round(completed.length/created.length*100):0)+'%';

  $('weekly-bars').innerHTML = Array.from({length:7},(_,i) => {
    const date = new Date();
    date.setDate(date.getDate()-(6-i));
    const key = date.toLocaleDateString('en-CA');

    const count = data.tasks.filter(t =>
      t.completedAt &&
      new Date(t.completedAt).toLocaleDateString('en-CA') === key
    ).length;

    return `
      <div>
        <i style="height:${Math.max(4,count*22)}%"></i>
        <small>${date.toLocaleDateString(undefined,{weekday:'short'})}</small>
      </div>
    `;
  }).join('');
}

const badges = [
  ['🌱','First task',()=>data.tasks.some(t=>t.completed)],
  ['🌷','5 completed',()=>data.tasks.filter(t=>t.completed).length>=5],
  ['🌸','10 completed',()=>data.tasks.filter(t=>t.completed).length>=10],
  ['🔥','3-day streak',()=>streakCount()>=3],
  ['🌿','Habit builder',()=>data.habits.some(h=>(h.days||[]).length>=5)],
  ['🎯','Goal getter',()=>data.goals.some(g=>g.done)]
];

function renderRewards() {
  const level = Math.floor(data.xp/100)+1;
  const progress = data.xp%100;

  $('reward-xp').textContent = data.xp+' XP';
  $('level-label').textContent = 'Level '+level;
  $('xp-progress').style.width = progress+'%';
  $('xp-next').textContent = (100-progress)+' XP to next level';

  badges.forEach(([emoji,name,test],i) => {
    if (test()) data.earned.push(i);
  });

  data.earned = [...new Set(data.earned)];

  $('badges-list').innerHTML = badges.map(([emoji,name],i) => `
    <span class="badge ${data.earned.includes(i)?'earned':''}">
      ${emoji} ${name} ${data.earned.includes(i)?'✓':'🔒'}
    </span>
  `).join('');
}

$('assistant-btn').onclick = () => {
  const pending = data.tasks.filter(t=>!t.completed)
    .sort((a,b)=>({High:0,Medium:1,Low:2}[a.priority]-
                  {High:0,Medium:1,Low:2}[b.priority]));

  $('assistant-result').textContent = pending.length
    ? `Your suggested plan:
1. Start with: ${pending[0].title}
2. Break it into one small step.
3. Focus for 25 minutes.
4. Tick off your progress and earn XP.`
    : 'Everything is complete! Celebrate your progress. 🌸';
};

function renderTrash() {
  $('trash-list').innerHTML = data.trash.map(task => `
    <div class="row">
      <span>${escapeHTML(task.title)}</span>
      <span>
        <button class="mini" data-restore="${task.id}">Restore</button>
        <button class="mini" data-purge="${task.id}">Delete forever</button>
      </span>
    </div>
  `).join('') || '<small>Recycle bin is empty.</small>';

  document.querySelectorAll('[data-restore]').forEach(button => {
    button.onclick = () => {
      const task = data.trash.find(t=>t.id===button.dataset.restore);
      data.tasks.push(task);
      data.trash = data.trash.filter(t=>t.id!==task.id);
      render();
    };
  });

  document.querySelectorAll('[data-purge]').forEach(button => {
    button.onclick = () => {
      data.trash = data.trash.filter(t=>t.id!==button.dataset.purge);
      render();
    };
  });
}

$('empty-trash').onclick = () => {
  if (confirm('Permanently empty recycle bin?')) {
    data.trash = [];
    render();
  }
};

function applyTheme() {
  document.documentElement.dataset.theme = data.theme;
  $('theme-select').value = data.theme;
  $('theme-toggle').textContent =
    data.theme === 'light' ? '☀️ Theme':'🌙 Theme';
}

$('theme-toggle').onclick = () => {
  const themes = ['dark','light','lavender','peach'];
  const index = themes.indexOf(data.theme);
  data.theme = themes[(index+1)%themes.length];
  applyTheme();
  save();
};

$('theme-select').onchange = () => {
  data.theme = $('theme-select').value;
  applyTheme();
  save();
};

$('search-form').onsubmit = e => {
  e.preventDefault();

  const query = $('search-input').value.toLowerCase();

  const tasks = data.tasks.filter(t =>
    t.title.toLowerCase().includes(query) ||
    t.subtasks.some(s=>s.text.toLowerCase().includes(query))
  );

  const notes = data.notes.filter(n =>
    (n.title+n.body).toLowerCase().includes(query)
  );

  $('search-results').hidden = false;
  $('search-results').innerHTML = `
    <b>Search Results</b>
    <p>${tasks.map(t=>'☐ '+escapeHTML(t.title)).join('<br>')}</p>
    <p>${notes.map(n=>'🗒️ '+escapeHTML(n.title)).join('<br>')}</p>
    <small>${tasks.length} tasks · ${notes.length} notes</small>
  `;
};

$('clear-search').onclick = () => {
  $('search-input').value = '';
  $('search-results').hidden = true;
};

$('profile-form').onsubmit = e => {
  e.preventDefault();

  data.profile = {
    name:$('profile-name').value,
    email:$('profile-email').value,
    bio:$('profile-bio').value
  };

  save();
  toast('Profile saved!');
};

function loadProfile() {
  $('profile-name').value = data.profile.name || '';
  $('profile-email').value = data.profile.email || '';
  $('profile-bio').value = data.profile.bio || '';
}

$('export-backup').onclick = () => {
  const file = new Blob([JSON.stringify(data,null,2)],
    {type:'application/json'});

  const link = document.createElement('a');
  const url = URL.createObjectURL(file);

  link.href = url;
  link.download = 'taskbloom-backup.json';
  link.click();

  URL.revokeObjectURL(url);
  $('backup-status').textContent = 'Backup exported successfully!';
};

$('import-backup').onchange = async e => {
  try {
    const imported = JSON.parse(await e.target.files[0].text());

    if (!Array.isArray(imported.tasks)) {
      throw new Error('Invalid backup');
    }

    data = {...defaults,...imported};
    save();
    loadProfile();
    applyTheme();
    render();
    $('backup-status').textContent = 'Backup restored!';
  } catch(error) {
    $('backup-status').textContent = 'Invalid backup file.';
  }

  e.target.value = '';
};

function render() {
  renderStats();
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
  save();
}

data.tasks = data.tasks.map(task => ({
  ...task,
  subtasks:Array.isArray(task.subtasks)?task.subtasks:[],
  status:task.status || (task.completed?'done':'todo'),
  createdAt:task.createdAt || new Date().toISOString()
}));

applyTheme();
loadProfile();
render();

document.querySelectorAll('.topbar nav a').forEach(link => {
  link.onclick = () => {
    document.querySelectorAll('.topbar nav a')
      .forEach(item=>item.classList.remove('active'));
    link.classList.add('active');
  };
});
