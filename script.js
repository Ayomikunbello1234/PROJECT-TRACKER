// --- 1. INITIALIZATION & DATABASE ---
let projects = JSON.parse(localStorage.getItem('n_projects')) || [];
let employees = JSON.parse(localStorage.getItem('n_staff')) || [];
let tasks = JSON.parse(localStorage.getItem('n_tasks')) || [];

const nnpcMap = {
    "IT": ["IT Support", "Application", "Infrastructure", "Network"]
};

let currentAppRole = localStorage.getItem('currentAppRole') || 'staff'; 
let loggedInUserId = localStorage.getItem('loggedInUserId') || '';

// SECURITY GATEWAY FILTER: Forces unauthorized users out instantly
function enforceSecurityGate() {
    if (!loggedInUserId || !currentAppRole) {
        window.location.replace("index.html"); 
        return false;
    }
    return true;
}``

// Intercept unauthorized entry immediately on script load
enforceSecurityGate();

// Catch browser history back/forward button clicks to execute authorization checks
window.addEventListener('pageshow', function(event) {
    if (event.persisted || (window.performance && window.performance.navigation.type === 2)) {
        currentAppRole = localStorage.getItem('currentAppRole') || 'staff'; 
        loggedInUserId = localStorage.getItem('loggedInUserId') || '';
        if (enforceSecurityGate()) {
            refreshAllViews(true);
        }
    }
});

document.addEventListener("DOMContentLoaded", () => {
    if (enforceSecurityGate() === false) return;

    const ADMIN_ID = "15678";
    let displayName = "User";
    if (loggedInUserId === ADMIN_ID) {
        displayName = "Administrator";
    } else {
        const staffMember = employees.find(e => e.idNum === loggedInUserId);
        if (staffMember) 
            
            displayName = staffMember.name.toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
    }
    
    const greeting = document.getElementById('user-greeting');
    if (greeting) greeting.innerText = `Welcome, ${displayName}`;
    
    document.body.className = currentAppRole + '-mode';
    refreshAllViews(true);
});

function logout() {
    if (!confirm("Are you sure you want to log out?")) return;
    localStorage.removeItem('currentAppRole');
    localStorage.removeItem('loggedInUserId');
    localStorage.removeItem('selectedProjectId');
    window.location.replace("index.html");
}

// --- 3. DASHBOARD ENGINE ---
function switchTab(tabId) {
    document.querySelectorAll('[id^="tab-"]').forEach(t => t.classList.add('hidden'));
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
    
    document.getElementById('tab-' + tabId).classList.remove('hidden');
    document.getElementById('nav-' + tabId).classList.add('active');
    
    if (tabId === 'projects') {
        restoreProjectInventoryLayout();
    } else {
        refreshAllViews(true);
    }
}

function refreshAllViews(isInstant = false) {
    const executeWork = () => {
        // Run all role layout assignments cleanly inside independent blocks
        if (currentAppRole === 'admin') {
            document.querySelectorAll('.admin-only').forEach(el => el.style.setProperty('display', el.tagName === 'BUTTON' || el.tagName === 'A' ? 'inline-block' : 'block', 'important'));
            document.querySelectorAll('.pm-only').forEach(el => el.style.setProperty('display', el.tagName === 'BUTTON' || el.tagName === 'A' ? 'inline-block' : 'block', 'important'));
        } 
        else if (currentAppRole === 'pm') {
            document.querySelectorAll('.admin-only').forEach(el => el.style.setProperty('display', 'none', 'important')); // 🛡️ LOCKS OUT PERSONNEL NAV
            document.querySelectorAll('.pm-only').forEach(el => el.style.setProperty('display', el.tagName === 'BUTTON' || el.tagName === 'A' ? 'inline-block' : 'block', 'important'));
        } 
        else if (currentAppRole === 'staff') {
            document.querySelectorAll('.admin-only').forEach(el => el.style.setProperty('display', 'none', 'important'));
            document.querySelectorAll('.pm-only').forEach(el => el.style.setProperty('display', 'none', 'important'));
        }

        renderDashboard();
        renderProjectList();
        renderTaskList();
        renderPersonnelList();
        refreshSelectors();
    };

    if (isInstant) {
        executeWork();
    } else {
        applyBuffer(executeWork);
    }
}

function renderDashboard() {
    let filteredProjects = projects;
    
    const statsRow = document.getElementById('statsRow');
    const managementView = document.getElementById('managementDashboardView');
    const personalHubCard = document.getElementById('personalHubCard');
    const teamDeadlinesCard = document.getElementById('teamDeadlinesCard');
    const splitLayout = document.getElementById('dashboardSplitLayout');
    const pendingCard = document.getElementById('pendingApprovalsCard');
    const pendingList = document.getElementById('pendingReviewList');
    if (pendingCard && pendingList) {
        let reviewQueue = [];

        if (currentAppRole === 'admin') {
            // Admins see all pending project submissions globally
            reviewQueue = projects.filter(p => p.status === 'Pending Review');
        } else if (currentAppRole === 'pm') {
            // PMs see projects assigned to them waiting for approval
            reviewQueue = projects.filter(p => p.status === 'Pending Review' && String(p.managerId) === String(loggedInUserId));
        } else if (currentAppRole === 'staff') {
            // Staff see their own submissions that are still pending
            reviewQueue = projects.filter(p => p.status === 'Pending Review' && String(p.submittedby) === String(loggedInUserId));
        }

        if (reviewQueue.length > 0) {
            pendingCard.style.display = 'block'; // Show card dynamically if there are tasks
            
            pendingList.innerHTML = reviewQueue.map(p => {

                const originator = employees.find(e => String(e.idNum) === String(p.submittedby));
                const assignedPM = employees.find(e => String(e.idNum) === String(p.managerId))?.name || "Unassigned";
                const submitterName =  originator ? originator.name : "Unknown Staff";
                // Render action layout parameters contextually
                let controls = `<small style="color: #443f37; font-weight: 600; font-style: italic;">Awaiting Manager Action</small>`;
                
                if (currentAppRole === 'admin' || String(p.managerId) === String(loggedInUserId)) {
                    controls = `
                        <div style="display: flex; gap: 8px;">
                            <button class="btn" style="background: var(--nnpc-green); color: white; cursor:pointer;" onclick="Approve(${p.id})">Approve & Publish</button>
                            <button class="btn btn-delete"  onclick="removeEntity('p', ${p.id})">Deny</button>
                        </div>
                    `;
                } else if (currentAppRole === 'staff') {
                    controls = `<small style="color: #666; font-style: italic;">Submitted by you — Pending verification</small>`;
                }

                return `
                    <div style="display: flex; justify-content: space-between; align-items: center; background: white; padding: 15px; border-radius: 8px; border: 1px solid #ebdcb9; margin-bottom: 10px; flex-wrap: wrap; gap: 15px;">
                        <div>
                            <h4 style="margin: 0 0 5px 0; color: var(--dark); font-size: 15px;">${p.name.toUpperCase()}</h4>
                            <small style="color: #666;">
                                <strong>Budget:</strong> $${Number(p.budget).toLocaleString()} | 
                                <strong>Proposed PM:</strong> ${assignedPM} | 
                                <strong>Originator ID:</strong> ${submitterName}
                            </small>
                        </div>
                        <div>
                            ${controls}
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            pendingCard.style.display = 'none'; // Keep clean screen space if queue is empty
        }
    }

    // 1. CONTEXT-AWARE DISPLAYS
    if (currentAppRole === 'admin') {
        filteredProjects = projects.filter(p => p.status !== 'Pending Review')
        if (statsRow) statsRow.style.display = 'grid';
        if (managementView) managementView.style.display = 'grid';
        if (personalHubCard) personalHubCard.style.display = 'none'; 
        if (splitLayout) splitLayout.style.display = "grid";
    } 
    else if (currentAppRole === 'pm') {
        filteredProjects = projects.filter(p => String(p.managerId) === String(loggedInUserId));
        if (statsRow) statsRow.style.display = 'grid';
        if (managementView) managementView.style.display = 'grid';
        if (personalHubCard) personalHubCard.style.display = 'block';
        if (splitLayout) splitLayout.style.display = "grid"; // Grid mode strictly handles dashboard view layouts
    } 
    else if (currentAppRole === 'staff') {
        if (statsRow) statsRow.style.display = 'none';
        if (managementView) managementView.style.display = 'none';
        if (personalHubCard) personalHubCard.style.display = 'block'; 
        if (splitLayout) splitLayout.style.display = "block"; // Collapses grid smoothly for staff layout frames
        
        const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId));
        if (activeStaffMember) {
            const myAssignedProjIds = tasks.filter(t => String(t.empId) === String(activeStaffMember.id)).map(t => String(t.projId));
            filteredProjects = projects.filter(p => myAssignedProjIds.includes(String(p.id)));
        } else {
            filteredProjects = [];
        }
    }

    const totalProjects = filteredProjects.length;
    const totalStaff = employees.length;
    
    const allowedProjIds = filteredProjects.map(p => String(p.id));
    const filteredTasks = tasks.filter(t => allowedProjIds.includes(String(t.projId)));
    const openTasks = filteredTasks.filter(t => t.status !== 'Done').length;
    const totalBudget = filteredProjects.reduce((sum, p) => sum + Number(p.budget), 0);




    // 2. COUNTERS INJECTION
    if (statsRow && currentAppRole !== 'staff') {
        if (currentAppRole === 'admin') {
            statsRow.innerHTML = `
                <div class="stat-card"><h4>PERSONNEL</h4><p>${totalStaff}</p></div>
                <div class="stat-card"><h4>PROJECTS</h4><p>${totalProjects}</p></div>
                <div class="stat-card"><h4>OPEN TASKS</h4><p>${openTasks}</p></div>
                <div class="stat-card"><h4>OVERALL BUDGET</h4><p>$${totalBudget.toLocaleString()}</p></div>`;
        } 
        else if (currentAppRole === 'pm') {
            statsRow.innerHTML = `
                <div class="stat-card"><h4>PROJECTS</h4><p>${totalProjects}</p></div>
                <div class="stat-card"><h4>OPEN TASKS</h4><p>${openTasks}</p></div>
                <div class="stat-card"><h4>OVERALL BUDGET</h4><p>$${totalBudget.toLocaleString()}</p></div>`;
        }
    }

    // 3. TABLE MAPPING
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
                    <td>
                        <div class="prog-container"><div class="prog-bar" style="width:${perc}%"></div></div>
                        <small>${perc}% Complete</small>
                    </td>
                </tr>`;
        }).join('') : `<tr><td colspan="4" style="color: #777; font-style: italic; text-align: center; padding: 20px;">No active projects mapped to your profile.</td></tr>`;
    }

    // 4. PERSONAL PERFORMANCES HUB
    if (currentAppRole !== 'admin') {
        const activeStaff = employees.find(e => String(e.idNum) === String(loggedInUserId));
        if (activeStaff) {
            const myTasks = tasks.filter(t => String(t.empId) === String(activeStaff.id));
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
                }).join('') : '<li style="color: #777; font-style: italic; font-size: 13px;">🎉 Pipeline clear! No pending tasks.</li>';
            }
        }
    }

    // 5. PROJECT-SPECIFIC TEAM DEADLINES MONITOR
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
// --- 4. DATA OPERATIONS ---
function syncMemory() {
    localStorage.setItem('n_projects', JSON.stringify(projects));
    localStorage.setItem('n_staff', JSON.stringify(employees));
    localStorage.setItem('n_tasks', JSON.stringify(tasks));
}

function finishAction(formEl) {
    syncMemory();
    formEl.reset();
    document.getElementById('editId').value = "";
    refreshAllViews();
}


document.getElementById('empForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    applyBuffer(() => {
        employees.push({
            id: Date.now(),
            name: document.getElementById('eName').value,
            idNum: document.getElementById('eIdNum').value,
            role: document.getElementById('eRole').value 
        });
        finishAction(this);
    });
});

document.getElementById('taskForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    applyBuffer(() => {
        tasks.push({
            id: Date.now(),
            projId: document.getElementById('tProjId').value,
            name: document.getElementById('tName').value,
            empId: document.getElementById('tEmpId').value,
            deadline: document.getElementById('tDeadline').value,
            status: 'Pending'
        });
        finishAction(this);
    });
});

// --- 5. ROW-LEVEL INVENTORY ACCESS ---
function renderProjectList() {
    const body = document.getElementById('projectTableBody');
    if(!body) return;

    // ROW-LEVEL GATEWAY LOGIC FILTERING
    let viewableProjects = projects;
    if (currentAppRole === 'pm') {
        viewableProjects = projects.filter(p => p.managerId === loggedInUserId);
    }

    else if (currentAppRole === 'staff') {
        // Staff sees ONLY projects where they have actively been assigned a task
        const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId));
        if (activeStaffMember) {
            // Find all unique project IDs mapped to this worker's tasks
            const myAssignedProjIds = tasks.filter(t => String(t.empId) === String(activeStaffMember.id)).map(t => String(t.projId));
            viewableProjects = projects.filter(p => myAssignedProjIds.includes(String(p.id)));
        } else {
            viewableProjects = []; // Safely hide all projects if staff record is missing
        }
    }

    const todayStr = new Date().toISOString().split('T')[0]; // Gets current local system date (YYYY-MM-DD)

    body.innerHTML = viewableProjects.map(p => {
        const managerName = employees.find(e => e.idNum === p.managerId)?.name || "Unassigned";
        const projectTasks = tasks.filter(t => String(t.projId) === String(p.id));
        const completedTasks = projectTasks.filter(t => t.status === 'Done').length;
        
        // --- LIVE LIFE-CYCLE STATE MACHINE ENGINE ---
        let computedStatus = p.status;
        if (p.status !== "Pending Review" ){
            if (projectTasks.length > 0 && completedTasks === projectTasks.length) {
            // 3. If there are tasks and 100% of them are finished -> Completed
            if (p.status !== 'Completed')
            computedStatus = 'Ready for Completion';
        } else if (todayStr >= p.start) {
            // Fallback safety: If tasks are reopened, drop status back down to In Progress
            if(p.status === 'Completed' || p.status === 'Ready for Completion')
            // 2. If current date has crossed or met the start date -> In Progress
            computedStatus = 'In Progress';
        } else {
            // 1. Default fallback state -> Planned
            computedStatus = 'Planned';
        }

        // Sync the newly calculated status back to memory state if it changes
        if (p.status !== computedStatus) {
            p.status = computedStatus;
            localStorage.setItem('n_projects', JSON.stringify(projects));
        }
    }

    //acton buttons to approve or deny project before reflection

    let controlActionCell = `<button class="btn btn-delete" onclick="removeEntity('p', ${p.id})">Remove</button>`;
    if (p.status === 'Pending Review'){
        if(currentAppRole === 'admin' || loggedInUserId === p.managerId){

        controlActionCell = `
        <button class="btn" style="background: var(--nnpc-green); color: white;"  onclick="Approve(${p.id})">Approve</button>
        <button class="btn btn-delete" onclick="removeEntity('p', ${p.id})">Deny</button>
        `;
    }
    else{
        controlActionCell = `<small style="color: #f0ad4e; font-style: italic;">Awaiting Review</small>`;
    }
}
       

        // Assign dynamic badge color styling classes based on computed states
        let badgeClass = 'badge-pending';
        if (p.status === 'In Progress') badgeClass = 'badge-progress'; // Ensure you have a style rule for this in CSS
        if (p.status === 'Completed') badgeClass = 'badge-done';
        if (p.status === 'Ready for Completion') badgeClass = 'badge-pending';

        return `
            <tr style="${p.status === 'Pending Review' ? 'background: #fffcf5;' : ''}">
                <td>
                    <span style="color:#008751; cursor:pointer; font-weight:bold; text-decoration:underline;" 
                          onclick="showProjectProfileView(${p.id})">
                        ${p.name}
                    </span>
                  
                    <br><small style="color:#666;"> Project Manager: ${managerName}</small>
                </td>
                <td>$${Number(p.budget).toLocaleString()}</td>
                <td><span class="badge ${p.status === 'Pending Review' ? 'badge-pending':'badge-pending'}">${p.status}</span></td>
                <td><small>${p.start} to ${p.end}</small></td>
                <td class="${currentAppRole === 'staff' ? 'hidden' : ''}">
                ${controlActionCell}
                </td>
            </tr>
        `;
    }).join('');
}

function showProjectProfileView(projId) {
    const proj = projects.find(p => p.id == projId);
    if (!proj) return;
// Fetch the project tasks and check if the current user is assigned to any of them
    const projTasks = tasks.filter(t => t.projId == projId);
    const assignedEmpIds = [...new Set(projTasks.map(t => t.empId))];
    const projEmployees = employees.filter(e => assignedEmpIds.includes(String(e.id)) || assignedEmpIds.includes(Number(e.id)));
    
    // Check if current staff user is assigned to this project
    const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId));
    const isStaffAssigned = activeStaffMember && assignedEmpIds.includes(String(activeStaffMember.id));
    const managerName = employees.find(e => String(e.idNum) === String(proj.managerId))?.name || "Unassigned";

    // Initialize historical log array if missing
    if (!proj.reforecastHistory) {
        proj.reforecastHistory = [];
    }

    // 🔍 FIXED SECURITY GATEWAY: Checks history array entries to see if you were the authorizing PM
    const wasHistoricalManager = proj.reforecastHistory && proj.reforecastHistory.some(h => String(h.managerId) === String(loggedInUserId));

    // Allow entry if user is Admin, or current PM, or historical PM, or an assigned staff member
    if (currentAppRole === 'pm' && String(proj.managerId) !== String(loggedInUserId) && !wasHistoricalManager) {
        alert("Access Denied: You are not authorized to view this asset data file.");
        return;
    } else if (currentAppRole === 'staff' && !isStaffAssigned) {
        alert("Access Denied: You are not assigned to any structural tasks within this project execution timeline.");
        return;
    }
     
    const container = document.getElementById('tab-projects');
    if (!container) return;

    // UI Structure matching the paper layout blueprint in image_2.png
    container.innerHTML = `
        <div style="margin-bottom: 20px;">
            <button onclick="restoreProjectInventoryLayout()" class="btn" style="background: var(--nnpc-green); color: white; border: 1px none; cursor:pointer; font-weight:600; padding: 10px 20px; border-radius:6px; display:inline-flex; align-items:center; gap:8px;">
                ← Back to Project Inventory
            </button>
        </div>

        <div class="card" style="background: white; padding: 35px; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); border-top: 6px solid var(--nnpc-green);">
            
            <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 15px; margin-bottom: 25px;">
                <div>
                    <h1 style="color: var(--nnpc-green); margin: 0; font-size: 28px; font-weight: 700; text-transform: capitalize;">${proj.name.toLowerCase()}</h1>
                    <div style="margin-top: 8px; display: inline-flex; align-items: center; background: #eef7f2; color: var(--nnpc-green); padding: 6px 12px; border-radius: 20px; font-size: 13px; font-weight: bold;">
                        Project Manager: ${managerName.toUpperCase()}
                    </div>
                </div>
                <div>
                    <span class="badge ${proj.status === 'Completed' ? 'badge-done' : (proj.status === 'In Progress' ? 'badge-progress' : 'badge-pending')} ">
                        ${proj.status}
                    </span>
                </div>
            </div>

            <hr style="border: 0; border-top: 1px solid #eee; margin-bottom: 30px;">

            <!-- 2-COLUMN GRID BLUEPRINT BASED ON image_2.png -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; align-items: start;">
                
                <!-- LEFT SIDE PANEL -->
                <div style="display: flex; flex-direction: column; gap: 25px;">
                    <div>
                        <h3 style="color: var(--dark); font-size: 16px; margin: 0 0 15px 0; border-bottom: 2px solid #f4f4f4; padding-bottom: 8px;">Project Infrastructure Metrics</h3>
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">
                            <div style="background: #fafafa; padding: 15px; border-radius: 8px; border-left: 4px solid var(--info);">
                                <small style="color: #888; font-weight: 600; text-transform: uppercase; font-size: 11px;">Financial Allocation</small>
                                <p style="margin: 5px 0 0 0; font-size: 18px; font-weight: bold; color: var(--dark);">$${Number(proj.budget).toLocaleString()}</p>
                            </div>
                            <div style="background: #fafafa; padding: 15px; border-radius: 8px; border-left: 4px solid var(--nnpc-yellow);">
                                <small style="color: #888; font-weight: 600; text-transform: uppercase; font-size: 11px;">Timeline Boundaries</small>
                                <p style="margin: 5px 0 0 0; font-size: 13px; font-weight: bold; color: var(--dark); line-height: 1.4;">${proj.start}<br><span style="color:#888; font-weight:normal;">to</span> ${proj.end}</p>
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 style="color: var(--dark); font-size: 16px; margin: 0 0 15px 0; border-bottom: 2px solid #f4f4f4; padding-bottom: 8px;">Assigned Personnel Directory</h3>
                        <div style="background: #fafafa; padding: 15px; border-radius: 8px; max-height: 200px; overflow-y: auto;">
                            <ul style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px;">
                                ${projEmployees.length ? projEmployees.map(e => `
                                    <li style="background: white; border: 1px solid #eaeaea; padding: 10px 12px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; font-size: 13px;">
                                        <span style="font-weight: bold; color: var(--dark); text-transform: uppercase;">${e.name}</span>
                                        <span style="background: #f0f0f0; color: #555; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 600;">${e.role}</span>
                                    </li>
                                `).join('') : `<li style="color: #888; font-style: italic; font-size: 13px; text-align: center; padding: 10px 0;">No staff resources mapped to tasks.</li>`}
                            </ul>
                        </div>
                    </div>
                </div>

                <!-- RIGHT SIDE PANEL: PROJECT REFORECAST HUB (Matches image_2.png) -->
                <div style="display: flex; flex-direction: column; gap: 25px;">
                    <div>
                        <h3 style="color: var(--dark); font-size: 16px; margin: 0 0 15px 0; border-bottom: 2px solid #f4f4f4; padding-bottom: 8px;">Active Project Deliverables</h3>
                        <div style="background: #fafafa; padding: 15px; border-radius: 8px; max-height: 160px; overflow-y: auto; margin-bottom: 20px;">
                            <ul style="list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px;">
                                ${projTasks.length ? projTasks.map(t => `
                                    <li style="background: white; border: 1px solid #eaeaea; padding: 10px 12px; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; font-size: 13px;">
                                        <span style="color: var(--dark); font-weight: 500;">${t.name}</span>
                                        <span class="badge ${t.status === 'Done' ? 'badge-done' : 'badge-pending'}" style="font-size: 10px; padding: 4px 8px;">
                                            ${t.status}
                                        </span>
                                    </li>
                                `).join('') : `<li style="color: #888; font-style: italic; font-size: 13px; text-align: center; padding: 10px 0;">No structural tasks logged.</li>`}
                            </ul>
                        </div>

                        <h3 style="color: var(--dark); font-size: 16px; margin: 0 0 15px 0; border-bottom: 2px solid #f4f4f4; padding-bottom: 8px;">Project Reforecast</h3>
                        
                        <div style="background: #fafafa; border: 1px solid #e0e0e0; border-radius: 8px; padding: 20px; max-height: 250px; overflow-y: auto; display: flex; flex-direction: column; gap: 15px; margin-bottom: 20px;">
    ${proj.reforecastHistory.length ? proj.reforecastHistory.map((h, logIdx) => `
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 15px; background: white; padding: 15px; border-radius: 8px; border: 1px solid #eaeaea; box-shadow: 0 1px 3px rgba(0,0,0,0.02);">
            
            <div style="border-left: 3px solid var(--nnpc-green); padding-left: 15px; flex: 1;">
                <div style="font-weight: 700; color: var(--dark); font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">
                    ${h.title}
                </div>
                <div style="font-size: 13px; color: #555; line-height: 1.5; font-style: italic;">
                    "${h.reason}"
                </div>
                <div style="font-size: 11px; color: #999; margin-top: 5px;">
                    Logged at ${h.timestamp}
                </div>
            </div>
            
        </div>
    `).join('') : `
        <div style="text-align: center; color: #999; font-style: italic; font-size: 13px; padding: 10px 0;">
            No baseline modifications logged. This asset is operating within its initial baseline constraints.
        </div>
    `}

</div>

                        <!-- 📝 INTERACTIVE FORM INTERFACE: Renders ONLY for Admin and owning PM -->
                        ${currentAppRole === 'admin' || loggedInUserId === proj.managerId ? `
                            <form id="detailsReforecastForm" style="display: flex; flex-direction: column; gap: 12px; background: #fff; padding: 15px; border: 1px solid #eaeaea; border-radius: 8px;">
                                <div class="form-group">
                                    <label style="font-size: 11px; font-weight: 700; color: #666; text-transform: uppercase; display: block; margin-bottom: 4px;">Reforecast Title Heading</label>
                                    <input type="text" id="ref-title-input" placeholder="e.g., Updated Time Boundaries / Money Budget" required style="width:100%; padding:10px; border-radius:6px; border:1px solid #ccc; box-sizing: border-box; font-family:inherit; font-size:13px;">
                                </div>
                                <div class="form-group">
                                    <label style="font-size: 11px; font-weight: 700; color: #666; text-transform: uppercase; display: block; margin-bottom: 4px;">Reason for Reforecast</label>
                                    <textarea id="ref-reason-input" rows="3" placeholder="Input adjustment description or justification notes..." required style="width:100%; padding:10px; border-radius:6px; border:1px solid #ccc; box-sizing: border-box; font-family:inherit; font-size:13px; resize: vertical;"></textarea>
                                </div>

                                <div style="border-top: 1px dashed #eee; margin: 10px 0; padding-top: 10px;">
                                    <span style="font-size: 11px; font-weight: bold; color: var(--nnpc-green); display: block; margin-bottom: 10px;">Adjust Initial Data (Optional)</span>
                                    
                                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px;">
                                        <div class="form-group">
                                            <label style="font-size: 11px; font-weight: 600; color: #666; display:block; margin-bottom:4px;">Update Total Budget ($)</label>
                                            <input type="number" id="new-budget" value="${proj.budget}" required style="width:100%; padding:8px; border-radius:4px; border:1px solid #ccc; box-sizing: border-box; font-size:13px;">
                                        </div>
                                        <div class="form-group">
                                            <label style="font-size: 11px; font-weight: 600; color: #666; display:block; margin-bottom:4px;">Update End Date Target</label>
                                            <input type="date" id="new-end" value="${proj.end}" required style="width:100%; padding:8px; border-radius:4px; border:1px solid #ccc; box-sizing: border-box; font-size:13px;">
                                        </div>
                                    </div>
                                </div>
                                <button type="submit" class="btn btn-main" style="margin: 0; background: var(--nnpc-green); color: white; padding: 12px; border-radius:6px; font-weight:bold; width: 100%; font-size:13px; cursor: pointer;">
                                    Commit Reforecast Log Entry
                                </button>
                            </form>
                        ` : `
                        `}
                    </div>
                </div>

            </div>
            
    <div class = "admin-only">
             <h3 style="color: var(--dark); font-size: 16px; margin: 0 0 15px 0; border-bottom: 2px solid #f4f4f4; padding-bottom: 8px;">Asset Lifecycle Status Control</h3>
        <div style="background: #fafafa; padding: 20px 30px; border-radius: 8px; border: 1px solid #eee; display: flex; flex-direction: column; gap: 20px;">
            <div>
            <span style = "font-size: 17px;">Current Status:</span>
                <span class="badge ${proj.status === 'Completed' ? 'badge-done' : 'badge-pending'}" style="font-size: 12px; padding: 4px 10px;">
                    ${proj.status}
                </span>
            </div>
        
            <div style= "display: flex;  flex-direction: row;  justify-content: space-between; gap:20px;" >
                <button class="btn btn-confirm" onclick="finalizeProject(${proj.id})" style="background: #008751; color: white; border: none; font-weight: bold; padding: 12px; width: 100%; border-radius: 6px; cursor: pointer; text-transform: uppercase; font-size:12px;">
                Complete Project
                </button>
            

                <button class="btn btn-confirm" onclick="printProjectProfile('${proj.status}')" style="background: #333; color: white; border: none; font-weight: bold; padding: 12px; width: 100%; border-radius: 6px; cursor: pointer; text-transform: uppercase; font-size:12px; display: inline-flex; align-items: center; justify-content: center; gap: 8px;" >
                        Print Project Record
                </button>
               
            </div>    
    </div>
</div>  
       </div>
    `;

    // Process Form Submissions natively
    
 if (currentAppRole === 'admin' || loggedInUserId === proj.managerId) {
    document.getElementById('detailsReforecastForm')?.addEventListener('submit', function(e) {
        e.preventDefault();
        
        const idx = projects.findIndex(p => p.id == projId);
        if (idx === -1) return;

        const dateObj = new Date();
        const stamp = dateObj.toLocaleDateString() + ' @ ' + dateObj.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
  
        const updatedBudget = document.getElementById('new-budget').value;
        const updatedEnd = document.getElementById('new-end').value;

        // Save a clean record structured exactly like the handwritten diagram cards
       
        projects[idx].reforecastHistory.push({
            title: document.getElementById('ref-title-input').value.trim(),
            reason: document.getElementById('ref-reason-input').value.trim(),
            timestamp: stamp
            
        });

         projects[idx].budget = updatedBudget;
        projects[idx].end = updatedEnd;

        localStorage.setItem('n_projects', JSON.stringify(projects));
        alert("Reforecast log recorded and saved to baseline ledger memory!");
        showProjectProfileView(projId); // Hot reload component layer
    });
 } 
}

function restoreProjectInventoryLayout() {
    const container = document.getElementById('tab-projects');
    if (!container) return;

    container.innerHTML = `
        <div class="card">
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
                        <select id="pManagerId" required><option value="">-- Assign PM --</option></select>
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
                    <th class="admin-only"> Control</th>
                    </tr>
                </thead>
                <tbody id="projectTableBody"></tbody>
            </table>
        </div>
    `;
    refreshAllViews(true);
}
// --- 6. HELPERS & RENDERING ---
function renderTaskList() {
    const body = document.getElementById('taskTableBody');
    if(!body) return;

    let viewableProjects = projects;
    if (currentAppRole === 'pm') {
        viewableProjects = projects.filter(p => String(p.managerId) === String(loggedInUserId));
    }
    const allowedProjIds = viewableProjects.map(p => String(p.id));

    // Find the logged-in worker's structural database record row
    const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId));

    body.innerHTML = tasks.map(t => {
        // 1. Core Visibility Checks based on App Roles
        let isVisible = false;

        if (currentAppRole === 'admin') {
            isVisible = true; // Admin sees absolutely everything
        } 
        else if (currentAppRole === 'pm') {
            const isProjectOwner = allowedProjIds.includes(String(t.projId)); // PM sees all tasks inside their managed projects
            const isPersonallyAssigned = activeStaffMember && String(t.empId) === String(activeStaffMember.id);

            isVisible = isProjectOwner || isPersonallyAssigned;
        } 
        else if (currentAppRole === 'staff') {
            // 🛡️ STRICT ISOLATION: Staff member ONLY sees the task if their unique internal database ID matches the task's empId
            isVisible = activeStaffMember && String(t.empId) === String(activeStaffMember.id);
        }

        if (!isVisible) return '';

        const p = projects.find(x => String(x.id) === String(t.projId))?.name || "External";
        const e = employees.find(x => String(x.id) === String(t.empId))?.name || "Unassigned";
        
        return `
            <tr>
                <td>${t.name}</td>
                <td><small>${p}</small></td>
                <td>${e}</td>
                <td>
                    <button onclick="toggleTaskProgress(${t.id})" style="border: none; padding: 12px 15px; cursor:pointer; font-weight: bold; border-radius: 4px;" class="badge ${t.status === 'Done' ? 'badge-done':'badge-pending'}">
                        ${t.status}
                    </button>
                </td>
                <td class="${currentAppRole === 'staff' ? 'hidden' : ''}">
                   <button class="btn btn-edit" onclick="startTaskEdit(${t.id})">Edit</button>
                    <button class="btn btn-delete" onclick="removeEntity('t', ${t.id})">Clear</button>
                </td>
            </tr>
        `;
    }).join('');
}

// TASK EDIT SYSTEM (ADMIN / PM)
function startTaskEdit(id) {
    const task = tasks.find(x => String(x.id) === String(id));
    if (!task) return;

    document.getElementById('editTaskId').value = task.id;
    document.getElementById('editTName').value = task.name;
    document.getElementById('editTDeadline').value = task.deadline;

    // Repopulate personnel options selector dynamically inside the editor form
    const editTEmpId = document.getElementById('editTEmpId');
    if (editTEmpId) {
        editTEmpId.innerHTML = '';
        employees.forEach(e => {
            editTEmpId.innerHTML += `<option value="${e.id}">${e.name} (${e.role})</option>`;
        });
        editTEmpId.value = task.empId;
    }

    document.getElementById('editTaskModal').style.display = 'flex';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelTaskEdit() {
    document.getElementById('editTaskForm').reset();
    document.getElementById('editTaskModal').style.display = 'none';
}

document.getElementById('editTaskForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const id = document.getElementById('editTaskId').value;
    const idx = tasks.findIndex(x => String(x.id) === String(id));

    if (idx !== -1) {
        applyBuffer(() => {
            tasks[idx].name = document.getElementById('editTName').value;
            tasks[idx].empId = document.getElementById('editTEmpId').value;
            tasks[idx].deadline = document.getElementById('editTDeadline').value;

            syncMemory();
            cancelTaskEdit();
            refreshAllViews(true);
        });
    }
});


function renderPersonnelList() {
    const body = document.getElementById('empTableBody');
    if(!body) return;
    body.innerHTML = employees.map(e => `
        <tr>
            <td><strong>${e.name}</strong></td>
            <td>${e.idNum}</td>
            <td><a href="mailto:${e.email || ''}" style=" color: var(--dark); text-decoration: none;">${e.email || 'N/A'}</td>    
            <td>${e.div}</td>
            <td>${e.role}</td>
            <td class="${currentAppRole !== 'admin' ? 'hidden' : ''}">
            <button class="btn btn-edit" onclick="startEmployeeEdit(${e.id})">Edit</button>
            <button class="btn btn-delete" onclick="removeEntity('e', ${e.id})">Remove</button></td>
        </tr>
    `).join('');
}


//EMAIL GENERATOR FOR EMPLOYEES WHEN ASSIGNED TASKS 


// EMPLOYEE EDIT SYSTEM (ADMIN ONLY)
function startEmployeeEdit(id) {
    const emp = employees.find(x => String(x.id) === String(id));
    if (!emp) return;

    document.getElementById('editEmpId').value = emp.id;
    document.getElementById('editEMName').value = emp.name;
    document.getElementById('editEMIdNum').value = emp.idNum;
    document.getElementById('editEMMail').value = emp.email || "";
    document.getElementById('editEMRole').value = emp.role;
    document.getElementById('editEMDiv').value = emp.div;

    document.getElementById('editEmpModal').style.display = 'flex';
}

function cancelEmployeeEdit() {
    document.getElementById('editEmpForm').reset();
    document.getElementById('editEmpModal').style.display = 'none';
}

document.getElementById('editEmpForm')?.addEventListener('submit', function(e) {
    e.preventDefault();
    const id = document.getElementById('editEmpId').value;
    const idx = employees.findIndex(x => String(x.id) === String(id));

    if (idx !== -1) {
        applyBuffer(() => {
            employees[idx].name = document.getElementById('editEMName').value;
            employees[idx].idNum = document.getElementById('editEMIdNum').value;
            employees[idx].email = document.getElementById('editEMMail').value;
            employees[idx].role = document.getElementById('editEMRole').value;
            employees[idx].div = document.getElementById('editEMDiv').value;

            syncMemory();
            cancelEmployeeEdit();
            refreshAllViews(true);
        });
    }
});


function refreshSelectors() {
    const tProj = document.getElementById('tProjId');
    const tEmp = document.getElementById('tEmpId');
    const searchInput = document.getElementById('tStaffSearch');
    const pManager = document.getElementById('pManagerId');
    
    if (searchInput) searchInput.value = "";

    if(tProj && tEmp) {
        let activeProjs = projects;
        if (currentAppRole === 'pm') activeProjs = projects.filter(p => p.managerId === loggedInUserId);
        
        tProj.innerHTML = '<option value="">-- Select Project --</option>';
        tEmp.innerHTML = '<option value="">-- Select Staff --</option>';
        activeProjs.forEach(p => tProj.innerHTML += `<option value="${p.id}">${p.name}</option>`);
        employees.forEach(e => tEmp.innerHTML += `<option value="${e.id}">${e.name}</option>`);
    }



    // Populate the PM dropdown selector options dynamically from personnel directory
    if (pManager) {
        pManager.innerHTML = '<option value="">-- Assign PM --</option>';
        // Filter out employees whose onboarded designation/role text contains the phrase 'manager' or 'pm'
        const managers = employees.filter(e => e.role.toLowerCase().includes('manager') || e.role.toLowerCase().includes('pm'));
        managers.forEach(m => pManager.innerHTML += `<option value="${m.idNum}">${m.name} </option>`);
    }
}

function filterStaffDropdown() {
    const searchInput = document.getElementById('tStaffSearch');
    const dropdown = document.getElementById('tEmpId');
    if (!searchInput || !dropdown) return;

    const query = searchInput.value;
    
    // Filter the array using case-insensitive partial matching
    const filteredStaff = employees.filter(e => 
        e.name.toLowerCase().includes(query) || 
        (e.email && e.email.toLowerCase().includes(query))
    );

    // Repopulate the dropdown selection panel live
    dropdown.innerHTML = '<option value="">-- Select Staff --</option>';
    filteredStaff.forEach(e => {
        dropdown.innerHTML += `<option value="${e.id}">${e.name} (${e.role})</option>`;
    });
}

function syncDivOptions() {
    const dept = document.getElementById('eDept').value;
    const divBox = document.getElementById('eDiv');
    if(!divBox) return;
    divBox.innerHTML = '<option value="">-- Choose Division --</option>';
    if(nnpcMap[dept]) {
        nnpcMap[dept].forEach(d => divBox.innerHTML += `<option value="${d}">${d}</option>`);
    }
}

function toggleTaskProgress(id) {
    const t = tasks.find(x => String(x.id) === String(id));
    if (!t) return;

    const parentProj = projects.find(p => String(p.id) === String(t.projId));
    
    // Find if the logged in user is the worker assigned to this task
    const activeStaffMember = employees.find(e => String(e.idNum) === String(loggedInUserId));

    // Define specific criteria matches
    const isAdmin = (currentAppRole === 'admin');
    const isAssignedWorker = (activeStaffMember && String(t.empId) === String(activeStaffMember.id));
    const isProjectManagerOverseeing = (parentProj && String(parentProj.managerId) === String(loggedInUserId));

    // 🛡️ SECURITY CONTROL CHECKS
    if (isAdmin || isAssignedWorker || isProjectManagerOverseeing) {
        // Switch state
        t.status = (t.status === 'Done') ? 'Pending' : 'Done';
        
        syncMemory();          // Save immediately to browser localStorage
        refreshAllViews(true); // Redraw tables seamlessly
    } else {
        alert("Access Denied: You are not authorized to update task states for this tracking pipeline.");
    }
}

function removeEntity(type, id) {
    if(!confirm("Permanently delete this entry?")) return;
    if(type === 'p') { projects = projects.filter(x => x.id != id); tasks = tasks.filter(t => t.projId != id); }
    if(type === 'e') employees = employees.filter(x => x.id != id);
    if(type === 't') tasks = tasks.filter(x => x.id != id);
    syncMemory();
    refreshAllViews(true); 
}

function Approve(projId){
    const idx = projects.findIndex(p => p.id == projId);
    if (idx === -1)return;

    if (!confirm(`Are you sure you want to approve and initialize "${projects[idx].name}" into the active registry?`)) return;

    showLoader();
    
    setTimeout(() => {
        // Change status to default baseline launch tracking state
        projects[idx].status = 'Planned';
        
        // Save back into local storage system
        localStorage.setItem('n_projects', JSON.stringify(projects));
        
        hideLoader();
        alert("Project structure approved! It is now fully integrated into the NUIMS inventory system.");
        refreshAllViews(true);
    }, 800);
}

//FUNCTION FOR CONFIRMING COMPLETION OF PROJECT
function finalizeProject(projId) {
    const idx = projects.findIndex(p => p.id == projId);
    if (idx === -1) return;

    if (!confirm("Are you sure you want to sign off on this project?")) return;

    showLoader();
    
    setTimeout(() => {
        projects[idx].status = 'Completed';
        localStorage.setItem('n_projects', JSON.stringify(projects));
        hideLoader();
        
        alert("Project certified completely finalized!");
        showProjectProfileView(projId); // Hot reload profile card layer views
    }, 1000);
}

//FUNCTION FOR PRINTING PROJECT DEATAILS
function printProjectProfile(){
    if(proj.status !== 'Completed'){
        alert("You cannot print this project dossier, until project completion");
        return;
    }


}

function startProjectEdit(id) {
    const p = projects.find(x => x.id == id);
    document.getElementById('editId').value = p.id;
    document.getElementById('pName').value = p.name;
    document.getElementById('pBudget').value = p.budget;
    document.getElementById('pStatus').value = p.status;
    document.getElementById('pStart').value = p.start;
    document.getElementById('pEnd').value = p.end;
    if (document.getElementById('pManagerId')) document.getElementById('pManagerId').value = p.managerId || "";
    switchTab('projects');
}

function showLoader() { document.getElementById('loader-overlay').style.display = 'flex'; }
function hideLoader() { document.getElementById('loader-overlay').style.display = 'none'; }

function applyBuffer(action) {
    showLoader();
    setTimeout(() => {
        action();
        hideLoader();
    }, 1000);
}



// THIS IS THE WIRE THAT SAVES YOUR PROJECT

document.body.addEventListener('submit', function(event) {
    if (event.target && event.target.id === 'projForm') {
        event.preventDefault(); // Halt default browser page reload behaviors

        const managerSelect = document.getElementById('pManagerId');
        const managerName = managerSelect.options[managerSelect.selectedIndex] ? managerSelect.options[managerSelect.selectedIndex].text : "Unassigned";
 

        // Determine initial project lifecycle status based on who is creating it
        // Staff creations default to 'Pending Review'. Admin/PM creations go live as 'Planned'
        const initialStatus = (currentAppRole === 'staff') ? 'Pending Review' : 'Planned';


        // 1. Capture form snapshots securely inside the client-side holding state buffer
        temporaryProjectBuffer = {
            id: Date.now(), // Generate absolute unique identity timestamp
            name: document.getElementById('pName').value,
            budget: document.getElementById('pBudget').value,
            status: initialStatus,
            start: document.getElementById('pStart').value,
            end: document.getElementById('pEnd').value,
            managerId: managerSelect.value,
            managerName: managerName, 
            submittedby : loggedInUserId,//this checks for who initiated the project
            reforecast: "" // Initialize blank tactical refocus notes
        };

        // 2. Format and inject properties into the visual modal summary layout card
        document.getElementById('confirmProjectDetails').innerHTML = `
            <div style="border-bottom: 1px dashed #ddd; padding-bottom: 8px; margin-bottom: 4px;">
                <strong>Project Title:</strong> <span style="color: var(--dark); font-weight: 600;">${temporaryProjectBuffer.name.toUpperCase()}</span>
            </div>
            <div><strong>Financial Allocation:</strong> <span style="color: var(--nnpc-green); font-weight: bold;">$${Number(temporaryProjectBuffer.budget).toLocaleString()}</span></div>
            <div><strong>Workflow Status:</strong> <span class="badge badge-pending" style="font-size: 11px; padding: 3px 8px;">${temporaryProjectBuffer.status}</span></div>
            <div><strong>Assigned Oversight (PM):</strong> <span style="color: #333; font-weight: 500;">${temporaryProjectBuffer.managerName}</span></div>
            <div><strong>Execution Timeline Window:</strong> <span style="color: #555; font-size: 13px;">${temporaryProjectBuffer.start} <span style="color:#aaa;">to</span> ${temporaryProjectBuffer.end}</span></div>
        `;

        // 3. Trigger the centered flexbox modal popup view overlay smoothly
        document.getElementById('projectConfirmModal').style.display = 'flex';
    }
});

// Closes verification screen container if user triggers "Modify Details"
function closeProjectReview() {
    document.getElementById('projectConfirmModal').style.display = 'none';
    temporaryProjectBuffer = null; // Flush cache immediately to preserve data sanitation
}

// --- Automated Email Notification Engine ---
function sendSystemEmail(templateId, templateParams) {
    // Replace 'YOUR_SERVICE_ID' with your EmailJS service ID
    emailjs.send("J4Qf9DHlVra8gAUSz", templateId, templateParams)
        .then(() => {
            console.log(" System Notification Email dispatched cleanly.");
        })
        .catch((error) => {
            console.error("Email notification failure:", error);
        });
}

// Global action link listener writing the structural object payload to local registry
document.getElementById('commitProjectBtn')?.addEventListener('click', function() {
    if (!temporaryProjectBuffer) return;

    // Dismiss review modal container popup window and start progress buffer indicator
    document.getElementById('projectConfirmModal').style.display = 'none';
    showLoader();

    setTimeout(() => {
        // Construct clean entity record structure stripped of unnecessary UI text fields
        const finalProjectRecord = {
            id: temporaryProjectBuffer.id,
            name: temporaryProjectBuffer.name,
            budget: temporaryProjectBuffer.budget,
            status: temporaryProjectBuffer.status,
            start: temporaryProjectBuffer.start,
            end: temporaryProjectBuffer.end,
            managerId: temporaryProjectBuffer.managerId,
            submittedby:temporaryProjectBuffer.submittedby,
            reforecast: temporaryProjectBuffer.reforecast
        };
        // 4. Commit new object directly into your runtime storage array
        projects.push(finalProjectRecord);
        localStorage.setItem('n_projects', JSON.stringify(projects));

if (targetedPM && targetedPM.email) {
            sendSystemEmail("template_l12kuc7", {
                to_email: targetedPM.email,
                to_name: targetedPM.name,
                project_title: finalProjectRecord.name.toUpperCase(),
                originator_name: submitterStaff ? submitterStaff.name : "Staff Resource",
                budget: Number(finalProjectRecord.budget).toLocaleString(),
                timeline: `${finalProjectRecord.start} to ${finalProjectRecord.end}`
            });
        }

        // 5. Completely flush creation form layout boxes back to default empty spaces
        const projForm = document.getElementById('projForm');
        if (projForm) projForm.reset();
        
        temporaryProjectBuffer = null; // Clear staging cache reference pointers
        
        hideLoader();
 
        if (finalProjectRecord.status === 'Pending Review') {
            alert("Project request submitted! It will appear in the system once approved by an Admin or PM.");
        } else {
            alert("Project initialized successfully!");
        }

        refreshAllViews(true); // Redraw tables cleanly across the active workspace view tab
    }, 1000); // 1-second delay for professional workspace transaction simulation
});