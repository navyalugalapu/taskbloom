
/* =====================================
   TASKBLOOM - JAVASCRIPT FUNCTIONALITY
   ===================================== */

// 1. GET HTML ELEMENTS

const taskInput = document.getElementById("task-input");
const addTaskBtn = document.getElementById("add-task-btn");
const taskList = document.getElementById("task-list");
const emptyMessage = document.getElementById("empty-message");

const totalCount = document.getElementById("total-count");
const completedCount = document.getElementById("completed-count");
const pendingCount = document.getElementById("pending-count");

const filterButtons = document.querySelectorAll(".filter-btn");


// 2. STORE TASKS

let tasks = JSON.parse(localStorage.getItem("tasks")) || [];

let currentFilter = "all";


// 3. SAVE TASKS IN LOCAL STORAGE

function saveTasks() {

    localStorage.setItem("tasks", JSON.stringify(tasks));

}


// 4. ADD A NEW TASK

function addTask() {

    const taskText = taskInput.value.trim();

    if (taskText === "") {
        alert("Please enter a task!");
        return;
    }

    const newTask = {
        id: Date.now(),
        text: taskText,
        completed: false
    };

    tasks.push(newTask);

    saveTasks();

    taskInput.value = "";

    displayTasks();

}


// 5. DISPLAY TASKS

function displayTasks() {

    taskList.innerHTML = "";

    let filteredTasks = tasks.filter(function (task) {

        if (currentFilter === "completed") {
            return task.completed;
        }

        if (currentFilter === "pending") {
            return !task.completed;
        }

        return true;

    });


    filteredTasks.forEach(function (task) {

        const taskItem = document.createElement("div");

        taskItem.className = "task-item";

        if (task.completed) {
            taskItem.classList.add("completed");
        }


        // Task text

        const taskText = document.createElement("span");

        taskText.textContent = task.text;


        // Complete button

        const completeBtn = document.createElement("button");

        completeBtn.className = "complete-btn";

        completeBtn.textContent = task.completed
            ? "Undo"
            : "Complete";


        // Edit button

        const editBtn = document.createElement("button");

        editBtn.className = "edit-btn";

        editBtn.textContent = "Edit";


        // Delete button

        const deleteBtn = document.createElement("button");

        deleteBtn.className = "delete-btn";

        deleteBtn.textContent = "Delete";


        // Button actions

        completeBtn.addEventListener("click", function () {
            toggleTask(task.id);
        });

        editBtn.addEventListener("click", function () {
            editTask(task.id);
        });

        deleteBtn.addEventListener("click", function () {
            deleteTask(task.id);
        });


        // Add elements to task item

        taskItem.appendChild(taskText);
        taskItem.appendChild(completeBtn);
        taskItem.appendChild(editBtn);
        taskItem.appendChild(deleteBtn);

        taskList.appendChild(taskItem);

    });


    // Empty message

    if (filteredTasks.length === 0) {

        emptyMessage.style.display = "block";

    } else {

        emptyMessage.style.display = "none";

    }


    updateStatistics();

}


// 6. COMPLETE OR UNDO A TASK

function toggleTask(id) {

    tasks = tasks.map(function (task) {

        if (task.id === id) {
            return {
                ...task,
                completed: !task.completed
            };
        }

        return task;

    });

    saveTasks();

    displayTasks();

}


// 7. EDIT A TASK

function editTask(id) {

    const task = tasks.find(function (task) {
        return task.id === id;
    });

    const updatedText = prompt("Edit your task:", task.text);

    if (updatedText === null) {
        return;
    }

    if (updatedText.trim() === "") {
        alert("Task cannot be empty!");
        return;
    }

    task.text = updatedText.trim();

    saveTasks();

    displayTasks();

}


// 8. DELETE A TASK

function deleteTask(id) {

    const confirmDelete = confirm(
        "Are you sure you want to delete this task?"
    );

    if (!confirmDelete) {
        return;
    }

    tasks = tasks.filter(function (task) {
        return task.id !== id;
    });

    saveTasks();

    displayTasks();

}


// 9. UPDATE TASK STATISTICS

function updateStatistics() {

    const total = tasks.length;

    const completed = tasks.filter(function (task) {
        return task.completed;
    }).length;

    const pending = total - completed;

    totalCount.textContent = total;

    completedCount.textContent = completed;

    pendingCount.textContent = pending;

}


// 10. FILTER TASKS

filterButtons.forEach(function (button) {

    button.addEventListener("click", function () {

        currentFilter = button.dataset.filter;

        filterButtons.forEach(function (btn) {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        displayTasks();

    });

});


// 11. ADD TASK BUTTON EVENT

addTaskBtn.addEventListener("click", addTask);


// 12. ADD TASK USING ENTER KEY

taskInput.addEventListener("keydown", function (event) {

    if (event.key === "Enter") {
        addTask();
    }

});


// 13. LOAD SAVED TASKS WHEN PAGE OPENS

displayTasks();
