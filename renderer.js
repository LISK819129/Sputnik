const { ipcRenderer } = require('electron');

// State
let currentProjectId = null;
let projects = [];
let tabs = [];
let activeTabId = null;
let notesAutoSaveTimer = null;

// DOM Elements
const projectsList = document.getElementById('projects-list');
const newProjectBtn = document.getElementById('new-project-btn');
const projectModal = document.getElementById('project-modal');
const modalTitle = document.getElementById('modal-title');
const projectNameInput = document.getElementById('project-name-input');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
const modalConfirmBtn = document.getElementById('modal-confirm-btn');
const tabsContainer = document.getElementById('tabs-container');
const newTabBtn = document.getElementById('new-tab-btn');
const webviewContainer = document.getElementById('webview-container');
const addressBar = document.getElementById('address-bar');
const backBtn = document.getElementById('back-btn');
const forwardBtn = document.getElementById('forward-btn');
const reloadBtn = document.getElementById('reload-btn');
const notesEditor = document.getElementById('notes-editor');
const notesStatus = document.getElementById('notes-status');

// Initialize
async function init() {
    await loadProjects();
    setupEventListeners();
    
    // Auto-create default project if none exist
    if (projects.length === 0) {
        const defaultProject = await ipcRenderer.invoke('projects:create', 'My First Project');
        projects.push(defaultProject);
        await openProject(defaultProject.id);
    } else {
        // Open first project
        await openProject(projects[0].id);
    }
    
    renderProjects();
}

// Projects Management
async function loadProjects() {
    projects = await ipcRenderer.invoke('projects:load');
}

function renderProjects() {
    projectsList.innerHTML = '';
    projects.forEach(project => {
        const projectItem = document.createElement('div');
        projectItem.className = `project-item ${project.id === currentProjectId ? 'active' : ''}`;
        projectItem.innerHTML = `
            <span class="project-item-name" title="${project.name}">${project.name}</span>
            <div class="project-item-actions">
                <button class="project-action-btn" onclick="event.stopPropagation(); renameProject('${project.id}')" title="Rename">✎</button>
                <button class="project-action-btn" onclick="event.stopPropagation(); deleteProject('${project.id}')" title="Delete">×</button>
            </div>
        `;
        projectItem.addEventListener('click', () => openProject(project.id));
        projectsList.appendChild(projectItem);
    });
}

async function openProject(projectId) {
    // Save current project data before switching
    if (currentProjectId) {
        await saveCurrentProjectData();
    }
    
    currentProjectId = projectId;
    
    // Load project tabs
    const savedTabs = await ipcRenderer.invoke('tabs:load', projectId);
    tabs = savedTabs.length > 0 ? savedTabs : [];
    
    // Load project notes
    const savedNotes = await ipcRenderer.invoke('notes:load', projectId);
    notesEditor.value = savedNotes;
    
    // Render tabs
    renderTabs();
    
    // Restore tabs or create default
    if (tabs.length > 0) {
        tabs.forEach(tab => {
            createWebview(tab.id, tab.url, false);
        });
        // Activate first tab
        if (tabs.length > 0) {
            switchToTab(tabs[0].id);
        }
    } else {
        // Create default tab
        createNewTab();
    }
    
    renderProjects();
}

async function createNewProject() {
    showProjectModal('New Project', '', async (name) => {
        if (!name.trim()) return;
        const project = await ipcRenderer.invoke('projects:create', name.trim());
        projects.push(project);
        renderProjects();
        await openProject(project.id);
    });
}

async function renameProject(projectId) {
    const project = projects.find(p => p.id === projectId);
    if (!project) return;
    
    showProjectModal('Rename Project', project.name, async (name) => {
        if (!name.trim()) return;
        await ipcRenderer.invoke('projects:update', projectId, { name: name.trim() });
        await loadProjects();
        renderProjects();
    });
}

async function deleteProject(projectId) {
    if (projects.length === 1) {
        alert('Cannot delete the last project. Please create another project first.');
        return;
    }
    
    if (confirm('Are you sure you want to delete this project? All tabs and notes will be lost.')) {
        await ipcRenderer.invoke('projects:delete', projectId);
        projects = projects.filter(p => p.id !== projectId);
        
        // If deleted project was active, switch to another
        if (currentProjectId === projectId) {
            if (projects.length > 0) {
                await openProject(projects[0].id);
            }
        } else {
            renderProjects();
        }
    }
}

function showProjectModal(title, initialValue, onConfirm) {
    modalTitle.textContent = title;
    projectNameInput.value = initialValue;
    projectModal.classList.add('show');
    projectNameInput.focus();
    projectNameInput.select();
    
    const handleConfirm = async () => {
        await onConfirm(projectNameInput.value);
        projectModal.classList.remove('show');
        modalConfirmBtn.removeEventListener('click', handleConfirm);
        modalCancelBtn.removeEventListener('click', handleCancel);
        projectNameInput.removeEventListener('keypress', handleKeyPress);
    };
    
    const handleCancel = () => {
        projectModal.classList.remove('show');
        modalConfirmBtn.removeEventListener('click', handleConfirm);
        modalCancelBtn.removeEventListener('click', handleCancel);
        projectNameInput.removeEventListener('keypress', handleKeyPress);
    };
    
    const handleKeyPress = (e) => {
        if (e.key === 'Enter') {
            handleConfirm();
        } else if (e.key === 'Escape') {
            handleCancel();
        }
    };
    
    modalConfirmBtn.addEventListener('click', handleConfirm);
    modalCancelBtn.addEventListener('click', handleCancel);
    projectNameInput.addEventListener('keypress', handleKeyPress);
}

// Tab Management
function createNewTab(url = null) {
    const tabId = Date.now().toString();
    const tabUrl = url || 'https://www.google.com';
    
    const tab = {
        id: tabId,
        url: tabUrl,
        title: 'New Tab',
        timestamp: new Date().toISOString()
    };
    
    tabs.push(tab);
    renderTabs();
    createWebview(tabId, tabUrl, true);
    switchToTab(tabId);
    saveTabs();
}

function createWebview(tabId, url, shouldNavigate = true) {
    // Check if webview already exists
    const existing = document.getElementById(`webview-${tabId}`);
    if (existing) {
        return existing;
    }
    
    const wrapper = document.createElement('div');
    wrapper.className = 'webview-wrapper';
    wrapper.id = `webview-wrapper-${tabId}`;
    
    const webview = document.createElement('webview');
    webview.id = `webview-${tabId}`;
    webview.src = url;
    webview.allowpopups = true;
    
    wrapper.appendChild(webview);
    webviewContainer.appendChild(wrapper);
    
    // Setup webview event listeners
    setupWebviewEvents(webview, tabId);
    
    return webview;
}

function setupWebviewEvents(webview, tabId) {
    webview.addEventListener('did-start-loading', () => {
        const tab = tabs.find(t => t.id === tabId);
        if (tab) {
            tab.title = 'Loading...';
            renderTabs();
        }
        if (tabId === activeTabId) {
            isLoadingState = true;
            updateReloadButton();
        }
    });
    
    webview.addEventListener('did-stop-loading', () => {
        const tab = tabs.find(t => t.id === tabId);
        if (tab && tabId === activeTabId) {
            addressBar.value = webview.getURL();
            updateNavigationButtons();
        }
        if (tabId === activeTabId) {
            isLoadingState = false;
            updateReloadButton();
        }
    });
    
    webview.addEventListener('page-title-updated', (e) => {
        const tab = tabs.find(t => t.id === tabId);
        if (tab) {
            tab.title = e.title || 'New Tab';
            tab.url = webview.getURL();
            renderTabs();
        }
        if (tabId === activeTabId) {
            document.title = `${e.title || 'New Tab'} - Sputnik Researcher`;
        }
    });
    
    webview.addEventListener('did-navigate', () => {
        const tab = tabs.find(t => t.id === tabId);
        if (tab) {
            tab.url = webview.getURL();
            saveTabs();
        }
        if (tabId === activeTabId) {
            addressBar.value = webview.getURL();
            updateNavigationButtons();
        }
    });
    
    webview.addEventListener('did-navigate-in-page', () => {
        const tab = tabs.find(t => t.id === tabId);
        if (tab) {
            tab.url = webview.getURL();
            saveTabs();
        }
        if (tabId === activeTabId) {
            addressBar.value = webview.getURL();
        }
    });
}

function switchToTab(tabId) {
    activeTabId = tabId;
    
    // Update tab UI
    document.querySelectorAll('.tab-item').forEach(tab => {
        tab.classList.remove('active');
    });
    const tabElement = document.querySelector(`[data-tab-id="${tabId}"]`);
    if (tabElement) {
        tabElement.classList.add('active');
    }
    
    // Update webview visibility
    document.querySelectorAll('.webview-wrapper').forEach(wrapper => {
        wrapper.classList.remove('active');
    });
    const webviewWrapper = document.getElementById(`webview-wrapper-${tabId}`);
    if (webviewWrapper) {
        webviewWrapper.classList.add('active');
    } else {
        // Create webview if it doesn't exist
        const tab = tabs.find(t => t.id === tabId);
        if (tab) {
            createWebview(tabId, tab.url, false);
        }
    }
    
    // Update address bar and navigation
    const tab = tabs.find(t => t.id === tabId);
    if (tab) {
        const webview = document.getElementById(`webview-${tabId}`);
        if (webview) {
            addressBar.value = webview.getURL() || tab.url;
            updateNavigationButtons();
            document.title = `${tab.title} - Sputnik Researcher`;
        }
    }
}

function closeTab(tabId) {
    if (tabs.length === 1) {
        // Can't close last tab, create a new one first
        createNewTab();
    }
    
    tabs = tabs.filter(t => t.id !== tabId);
    
    // Remove webview
    const wrapper = document.getElementById(`webview-wrapper-${tabId}`);
    if (wrapper) {
        wrapper.remove();
    }
    
    // Switch to another tab if needed
    if (activeTabId === tabId) {
        if (tabs.length > 0) {
            switchToTab(tabs[tabs.length - 1].id);
        }
    }
    
    renderTabs();
    saveTabs();
}

function renderTabs() {
    tabsContainer.innerHTML = '';
    tabs.forEach(tab => {
        const tabElement = document.createElement('div');
        tabElement.className = `tab-item ${tab.id === activeTabId ? 'active' : ''}`;
        tabElement.setAttribute('data-tab-id', tab.id);
        tabElement.innerHTML = `
            <span class="tab-title" title="${tab.title}">${tab.title}</span>
            <button class="tab-close" onclick="event.stopPropagation(); closeTab('${tab.id}')">×</button>
        `;
        tabElement.addEventListener('click', () => switchToTab(tab.id));
        tabsContainer.appendChild(tabElement);
    });
}

async function saveTabs() {
    if (!currentProjectId) return;
    
    // Update timestamps
    tabs.forEach(tab => {
        tab.updatedAt = new Date().toISOString();
    });
    
    await ipcRenderer.invoke('tabs:save', currentProjectId, tabs);
}

async function saveCurrentProjectData() {
    if (!currentProjectId) return;
    await saveTabs();
}

// Navigation
function getActiveWebview() {
    if (!activeTabId) return null;
    return document.getElementById(`webview-${activeTabId}`);
}

function updateNavigationButtons() {
    const webview = getActiveWebview();
    if (webview) {
        backBtn.disabled = !webview.canGoBack();
        forwardBtn.disabled = !webview.canGoForward();
    } else {
        backBtn.disabled = true;
        forwardBtn.disabled = true;
    }
}

let isLoadingState = false;

function updateReloadButton() {
    if (isLoadingState) {
        reloadBtn.textContent = '✕';
    } else {
        reloadBtn.textContent = '⟳';
    }
}

function navigateToUrl(url) {
    let finalUrl = url.trim();
    
    if (!finalUrl.match(/^https?:\/\//)) {
        if (finalUrl.includes('.') || finalUrl === 'localhost') {
            finalUrl = 'https://' + finalUrl;
        } else {
            finalUrl = 'https://www.google.com/search?q=' + encodeURIComponent(finalUrl);
        }
    }
    
    const webview = getActiveWebview();
    if (webview) {
        webview.src = finalUrl;
    }
}

// Notes Management
function setupNotesAutoSave() {
    let saveTimeout = null;
    
    notesEditor.addEventListener('input', () => {
        clearTimeout(saveTimeout);
        notesStatus.textContent = 'Saving...';
        notesStatus.classList.add('saving');
        
        saveTimeout = setTimeout(async () => {
            if (currentProjectId) {
                await ipcRenderer.invoke('notes:save', currentProjectId, notesEditor.value);
                notesStatus.textContent = 'Saved';
                notesStatus.classList.remove('saving');
            }
        }, 2000); // Auto-save after 2 seconds
    });
}

// Event Listeners
function setupEventListeners() {
    // Projects
    newProjectBtn.addEventListener('click', createNewProject);
    
    // Tabs
    newTabBtn.addEventListener('click', () => createNewTab());
    
    // Navigation
    backBtn.addEventListener('click', () => {
        const webview = getActiveWebview();
        if (webview && webview.canGoBack()) {
            webview.goBack();
        }
    });
    
    forwardBtn.addEventListener('click', () => {
        const webview = getActiveWebview();
        if (webview && webview.canGoForward()) {
            webview.goForward();
        }
    });
    
    reloadBtn.addEventListener('click', () => {
        const webview = getActiveWebview();
        if (webview) {
            if (isLoadingState) {
                webview.stop();
                isLoadingState = false;
                updateReloadButton();
            } else {
                webview.reload();
            }
        }
    });
    
    addressBar.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            navigateToUrl(addressBar.value);
        }
    });
    
    // Notes
    setupNotesAutoSave();
    
    // Auto-save tabs periodically
    setInterval(() => {
        if (currentProjectId && tabs.length > 0) {
            saveTabs();
        }
    }, 5000); // Save every 5 seconds
    
    // Update navigation buttons periodically
    setInterval(() => {
        updateNavigationButtons();
        updateReloadButton();
    }, 100);
}

// Global functions for inline event handlers
window.renameProject = renameProject;
window.deleteProject = deleteProject;
window.switchToTab = switchToTab;
window.closeTab = closeTab;

// Save data on window close
window.addEventListener('beforeunload', async () => {
    await saveCurrentProjectData();
});

// Initialize app
init();
