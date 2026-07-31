// --- 1. FIREBASE CONFIGURATION & INITIALIZATION ---
const firebaseConfig = {
    apiKey: "AIzaSyBZh9AbR6EhhrYIUtr6SZoNo_5PIbvtWro",
    authDomain: "nnpc-project-tracker.firebaseapp.com",
    projectId: "nnpc-project-tracker",
    storageBucket: "nnpc-project-tracker.firebasestorage.app",
    messagingSenderId: "264257756103",
    appId: "1:264257756103:web:5fa6c0ff5d5468d63ed7e2"
};

if (typeof firebase !== "undefined" && !firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();

// --- 2. GLOBAL STATE ---
let projects = [];
let employees = [];
let tasks = [];
let temporaryProjectBuffer = null;

const nnpcMap = {
    "IT": ["IT Support", "Application", "Infrastructure", "Network"]
};

let currentAppRole = localStorage.getItem('currentAppRole') || 'staff';
let loggedInUserId = localStorage.getItem('loggedInUserId') || '';

// SECURITY GATEWAY FILTER
function enforceSecurityGate() {
    if (!loggedInUserId || !currentAppRole) {
        window.location.replace("index.html");
        return false;
    }
    return true;
}

enforceSecurityGate();

window.addEventListener('pageshow', function (event) {
    if (event.persisted || (window.performance && window.performance.navigation.type === 2)) {
        currentAppRole = localStorage.getItem('currentAppRole') || 'staff';
        loggedInUserId = localStorage.getItem('loggedInUserId') || '';
        if (enforceSecurityGate()) {
            refreshAllViews(true);
        }
    }
});

// --- 3. USER GREETING & AUTH HELPERS ---

function updateUserGreeting() {
    const ADMIN_ID = "15678";
    let displayName = "User";

    if (String(loggedInUserId).trim() === ADMIN_ID) {
        displayName = "Administrator";
    } else {
        const staffMember = employees.find(e => 
            String(e.idNum).trim() === String(loggedInUserId).trim() || 
            String(e.id).trim() === String(loggedInUserId).trim()
        );

        if (staffMember && staffMember.name) {
            displayName = staffMember.name.toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
        }
    }

    const greeting = document.getElementById('user-greeting');
    if (greeting) greeting.innerText = `Welcome, ${displayName}`;
}

// --- 4. REAL-TIME FIREBASE LISTENERS ---

function listenToEmployees() {
    db.collection("employees").onSnapshot((snapshot) => {
        employees = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        console.log("Employees synced from Cloud:", employees);
        
        // Sync to localStorage for index/sign-in page validation
        localStorage.setItem('n_staff', JSON.stringify(employees));
        
        
        updateUserGreeting();
        refreshAllViews(true);
    }, err => console.error("Error syncing employees:", err));
}

function listenToProjects() {
    db.collection("projects").onSnapshot((snapshot) => {
        projects = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        console.log("Projects synced from Cloud:", projects);
        localStorage.setItem('n_projects', JSON.stringify(projects));
        refreshAllViews(true);
        evaluateProjectStatuses();
    }, err => console.error("Error syncing projects:", err));
}

function listenToTasks() {
    db.collection("tasks").onSnapshot((snapshot) => {
        tasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        console.log("Tasks synced from Cloud:", tasks);
        localStorage.setItem('n_tasks', JSON.stringify(tasks));
        refreshAllViews(true);
    }, err => console.error("Error syncing tasks:", err));
}

// --- 5. FIREBASE CRUD ACTIONS ---

// Onboard Employee
function createEmployeeInFirebase(newEmpData) {
    showLoader();
    db.collection("employees").add({
        idNum: String(newEmpData.idNum || "").trim(),
        name: String(newEmpData.name || "").trim(),
        email: String(newEmpData.email || "").trim(),
        role: String(newEmpData.role || "staff").trim(),
        div: String(newEmpData.div || "").trim(),
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => {
        hideLoader();
        alert(`Employee ${newEmpData.name} onboarded successfully! Staff ID: ${newEmpData.idNum} can now log in.`);
    }).catch(err => {
        hideLoader();
        alert("Failed to onboard employee: " + err.message);
    });
}

// Update Employee
function updateEmployeeInFirebase(docId, updatedEmpData) {
    showLoader();
    db.collection("employees").doc(docId).update({
        name: String(updatedEmpData.name || "").trim(),
        idNum: String(updatedEmpData.idNum || "").trim(),
        email: String(updatedEmpData.email || "").trim(),
        role: String(updatedEmpData.role || "").trim(),
        div: String(updatedEmpData.div || "").trim()
    }).then(() => {
        hideLoader();
        cancelEmployeeEdit();
        alert("Employee record updated successfully!");
    }).catch(err => {
        hideLoader();
        alert("Failed to update employee: " + err.message);
    });
}

// Delete Employee
function deleteEmployeeFromFirebase(docId) {
    if (!confirm("Are you sure you want to remove this staff record?")) return;
    showLoader();
    db.collection("employees").doc(docId).delete().then(() => {
        hideLoader();
        alert("Employee removed successfully.");
    }).catch(err => {
        hideLoader();
        alert("Error removing employee: " + err.message);
    });
}

function deleteDocuments(projId, index){
    if(!confirm("Are you sure you want to delete this document?")) return;
    
    const proj = projects.find(p => String(p.id) === String(projId));
    if (!proj || !proj.sharepointDocs) return;

    showLoader();
    const updatedDocs = [...proj.sharepointDocs];
    updatedDocs.splice(index, 1);

    db.collection("projects").doc(projId).update({
        sharepointDocs: updatedDocs
    }).then(() => {
        hideLoader();

        proj.sharepointDocs = updatedDocs;
        showProjectProfileView(projId);
    }).catch(err => {
        hideLoader();
        alert("Failed to delete link: " + err.message);
    });

}
// Commit Project
function commitProjectToFirebase(projData) {
    showLoader();
    db.collection("projects").add({
        name: String(projData.name || "Untitled Project"),
        budget: Number(projData.budget) || 0,
        status: String(projData.status || "Planned"),
        start: String(projData.start || ""),
        end: String(projData.end || ""),
        managerId: String(projData.managerId || ""),
        submittedby: String(projData.submittedby || ""),
        reforecast: "",
        reforecastHistory: [],
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    })
    .then((docRef) => {
        hideLoader();
        alert(projData.status === 'Pending Review' ? 
            "Project submitted for manager review!" : 
            `Project successfully initialized!\nDocument ID: ${docRef.id}`);
        
        const projForm = document.getElementById('projForm');
        if (projForm) projForm.reset();
        temporaryProjectBuffer = null;
    })
    .catch((err) => {
        hideLoader();
        alert("Database Error: " + err.message);
    });
}

// Approve Project
function Approve(projId) {
    if (!confirm("Approve and initialize this project into the registry?")) return;
    showLoader();
    db.collection("projects").doc(projId).update({
        status: 'Planned'
    }).then(() => {
        hideLoader();
        alert("Project approved!");
    }).catch(err => {
        hideLoader();
        alert("Approval failed: " + err.message);
    });
}

// Finalize Project (Guarded by task status check)
function finalizeProjectInFirebase(projId) {
    const currentTasks = tasks.filter(t => String(t.projId) === String(projId));
    const completedTasks = currentTasks.filter(t => t.status === 'Done').length;

    if (completedTasks !== currentTasks.length || currentTasks.length === 0) {
        alert(' You have outstanding tasks that need to be marked as "Done" before completing this project.');
        return;
    }

    if (!confirm("Are you sure you want to sign off on this project?")) return;

    showLoader();
    db.collection("projects").doc(projId).update({
        status: 'Completed'
    }).then(() => {
        hideLoader();
        alert("Project certified completely finalized!");
        showProjectProfileView(projId);
    }).catch(err => {
        hideLoader();
        alert("Error finalizing project: " + err.message);
    });
}

// Create Task
function createTaskInFirebase(taskData) {
    showLoader();
    db.collection("tasks").add({
        projId: String(taskData.projId || ""),
        name: String(taskData.name || ""),
        empId: String(taskData.empId || ""),
        deadline: String(taskData.deadline || ""),
        status: 'Pending',
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => {
        hideLoader();
        alert("Task assigned successfully!");
    }).catch(err => {
        hideLoader();
        alert("Failed to assign task: " + err.message);
    });
}

// Update Task
function updateTaskInFirebase(taskId, updatedTaskData) {
    showLoader();
    db.collection("tasks").doc(taskId).update({
        name: String(updatedTaskData.name || "").trim(),
        empId: String(updatedTaskData.empId || "").trim(),
        deadline: String(updatedTaskData.deadline || "").trim()
    }).then(() => {
        hideLoader();
        cancelTaskEdit();
        alert("Task updated successfully!");
    }).catch(err => {
        hideLoader();
        alert("Failed to update task: " + err.message);
    });
}

// Toggle Task Progress State
function toggleTaskProgress(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    const parentProj = projects.find(p => String(p.id) === String(task.projId));
    const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId));

    const isAdmin = (currentAppRole === 'admin');
    const isAssignedWorker = (activeStaffMember && (String(task.empId) === String(activeStaffMember.id) || String(task.empId) === String(activeStaffMember.idNum)));
    const isProjectManagerOverseeing = (parentProj && String(parentProj.managerId) === String(loggedInUserId));

    if (isAdmin || isAssignedWorker || isProjectManagerOverseeing) {
        const newStatus = (task.status === 'Done') ? 'Pending' : 'Done';
        db.collection("tasks").doc(taskId).update({
            status: newStatus
        }).catch(err => alert("Could not update task status: " + err.message));
    } else {
        alert("Access Denied: You are not authorized to update task states for this tracking pipeline.");
    }
}

// Remove Entity
function removeEntity(type, docId) {
    if (!confirm("Permanently delete this entry?")) return;
    showLoader();
    let col = type === 'p' ? 'projects' : (type === 't' ? 'tasks' : 'employees');
    db.collection(col).doc(docId).delete().then(() => {
        hideLoader();
    }).catch(err => {
        hideLoader();
        alert("Error deleting: " + err.message);
    });
}


function evaluateProjectStatuses() {
    const today = new Date().toISOString().split('T')[0];

    projects.forEach(proj => {
        if (proj.status === 'Planned' && proj.start && today >= proj.start) {
            db.collection("projects").doc(proj.id).update({
                status: 'In Progress'
            }).then(() => {
                console.log(`Project "${proj.name}" auto-updated to In Progress.`);
            }).catch(err => console.error("Error auto-updating project status:", err));
        }
    });
}

// --- 6. MODALS & EDIT HANDLERS ---

// Employee Editing
function startEmployeeEdit(id) {
    const emp = employees.find(x => String(x.id) === String(id) || String(x.idNum) === String(id));
    if (!emp) return;

    document.getElementById('editEmpId').value = emp.id;
    document.getElementById('editEMName').value = emp.name;
    document.getElementById('editEMIdNum').value = emp.idNum;
    document.getElementById('editEMMail').value = emp.email || "";
    document.getElementById('editEMRole').value = emp.role;
    document.getElementById('editEMDiv').value = emp.div || "IT Support";

    const modal = document.getElementById('editEmpModal');
    if (modal) modal.style.display = 'flex';
}

function cancelEmployeeEdit() {
    const form = document.getElementById('editEmpForm');
    if (form) form.reset();
    const modal = document.getElementById('editEmpModal');
    if (modal) modal.style.display = 'none';
}

// Task Editing
function startTaskEdit(id) {
    const task = tasks.find(x => String(x.id) === String(id));
    if (!task) return;

    document.getElementById('editTaskId').value = task.id;
    document.getElementById('editTName').value = task.name;
    document.getElementById('editTDeadline').value = task.deadline;

    const editTEmpId = document.getElementById('editTEmpId');
    if (editTEmpId) {
        editTEmpId.innerHTML = '';
        employees.forEach(e => {
            editTEmpId.innerHTML += `<option value="${e.id}">${e.name} (${e.role})</option>`;
        });
        editTEmpId.value = task.empId;
    }

    const modal = document.getElementById('editTaskModal');
    if (modal) modal.style.display = 'flex';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelTaskEdit() {
    const form = document.getElementById('editTaskForm');
    if (form) form.reset();
    const modal = document.getElementById('editTaskModal');
    if (modal) modal.style.display = 'none';
}

// --- 7. PROJECT PROFILE & REFORECASTING HUB ---

function showProjectProfileView(projId) {
    const proj = projects.find(p => String(p.id) === String(projId));
    if (!proj) return;

    const projTasks = tasks.filter(t => String(t.projId) === String(projId));
    const assignedEmpIds = [...new Set(projTasks.map(t => String(t.empId)))];
    const projEmployees = employees.filter(e => assignedEmpIds.includes(String(e.id)) || assignedEmpIds.includes(String(e.idNum)));

    const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId));
    const isStaffAssigned = activeStaffMember && (assignedEmpIds.includes(String(activeStaffMember.id)) || assignedEmpIds.includes(String(activeStaffMember.idNum)));
    const managerName = employees.find(e => String(e.idNum) === String(proj.managerId))?.name || "Unassigned";

    const reforecastHistory = proj.reforecastHistory || [];
    const sharepointDocs = proj.sharepointDocs || [];
    const wasHistoricalManager = reforecastHistory.some(h => String(h.managerId) === String(loggedInUserId));

    if (currentAppRole === 'pm' && String(proj.managerId) !== String(loggedInUserId) && !wasHistoricalManager) {
        alert("Access Denied: You are not authorized to view this asset data file.");
        return;
    } else if (currentAppRole === 'staff' && !isStaffAssigned) {
        alert("Access Denied: You are not assigned to any tasks within this project.");
        return;
    }

   let badgeClass = 'badge-pending';
        if (proj.status === 'Completed') {
            badgeClass = 'badge-done';
        } else if (proj.status === 'Planned') {
            badgeClass = 'badge-planned';
        }  else if (proj.status === 'In Progress'){
            badgeClass = 'badge-progress'
        }

    const container = document.getElementById('tab-projects');
    if (!container) return;

    container.innerHTML = `
        <div style="margin-bottom: 20px;">
            <button onclick="restoreProjectInventoryLayout()" class="btn" style="background: var(--nnpc-green); color: white; cursor:pointer; padding: 10px 20px; border-radius:6px;">
                ← Back to Project Inventory
            </button>
        </div>

        <div class="card" style="background: white; padding: 35px; border-radius: 16px; border-top: 6px solid var(--nnpc-green);">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 15px; margin-bottom: 25px;">
                <div>
                    <h1 style="color: var(--nnpc-green); margin: 0; font-size: 28px;">${proj.name.toUpperCase()}</h1>
                    <div style="margin-top: 8px; background: #eef7f2; color: var(--nnpc-green); padding: 6px 12px; border-radius: 20px; font-size: 13px; font-weight: bold;">
                        Project Manager: ${managerName.toUpperCase()}
                    </div>
                </div>
                <div>
                    <span class="badge ${badgeClass}">${proj.status}</span>
                </div>
            </div>

            <hr style="border: 0; border-top: 1px solid #eee; margin-bottom: 30px;">

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; align-items: start;">
                <!-- LEFT PANEL -->
                <div style="display: flex; flex-direction: column; gap: 25px;">
                    <div>
                        <h3>Project Metrics</h3>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div style="background: #fafafa; padding: 15px; border-radius: 8px;">
                                <small style="color: #888; font-weight: 600;">Financial Allocation</small>
                                <p style="margin: 5px 0 0 0; font-size: 18px; font-weight: bold;">$${Number(proj.budget).toLocaleString()}</p>
                            </div>
                            <div style="background: #fafafa; padding: 15px; border-radius: 8px;">
                                <small style="color: #888; font-weight: 600;">Timeline Boundaries</small>
                                <p style="margin: 5px 0 0 0; font-size: 13px; font-weight: bold;">${proj.start}<br>to ${proj.end}</p>
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3>Assigned Personnel</h3>
                        <div style="background: #fafafa; padding: 15px; border-radius: 8px; max-height: 200px; overflow-y: auto;">
                            <ul style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px;">
                                ${projEmployees.length ? projEmployees.map(e => `
                                    <li style="background: white; border: 1px solid #eaeaea; padding: 10px; border-radius: 6px; display: flex; justify-content: space-between;">
                                        <strong style="font-size:15px">${e.name}</strong>
                                        <small>${e.role}</small>
                                    </li>
                                `).join('') : `<li style="color: #888; font-style: italic; font-size:15px;">No staff assigned.</li>`}
                            </ul>
                        </div>
                    </div>
                    

                    <div>
                        <h5>Project Documents</h5>
                        <form id="sharepointUploadForm" style="display: flex; flex-direction: column; gap: 8px; background: "#fafafa"; border:1px solid #eaeaea;>
                           <div>
                                <label> Document </label>
                                <input type="text" id="spDocTitle" placeholder="Document Title" required style="width: 100%; padding: 8px; box-sizing: border-box; border: 1px solid #ccc; border-radius: 4px;">
                           </div>
                           <div>
                                <label> Document File </label>
                                <input type="url" id="spDocUrl" placeholder="Document Link" required style="flex: 1; padding: 8px; box-sizing: border-box; border: 1px solid #ccc; border-radius: 4px; margin-bottom:10px;">
                           </div> 
                           <button type="submit" class="btn" style="background: var(--nnpc-green); color: white; padding: 8px 20px; cursor: pointer; white-space: nowrap; margin:0 auto">
                                Upload Link
                            </button>
                            
                        </form>

                        <div style="padding: 15px; border-radius: 8px; border: 1px solid #eaeaea; margin: 15px 0px; max-height: 200px; overflow-y: auto;">
                         ${sharepointDocs.length ? `
                        <table style="width: 100%; border-collapse: collapse; text-align: left; ">
                            <thead style="gap:10px;"> 
                                    <tr style="border-bottom: 1px solid #ddd;">
                                        <th style="padding: 5px; font-size:14px; font-weight: 500; width:45%; background:none;"> Document Name </th>
                                        <th style="padding: 5px; font-size:14px; font-weight:500; width:45%; background:none;"> Uploaded By </th>
                                        <th style="width:10%; background:none;"></th>
                                    </tr>
                            </thead>

                            <tbody>
                                 ${sharepointDocs.map((doc, index) => `
                                    <tr style="border-bottom: 1px solid #eee;">
                                        <td style= "padding:14px 8px;">
                                            
                                                <a href="${doc.url}" target="_blank"  style= "overflow:hidden; font-weight: bold;  font-size: 13px; overflow: hidden; color:black; text-overflow: ellipsis; white-space: nowrap; max-width: 80%; text-decoration: none;">
                                                    ${doc.title || doc.url}
                                                </a>             
                                            
                                        </td>
                                       
                                        <td style = "padding: 14px 8px; text-align:left;>                                           
                                          <p style="font-size: 14px; padding:0; ">${doc.uploadedBy || ''} </p>                                           
                                        </td>

                                        <td>                                             
                                                <button onclick="deleteDocuments('${proj.id}' , ${index})" style=" background:none; border:none; cursor:pointer;">
                                                <img src="delete_24dp_EA3323_FILL0_wght400_GRAD0_opsz24.png" alt=""></button>                                           
                                        </td>
                                    </tr>
                                        
                                        
                                        
                                    
                                    `).join('')}
                            </tbody>
                        </table>
                            ` : `<p style="color: #888; font-style: italic; font-size: 13px; margin: 0;">No SharePoint document links uploaded yet.</p>`}
                        </div>
                    </div>
                </div>             

                <!-- RIGHT PANEL: REFORECAST HUB -->
                <div style="display: flex; flex-direction: column; gap: 25px;">
                    <div>
                        <h4>Project Deliverables</h4>
                        <div style="background: #fafafa; padding: 15px; border-radius: 8px; max-height: 160px; overflow-y: auto; margin-bottom: 20px;">
                            <ul style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px;">
                                ${projTasks.length ? projTasks.map(t => `
                                    <li style="background: white; border: 1px solid #eaeaea; padding: 10px; border-radius: 6px; display: flex; justify-content: space-between; text-transform: capitalize; ">
                                        <span style =" text-transform : capitalize; " >${t.name} </span> 
                                        <span class="badge ${t.status === 'Done' ? 'badge-done' : 'badge-pending'}">${t.status}</span>
                                    </li>
                                `).join('') : `<li style="color: #888; font-style: italic; font-size:15px;">No tasks logged.</li>`}
                            </ul>
                        </div>

                        <h4>Project Reforecast Log</h4>
                        <div style="background: #fafafa; border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px; max-height: 250px; overflow-y: auto; margin-bottom: 20px;">
                            ${reforecastHistory.length ? reforecastHistory.map(h => `
                                <div style="background: white; padding: 12px; border-radius: 6px; border-left: 3px solid var(--nnpc-green); margin-bottom: 10px; display:flex; flex-direction:column;">
                                    <h5 style ="margin-bottom:10px;">${h.title}</h5>
                                    <p style=" font-size: 14px; align-self: flex-start; text-transform: uppercase;">${h.reason}</p>
                                    <small style="color: #999; font-size:17px; ">Logged at ${h.timestamp}</small>
                                </div>
                            `).join('') : `<div style="color: #999; font-style: italic; text-align: center; font-size:15px;">No reforecast entries logged yet.</div>`}
                        </div>

                        ${currentAppRole === 'admin' || loggedInUserId === proj.managerId ? `
                            <form id="detailsReforecastForm" style="display: flex; flex-direction: column; gap: 12px; background: #fff; padding: 15px; border: 1px solid #eaeaea; border-radius: 8px;">
                                <div>
                                    <label style="font-size: 11px; font-weight: 700; color: #666;">REFORECAST HEADING</label>
                                    <input type="text" id="ref-title-input" placeholder="e.g. Adjusted Budget Allocation" required style="width:100%; padding:8px; box-sizing:border-box;">
                                </div>
                                <div>
                                    <label style="font-size: 11px; font-weight: 700; color: #666;">REASON FOR REFORECAST</label>
                                    <textarea id="ref-reason-input" rows="2" placeholder="Input adjustment details..." required style="width:100%; padding:8px; box-sizing:border-box;"></textarea>
                                </div>
                                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                                    <div>
                                        <label style="font-size: 11px; font-weight: 600;">New Budget ($)</label>
                                        <input type="number" id="new-budget" value="${proj.budget}" required style="width:100%; padding:8px; box-sizing:border-box;">
                                    </div>
                                    <div>
                                        <label style="font-size: 11px; font-weight: 600;">New Deadline</label>
                                        <input type="date" id="new-end" value="${proj.end}" required style="width:100%; padding:8px; box-sizing:border-box;">
                                    </div>
                                </div>
                                <button type="submit" class="btn btn-main" style="background: var(--nnpc-green); color: white; padding: 10px;">
                                    Commit Reforecast Entry to Cloud
                                </button>
                            </form>
                        ` : ''}
                    </div>
                </div>
            </div>

            <!-- Lifecycle Controls (Restored for PM and Admin) -->
            ${currentAppRole === 'admin' || String(proj.managerId) === String(loggedInUserId) ? `
                <div style="margin-top: 30px; background: #fafafa; padding: 20px; border-radius: 8px; border: 1px solid #eaeaea;">
                    <h3 style="margin-top: 0;">Lifecycle Controls</h3>
                    <div style="display: flex; gap: 15px; flex-wrap: wrap;">
                        ${proj.status === 'Completed' ? `
    <button class="btn" disabled style="background: #888888; color: #fff; flex: 1; min-width: 180px; padding: 12px; cursor: not-allowed; opacity: 0.8;">
     Project Completed
    </button>
` : `
    <button class="btn" onclick="finalizeProjectInFirebase('${proj.id}')" style="background: var(--nnpc-green); color: white; flex: 1; min-width: 180px; padding: 12px; cursor:pointer;">
        Complete Project
    </button>
`}
                        <button class="btn" onclick="printProjectProfile('${proj.id}', '${proj.status}')" style="background: #333; color: white; flex: 1; min-width: 180px; padding: 12px; cursor:pointer;">Print Project Record</button>
                    </div>
                </div>
            ` : ''}
        </div>
    `;

    document.getElementById('sharepointUploadForm')?.addEventListener('submit', function(e) {
        e.preventDefault();
        showLoader();

        const title = document.getElementById('spDocTitle').value.trim();
        const url = document.getElementById('spDocUrl').value.trim();
        const uploader = activeStaffMember ? activeStaffMember.name : "Staff";

        const newDoc = { title, url, uploadedBy: uploader };
        const updatedDocs = proj.sharepointDocs || [];
        updatedDocs.push(newDoc);

        db.collection("projects").doc(projId).update({
            sharepointDocs: updatedDocs
        }).then(() => {
            hideLoader();
            showProjectProfileView(projId);
        }).catch(err => {
            hideLoader();
            alert("Error adding link: " + err.message);
        });
    });

    document.getElementById('detailsReforecastForm')?.addEventListener('submit', function (e) {
        e.preventDefault();
        showLoader();

        const dateObj = new Date();
        const stamp = dateObj.toLocaleDateString() + ' @ ' + dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        const updatedBudget = Number(document.getElementById('new-budget').value);
        const updatedEnd = document.getElementById('new-end').value;

        const newHistoryEntry = {
            title: document.getElementById('ref-title-input').value.trim(),
            reason: document.getElementById('ref-reason-input').value.trim(),
            timestamp: stamp,
            managerId: loggedInUserId
        };

        const existingHistory = proj.reforecastHistory || [];
        existingHistory.push(newHistoryEntry);

        db.collection("projects").doc(projId).update({
            budget: updatedBudget,
            end: updatedEnd,
            reforecastHistory: existingHistory
        }).then(() => {
            hideLoader();
            alert("Reforecast log recorded and saved to Cloud Firestore!");
            showProjectProfileView(projId);
        }).catch(err => {
            hideLoader();
            alert("Error saving reforecast: " + err.message);
        });
    });
}

function restoreProjectInventoryLayout() {
    const container = document.getElementById('tab-projects');
    if (!container) return;

    container.innerHTML = `
        <div class="card" id="projectFormContainerCard">
            <h2 id="projFormTitle">Initiate New Project</h2>
            <form id="projForm">
                <input type="hidden" id="editId">
                <div class="grid-form">
                    <div class="form-group full-width">
                        <label>Full Project Title</label>
                        <input type="text" id="pName" placeholder="e.g., Port Harcourt Refinery Modernization" required>
                    </div>
                    <div class="form-group">
                        <label>Budget (USD)</label>
                        <input type="number" id="pBudget" required>
                    </div>
                    <div class="form-group">
                        <label>Assigned Project Manager</label>
                        <select id="pManagerId" required>
                            <option value="">-- Assign PM --</option>
                        </select>
                    </div>
                    <div class="grid-form" style="grid-column: span 2; display: grid; grid-template-columns: 1fr 1fr; gap: 15px; width: 100%; margin: 0; padding: 0; border: none;">
                        <div class="form-group">
                            <label>Start Date</label>
                            <input type="date" id="pStart" required>
                        </div>
                        <div class="form-group">
                            <label>Deadline</label>
                            <input type="date" id="pEnd" required>
                        </div>
                    </div>
                </div>
                <button type="submit" class="btn btn-main" id="pBtn" style="margin-top: 15px;">Finalize Project Creation</button>
            </form>
        </div>

        <div class="card">
            <h2>Project Inventory</h2>
            <table id="projectTable">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Financials</th>
                        <th>Status</th>
                        <th>Duration</th>
                        <th class="admin-only">Control</th>
                    </tr>
                </thead>
                <tbody id="projectTableBody"></tbody>
            </table>
        </div>
    `;

    refreshAllViews(true);
}

// Print Dossier Guard (requires 'Completed' status)
function printProjectProfile(projId, projectStatus) {
    if (projectStatus !== 'Completed') {
        alert("You cannot print this project dossier until project completion.");
        return;
    }
    
    const proj = projects.find(p => String(p.id) === String(projId));
    if (!proj) {
        alert("Project record not found.");
        return;
    }

    showLoader();
    const projectTasks = tasks.filter(t => String(t.projId) === String(proj.id));
    const completedTasksCount = projectTasks.filter(t => t.status === 'Done').length;
    const distinctWorkers = [...new Set(projectTasks.map(t => String(t.empId)))].filter(id => id && id !== "undefined");
    
    const formatted = { year: 'numeric', month: 'long', day: 'numeric' };
    const formattedStart = proj.start ? new Date(proj.start + 'T00:00:00').toLocaleDateString('en-NG', formatted) : 'N/A';
    const formattedEnd = proj.end ? new Date(proj.end + 'T00:00:00').toLocaleDateString('en-NG', formatted) : 'N/A';

    const teamMemberNames = distinctWorkers.map(id => {
        const workerRecord = employees.find(e => String(e.id) === String(id) || String(e.idNum) === String(id));
        return workerRecord ? workerRecord.name : null;
    }).filter(name => name !== null);

    const teamlist = teamMemberNames.length > 0 ? teamMemberNames.join(', ') : "no personnel";
    const pmRecord = employees.find(e => String(e.idNum) === String(proj.managerId));

    const certPayload = {
        id: proj.id,
        name: proj.name,
        start: proj.start,
        end: proj.end,
        managerName: pmRecord ? pmRecord.name : "Unassigned Manager",
        dateToday: new Date().toLocaleDateString('en-NG', formatted),
        durationText: `${formattedStart} to ${formattedEnd}`,
        totalTeamCount: teamlist,
        totalTasks: projectTasks.length,
        completedTasks: completedTasksCount
    };

    // Save payload to LocalStorage synchronously
    const payloadString = JSON.stringify(certPayload);
    localStorage.setItem('n_temp_cert_data', payloadString);

    hideLoader();

    // Direct window.open with URL payload fallback (prevents pop-up blocking)
    const encodedData = encodeURIComponent(payloadString);
    const certWindow = window.open(`certificate.html?data=${encodedData}`, "_blank", "width=900,height=1000,scrollbars=yes");

    if (!certWindow) {
        alert("Pop-up blocked! Please allow pop-ups for this site to view the project certificate.");
    }
}

// --- 8. INITIALIZATION & FORM BINDINGS ---

document.addEventListener("DOMContentLoaded", () => {
    if (enforceSecurityGate() === false) return;

    listenToEmployees();
    listenToProjects();
    listenToTasks();

    // Onboard Employee Form
    const empForm = document.getElementById('empForm');
    if (empForm) {
        empForm.addEventListener('submit', function (e) {
            e.preventDefault();
            createEmployeeInFirebase({
                name: document.getElementById('eName').value.trim(),
                idNum: document.getElementById('eIdNum').value.trim(),
                role: document.getElementById('eRole').value.trim(),
                email: document.getElementById('eMail').value.trim(),
                div: document.getElementById('eDiv').value
            });
            this.reset();
        });
    }

    // Edit Employee Form
    const editEmpForm = document.getElementById('editEmpForm');
    if (editEmpForm) {
        editEmpForm.addEventListener('submit', function (e) {
            e.preventDefault();
            const docId = document.getElementById('editEmpId').value;
            updateEmployeeInFirebase(docId, {
                name: document.getElementById('editEMName').value,
                idNum: document.getElementById('editEMIdNum').value,
                email: document.getElementById('editEMMail').value,
                role: document.getElementById('editEMRole').value,
                div: document.getElementById('editEMDiv').value
            });
        });
    }

    // Assign Task Form
    const taskForm = document.getElementById('taskForm');
    if (taskForm) {
        taskForm.addEventListener('submit', function (e) {
            e.preventDefault();
            createTaskInFirebase({
                projId: document.getElementById('tProjId').value,
                name: document.getElementById('tName').value.trim(),
                empId: document.getElementById('tEmpId').value,
                deadline: document.getElementById('tDeadline').value
            });
            this.reset();
        });
    }

    // Edit Task Form
    const editTaskForm = document.getElementById('editTaskForm');
    if (editTaskForm) {
        editTaskForm.addEventListener('submit', function (e) {
            e.preventDefault();
            const taskId = document.getElementById('editTaskId').value;
            updateTaskInFirebase(taskId, {
                name: document.getElementById('editTName').value,
                empId: document.getElementById('editTEmpId').value,
                deadline: document.getElementById('editTDeadline').value
            });
        });
    }

    // Project Staging Form
    document.body.addEventListener('submit', function (e) {
        if (e.target && e.target.id === 'projForm') {
            e.preventDefault();
            const managerSelect = document.getElementById('pManagerId');
            const initialStatus = (currentAppRole === 'staff') ? 'Pending Review' : 'Planned';

            temporaryProjectBuffer = {
                name: document.getElementById('pName').value.trim(),
                budget: Number(document.getElementById('pBudget').value),
                status: initialStatus,
                start: document.getElementById('pStart').value,
                end: document.getElementById('pEnd').value,
                managerId: managerSelect.value,
                managerName: managerSelect.options[managerSelect.selectedIndex]?.text || "Unassigned",
                submittedby: loggedInUserId || "15678"
            };

            const confirmBox = document.getElementById('confirmProjectDetails');
            if (confirmBox) {
                confirmBox.innerHTML = `
                    <div><strong>Project Title:</strong> ${temporaryProjectBuffer.name.toUpperCase()}</div>
                    <div><strong>Financial Allocation:</strong> $${temporaryProjectBuffer.budget.toLocaleString()}</div>
                    <div><strong>Workflow Status:</strong> ${temporaryProjectBuffer.status}</div>
                    <div><strong>Assigned Oversight (PM):</strong> ${temporaryProjectBuffer.managerName}</div>
                    <div><strong>Execution Window:</strong> ${temporaryProjectBuffer.start} to ${temporaryProjectBuffer.end}</div>
                `;
            }
            document.getElementById('projectConfirmModal').style.display = 'flex';
        }
    });

    document.getElementById('commitProjectBtn')?.addEventListener('click', function () {
        if (!temporaryProjectBuffer) return;
        document.getElementById('projectConfirmModal').style.display = 'none';
        commitProjectToFirebase(temporaryProjectBuffer);
    });

    updateUserGreeting();

    document.body.className = currentAppRole + '-mode';
    refreshAllViews(true);
});

function closeProjectReview() {
    document.getElementById('projectConfirmModal').style.display = 'none';
    temporaryProjectBuffer = null;
}

function logout() {
    if (!confirm("Are you sure you want to log out?")) return;
    localStorage.removeItem('currentAppRole');
    localStorage.removeItem('loggedInUserId');
    localStorage.removeItem('selectedProjectId');
    window.location.replace("index.html");
}

// --- 9. UI RENDERING & FILTERING ENGINE ---

function switchTab(tabId) {
    document.querySelectorAll('[id^="tab-"]').forEach(t => t.classList.add('hidden'));
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));

    const activeTab = document.getElementById('tab-' + tabId);
    const activeNav = document.getElementById('nav-' + tabId);
    
    if (activeTab) activeTab.classList.remove('hidden');
    if (activeNav) activeNav.classList.add('active');

    if (tabId === 'projects') {
        restoreProjectInventoryLayout();
    } else {
        refreshAllViews(true);
    }
}

function refreshAllViews(isInstant = false) {
const getDisplayType = (el) => {
        if (el.tagName === 'BUTTON' || el.tagName === 'A') return 'inline-block';
        if (el.tagName === 'TH' || el.tagName === 'TD') return 'table-cell';
        return 'block';
    };
    const projControlHeader = document.querySelector('#projectTable thead tr th:last-child');
    if (projControlHeader) {
        if (currentAppRole === 'staff') {
            projControlHeader.style.setProperty('display', 'none', 'important');
        } else {
            projControlHeader.style.setProperty('display', 'table-cell', 'important');
        }
    }
   

    if (currentAppRole === 'admin') {
        document.querySelectorAll('.admin-only').forEach(el => el.style.setProperty('display', el.tagName === 'BUTTON' || el.tagName === 'A' ? 'inline-block' : 'block', 'important'));
        document.querySelectorAll('.pm-only').forEach(el => el.style.setProperty('display', el.tagName === 'BUTTON' || el.tagName === 'A' ? 'inline-block' : 'block', 'important'));
        document.querySelectorAll('.management-tier').forEach(el => el.style.setProperty('display', 'block', 'important'));
    }
    else if (currentAppRole === 'pm') {
        document.querySelectorAll('.admin-only').forEach(el => el.style.setProperty('display', 'none', 'important'));
        document.querySelectorAll('.pm-only').forEach(el => el.style.setProperty('display', el.tagName === 'BUTTON' || el.tagName === 'A' ? 'inline-block' : 'block', 'important'));
        document.querySelectorAll('.management-tier').forEach(el => el.style.setProperty('display', 'block', 'important'));
    }
    else if (currentAppRole === 'staff') {
        document.querySelectorAll('.admin-only').forEach(el => el.style.setProperty('display', 'none', 'important'));
        document.querySelectorAll('.pm-only').forEach(el => el.style.setProperty('display', 'none', 'important'));
        document.querySelectorAll('.management-tier').forEach(el => el.style.setProperty('display', 'none', 'important'));
    }

    renderDashboard();
    renderProjectList();
    renderTaskList();
    renderPersonnelList();
    refreshSelectors();
}

function renderDashboard() {
    let filteredProjects = projects;

    const statsRow = document.getElementById('statsRow');
    const personalHubCard = document.getElementById('personalHubCard');
    const teamDeadlinesCard = document.getElementById('teamDeadlinesCard');
    const pendingCard = document.getElementById('pendingApprovalsCard');
    const pendingList = document.getElementById('pendingReviewList');

    // 1. Personal Hub Visibility (Admin = hidden, PM/Staff = visible)
    if (personalHubCard) {
        personalHubCard.style.setProperty('display', (currentAppRole === 'admin') ? 'none' : 'block', 'important');
    }

    // 2. Team Deadlines Visibility (Admin & PM = visible, Staff = hidden)
    if (teamDeadlinesCard) {
        const showDeadlines = (currentAppRole === 'admin' || currentAppRole === 'pm');
        teamDeadlinesCard.style.setProperty('display', showDeadlines ? 'block' : 'none', 'important');

        const gridParent = teamDeadlinesCard.parentElement;
        if (gridParent) {
            gridParent.style.gridTemplateColumns = showDeadlines ? "2fr 1fr" : "1fr";
        }
    }


    // 3. Dynamic Review Queue Card displaying Creator Name
    if (pendingCard && pendingList) {
        let reviewQueue = [];
        if (currentAppRole === 'admin') {
            reviewQueue = projects.filter(p => p.status === 'Pending Review');
        } else if (currentAppRole === 'pm') {
            reviewQueue = projects.filter(p => p.status === 'Pending Review' && String(p.managerId) === String(loggedInUserId));
        } else if (currentAppRole === 'staff') {
            reviewQueue = projects.filter(p => p.status === 'Pending Review' && String(p.submittedby) === String(loggedInUserId));
        }

        if (reviewQueue.length > 0) {
            pendingCard.style.display = 'block';
            pendingList.innerHTML = reviewQueue.map(p => {
                const originator = employees.find(e => 
                    String(e.idNum).trim() === String(p.submittedby).trim() || 
                    String(e.id).trim() === String(p.submittedby).trim()
                );
                const assignedPM = employees.find(e => String(e.idNum).trim() === String(p.managerId).trim())?.name || "Unassigned";
                const submitterName = originator ? originator.name : `Staff ID: ${p.submittedby || 'Unknown'}`;

                let controls = `<small style="color: #443f37; font-weight: 600; font-style: italic;">Awaiting Manager Action</small>`;

                if (currentAppRole === 'admin' || String(p.managerId) === String(loggedInUserId)) {
                    controls = `
                        <div style="display: flex; gap: 8px;">
                            <button class="btn" style="background: var(--nnpc-green); color: white; cursor:pointer;" onclick="Approve('${p.id}')">Approve & Publish</button>
                            <button class="btn btn-delete" onclick="removeEntity('p', '${p.id}')">Deny</button>
                        </div>
                    `;
                } else if (currentAppRole === 'staff') {
                    controls = `<small style="color: #666; font-style: italic;">Submitted by you — Pending verification</small>`;
                }

                return `
                    <div style="display: flex; justify-content: space-between; align-items: center; background: white; padding: 15px; border-radius: 8px; border: 1px solid #ebdcb9; margin-bottom: 10px; flex-wrap: wrap; gap: 15px;">
                        <div>
                            <h4 style="margin: 0 0 5px 0; color: #1e293b; font-size: 15px;">${p.name.toUpperCase()}</h4>
                            <small style="color: #666;">
                                <strong>Budget:</strong> $${Number(p.budget).toLocaleString()} | 
                                <strong>Proposed PM:</strong> ${assignedPM} | 
                                <strong>Submitted By:</strong> <span style="color: #008751; font-weight: bold;">${submitterName}</span>
                            </small>
                        </div>
                        <div>
                            ${controls}
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            pendingCard.style.display = 'none';
        }
    }

    // 4. Role-based Project Filtering for Dashboard metrics
    if (currentAppRole === 'pm') {
        filteredProjects = projects.filter(p => String(p.managerId) === String(loggedInUserId));
    } else if (currentAppRole === 'staff') {
        const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId) || String(e.id) === String(loggedInUserId));
        if (activeStaffMember) {
            const myAssignedProjIds = tasks.filter(t => String(t.empId) === String(activeStaffMember.id) || String(t.empId) === String(activeStaffMember.idNum)).map(t => String(t.projId));
            filteredProjects = projects.filter(p => myAssignedProjIds.includes(String(p.id)));
        } else {
            filteredProjects = [];
        }
    } else if (currentAppRole === 'admin') {
        filteredProjects = projects.filter(p => p.status !== 'Pending Review');
    }

    const totalProjects = filteredProjects.length;
    const totalStaff = employees.length;
    const allowedProjIds = filteredProjects.map(p => String(p.id));
    const filteredTasks = tasks.filter(t => allowedProjIds.includes(String(t.projId)));
    const openTasks = filteredTasks.filter(t => t.status !== 'Done').length;
    const totalBudget = filteredProjects.reduce((sum, p) => sum + Number(p.budget), 0);

    // 5. Stat Cards Injection (Admin = Personnel + Proj + Tasks + Budget; PM = Proj + Tasks + Budget)
    if (statsRow && currentAppRole !== 'staff') {
        if (currentAppRole === 'admin') {
            statsRow.innerHTML = `
                <div class="stat-card"><h4>PERSONNEL</h4><p>${totalStaff}</p></div>
                <div class="stat-card"><h4>PROJECTS</h4><p>${totalProjects}</p></div>
                <div class="stat-card"><h4>OPEN TASKS</h4><p>${openTasks}</p></div>
                <div class="stat-card"><h4>OVERALL BUDGET</h4><p>$${totalBudget.toLocaleString()}</p></div>`;
        } else if (currentAppRole === 'pm') {
            statsRow.innerHTML = `
                <div class="stat-card"><h4>PROJECTS</h4><p>${totalProjects}</p></div>
                <div class="stat-card"><h4>OPEN TASKS</h4><p>${openTasks}</p></div>
                <div class="stat-card"><h4>OVERALL BUDGET</h4><p>$${totalBudget.toLocaleString()}</p></div>`;
        }
    }

    // 6. Infrastructure Progress Table Mapping
    const pBody = document.getElementById('dashProjBody');
    if (pBody) {
        pBody.innerHTML = filteredProjects.length ? filteredProjects.map(p => {
            const pts = tasks.filter(t => String(t.projId) === String(p.id));
            const done = pts.filter(t => t.status === 'Done').length;
            const perc = pts.length > 0 ? Math.round((done / pts.length) * 100) : 0;
            return `
                <tr>
                    <td><strong>${p.name}</strong></td>
                    <td>$${Number(p.budget).toLocaleString()}</td>
                    <td>${done}/${pts.length} Tasks</td>
                    <td><small>${perc}% Complete</small></td>
                </tr>`;
        }).join('') : `<tr><td colspan="4" style="text-align: center; color: #777;">No active projects mapped to your profile.</td></tr>`;
    }

    // 7. Personal Performance Hub Data Engine
    if (currentAppRole !== 'admin') {
        const activeStaff = employees.find(e => String(e.idNum) === String(loggedInUserId) || String(e.id) === String(loggedInUserId));
        if (activeStaff) {
            const myTasks = tasks.filter(t => String(t.empId) === String(activeStaff.id) || String(t.empId) === String(activeStaff.idNum));
            const myDoneTasks = myTasks.filter(t => t.status === 'Done').length;
            const personalRate = myTasks.length > 0 ? Math.round((myDoneTasks / myTasks.length) * 100) : 0;

            const rateEl = document.getElementById('personalCompletionRate');
            if (rateEl) rateEl.innerText = `${personalRate}% (${myDoneTasks}/${myTasks.length} cleared)`;

            const personalDeadlinesList = document.getElementById('personalDeadlinesList');
            if (personalDeadlinesList) {
                const pendingMyTasks = myTasks.filter(t => t.status !== 'Done');
                personalDeadlinesList.innerHTML = pendingMyTasks.length ? pendingMyTasks.map(t => {
                    const pName = projects.find(x => String(x.id) === String(t.projId))?.name || "External Asset";
                    return `
                        <li style="background: #fff; border: 1px solid #ddd; padding: 10px; margin-bottom: 8px; border-radius: 4px; font-size: 13px;">
                            <span style="color: #d9534f; font-weight: bold;">[Due: ${t.deadline}]</span> 
                            <strong>${t.name}</strong> <br>
                            <small style="color: #666;">Pipeline: ${pName}</small>
                        </li>`;
                }).join('') : '<li style="color: #777; font-style: italic; font-size: 13px;"> Pipeline clear! No pending tasks.</li>';
            }
        }
    }

    // 8. Team Deadlines Monitor Engine (Admin & PM only)
    if (currentAppRole === 'admin' || currentAppRole === 'pm') {
        if (teamDeadlinesCard) teamDeadlinesCard.style.display = 'block';

        const teamDeadlinesList = document.getElementById('teamDeadlinesList');
        if (teamDeadlinesList) {
            const activeTeamTasks = tasks.filter(t => t.status !== 'Done');
            let managementProjects = (currentAppRole === 'admin') ? projects : projects.filter(p => String(p.managerId) === String(loggedInUserId));
            let finalHTML = "";

            managementProjects.forEach(p => {
                const projectTasks = activeTeamTasks.filter(t => String(t.projId) === String(p.id));
                if (projectTasks.length > 0) {
                    projectTasks.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
                    finalHTML += `
                        <div style="margin-bottom: 15px; background: #fafafa; padding: 10px; border-radius: 6px; border-left: 3px solid var(--nnpc-green);">
                            <h4 style="margin: 0 0 8px 0; color: var(--nnpc-green); font-size: 14px;">Project: ${p.name}</h4>
                            <ul style="list-style: none; padding: 0; margin: 0;">
                                ${projectTasks.map(t => {
                                    const worker = employees.find(e => String(e.id) === String(t.empId))?.name || "Unassigned";
                                    return `
                                        <li style="padding: 5px 0; font-size: 12px; border-bottom: 1px dashed #eee; display: flex; justify-content: space-between; align-items: center;">
                                            <span><strong>${t.name}</strong> (<small style="color: #666;">${worker}</small>)</span>
                                            <span style="color: #d9534f; font-weight: bold; background: #fdf2f2; padding: 2px 6px; border-radius: 4px;">📅 ${t.deadline}</span>
                                        </li>`;
                                }).join('')}
                            </ul>
                        </div>`;
                }
            });
            teamDeadlinesList.innerHTML = finalHTML || '<li style="color: #777; font-style: italic; font-size: 13px;">No outstanding project deadlines.</li>';
        }
    } else {
        if (teamDeadlinesCard) teamDeadlinesCard.style.display = 'none';
    }
}
function renderProjectList() {
    const body = document.getElementById('projectTableBody');
    if (!body) return;

    let viewableProjects = projects;

    if (currentAppRole === 'pm') {
        viewableProjects = projects.filter(p => String(p.managerId) === String(loggedInUserId));
    } else if (currentAppRole === 'staff') {
        const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId) || String(e.id) === String(loggedInUserId));
        if (activeStaffMember) {
            const myAssignedProjIds = tasks.filter(t => String(t.empId) === String(activeStaffMember.id) || String(t.empId) === String(activeStaffMember.idNum)).map(t => String(t.projId));
            viewableProjects = projects.filter(p => myAssignedProjIds.includes(String(p.id)));
        } else {
            viewableProjects = [];
        }
    }

    const controlHeaders = document.querySelectorAll('#projectTable thead tr th:last-child, #projControlTh');
    controlHeaders.forEach(th => {
        if (currentAppRole === 'staff') {
            th.style.setProperty('display', 'none', 'important');
        } else {
            th.style.setProperty('display', 'table-cell', 'important');
        }
    });

    body.innerHTML = viewableProjects.length ? viewableProjects.map(p => {
        const managerName = employees.find(e => String(e.idNum) === String(p.managerId))?.name || "Unassigned";


        let badgeClass = 'badge-pending';
        if (p.status === 'Completed') {
            badgeClass = 'badge-done';
        } else if (p.status === 'Planned') {
            badgeClass = 'badge-planned';
        }  else if (p.status === 'In Progress'){
            badgeClass = 'badge-progress'
        }


        
        let controlActionCell = `<button class="btn btn-delete" onclick="removeEntity('p', '${p.id}')">Remove</button>`;
        if (p.status === 'Pending Review') {
            if (currentAppRole === 'admin' || loggedInUserId === p.managerId) {
                controlActionCell = `
                    <button class="btn" style="background: var(--nnpc-green); color: white;" onclick="Approve('${p.id}')">Approve</button>
                    <button class="btn btn-delete" onclick="removeEntity('p', '${p.id}')">Deny</button>
                `;
            } else {
                controlActionCell = `<small style="color: #f0ad4e; font-style: italic;">Awaiting Review</small>`;
            }
        }

        return `
            <tr style="${p.status === 'Pending Review' ? '' : ''}">
                <td>
                    <span style="color:#008751; cursor:pointer; font-weight:bold; text-decoration:underline;" onclick="showProjectProfileView('${p.id}')">
                        ${p.name}
                    </span>
                    <br><small style="color:#666;">PM: ${managerName}</small>
                </td>
                <td>$${Number(p.budget).toLocaleString()}</td>
                <td><span class="badge ${badgeClass}">${p.status}</span></td>
                <td><small>${p.start} to ${p.end}</small></td>
                <td class="${currentAppRole === 'staff' ? 'hidden' : ''}">${controlActionCell}</td>
            </tr>
        `;
    }).join('') : `<tr><td colspan="6" style="text-align: center; color: #777;">No projects assigned to your account.</td></tr>`;
}

// FULL TASK REGISTRY UI TABLE (Sorted by Project Name)
function renderTaskList() {
    const body = document.getElementById('taskTableBody');
    if (!body) return;

    let viewableProjects = projects;
    if (currentAppRole === 'pm') {
        viewableProjects = projects.filter(p => String(p.managerId) === String(loggedInUserId));
    }
    const allowedProjIds = viewableProjects.map(p => String(p.id));
    const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId) || String(e.id) === String(loggedInUserId));

    const filteredTasks = tasks.filter(t => {
        if (currentAppRole === 'admin') return true;
        if (currentAppRole === 'pm') {
            const isProjectOwner = allowedProjIds.includes(String(t.projId));
            const isPersonallyAssigned = activeStaffMember && (String(t.empId) === String(activeStaffMember.id) || String(t.empId) === String(activeStaffMember.idNum));
            return isProjectOwner || isPersonallyAssigned;
        }
        if (currentAppRole === 'staff') {
            return activeStaffMember && (String(t.empId) === String(activeStaffMember.id) || String(t.empId) === String(activeStaffMember.idNum));
        }
        return false;
    });

    if (!filteredTasks.length) {
        body.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #777;">No tasks assigned.</td></tr>`;
        return;
    }

    // Group filtered tasks by Project ID
    const grouped = {};
    filteredTasks.forEach(t => {
        const pId = String(t.projId || 'unassigned');
        if (!grouped[pId]) grouped[pId] = [];
        grouped[pId].push(t);
    });

    let html = '';

    // Render grouped project sections
    Object.keys(grouped).forEach(pId => {
        const proj = projects.find(p => String(p.id) === String(pId));
        const projName = proj ? proj.name.toUpperCase() : "UNASSIGNED PROJECT";

        // Section Header Row for Project
        html += `
            <tr style="border-top: 2px solid var(--nnpc-green); border-bottom: 2px solid var(--nnpc-green);">
                <td colspan="5" style="color: var(--nnpc-green); font-weight: bold; font-size: 14px; padding: 12px 15px;">
                     PROJECT: ${projName}
                </td>
            </tr>
        `;

        // Tasks belonging to this Project
        grouped[pId].forEach(t => {
            const worker = employees.find(e => String(e.id) === String(t.empId) || String(e.idNum) === String(t.empId))?.name || "Unassigned";

            html += `
                <tr>
                    <td style="padding-left: 25px;"><strong>${t.name}</strong></td>
                    <td>${worker}</td>
                    <td><small style="font-weight: 600;">${t.deadline || 'N/A'}</small></td>
                    <td>
                        <button style="border:none; cursor:pointer;" onclick="toggleTaskProgress('${t.id}')" class="badge ${t.status === 'Done' ? 'badge-done' : 'badge-pending'}">
                            ${t.status}
                        </button>
                    </td>
                    <td class="${currentAppRole === 'staff' ? 'hidden' : ''}">
                        <button class="btn btn-edit" onclick="startTaskEdit('${t.id}')">Edit</button>
                        <button class="btn btn-delete" onclick="removeEntity('t', '${t.id}')">Clear</button>
                    </td>
                </tr>
            `;
        });
    });

    body.innerHTML = html;
}

function renderPersonnelList() {
    const body = document.getElementById('empTableBody');
    if (!body) return;

    body.innerHTML = employees.length ? employees.map(e => `
        <tr>
            <td><strong>${e.name}</strong></td>
            <td>${e.idNum}</td>
            <td><a href="mailto:${e.email || ''}" style="color: var(--dark); text-decoration: none;">${e.email || 'N/A'}</a></td>    
            <td>${e.div || 'N/A'}</td>
            <td>${e.role}</td>
            <td class="${currentAppRole !== 'admin' ? 'hidden' : ''}">
                <button class="btn btn-edit" onclick="startEmployeeEdit('${e.id}')">Edit</button>
                <button class="btn btn-delete" onclick="deleteEmployeeFromFirebase('${e.id}')">Remove</button>
            </td>
        </tr>
    `).join('') : `<tr><td colspan="6" style="text-align: center; color: #777;">No personnel onboarded yet.</td></tr>`;
}

function refreshSelectors() {
    const pManager = document.getElementById('pManagerId');
    if (pManager) {
        pManager.innerHTML = '<option value="">-- Assign PM --</option>';
        employees.filter(e => e.role && (e.role.toLowerCase().includes('manager') || e.role.toLowerCase().includes('pm')))
                 .forEach(m => pManager.innerHTML += `<option value="${m.idNum}">${m.name}</option>`);
    }

    const tProj = document.getElementById('tProjId');
    if (tProj) {
        let activeProjs = projects;
        if (currentAppRole === 'pm') activeProjs = projects.filter(p => String(p.managerId) === String(loggedInUserId));

        tProj.innerHTML = '<option value="">-- Select Project --</option>';
        activeProjs.forEach(p => tProj.innerHTML += `<option value="${p.id}">${p.name}</option>`);
    }

    const tEmp = document.getElementById('tEmpId');
    if (tEmp) {
        tEmp.innerHTML = '<option value="">-- Select Staff --</option>';
        employees.forEach(e => tEmp.innerHTML += `<option value="${e.id}">${e.name} (${e.role})</option>`);
    }
}

function showLoader() { const el = document.getElementById('loader-overlay'); if (el) el.style.display = 'flex'; }
function hideLoader() { const el = document.getElementById('loader-overlay'); if (el) el.style.display = 'none'; }