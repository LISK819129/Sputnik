const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const PROJECTS_FILE = path.join(DATA_DIR, 'projects.json');
const TABS_DIR = path.join(DATA_DIR, 'tabs');
const NOTES_DIR = path.join(DATA_DIR, 'notes');

// Ensure directories exist
function ensureDirectories() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(TABS_DIR)) fs.mkdirSync(TABS_DIR, { recursive: true });
    if (!fs.existsSync(NOTES_DIR)) fs.mkdirSync(NOTES_DIR, { recursive: true });
}

// Projects Management
function loadProjects() {
    ensureDirectories();
    if (!fs.existsSync(PROJECTS_FILE)) {
        return [];
    }
    try {
        const data = fs.readFileSync(PROJECTS_FILE, 'utf8');
        return JSON.parse(data);
    } catch (e) {
        return [];
    }
}

function saveProjects(projects) {
    ensureDirectories();
    fs.writeFileSync(PROJECTS_FILE, JSON.stringify(projects, null, 2));
}

function createProject(name) {
    const projects = loadProjects();
    const newProject = {
        id: Date.now().toString(),
        name: name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    projects.push(newProject);
    saveProjects(projects);
    return newProject;
}

function updateProject(id, updates) {
    const projects = loadProjects();
    const project = projects.find(p => p.id === id);
    if (project) {
        Object.assign(project, updates);
        project.updatedAt = new Date().toISOString();
        saveProjects(projects);
        return project;
    }
    return null;
}

function deleteProject(id) {
    const projects = loadProjects();
    const filtered = projects.filter(p => p.id !== id);
    saveProjects(filtered);
    
    // Delete associated files
    const tabsFile = path.join(TABS_DIR, `${id}.json`);
    const notesFile = path.join(NOTES_DIR, `${id}.md`);
    if (fs.existsSync(tabsFile)) fs.unlinkSync(tabsFile);
    if (fs.existsSync(notesFile)) fs.unlinkSync(notesFile);
    
    return true;
}

// Tabs Management
function loadTabs(projectId) {
    ensureDirectories();
    const tabsFile = path.join(TABS_DIR, `${projectId}.json`);
    if (!fs.existsSync(tabsFile)) {
        return [];
    }
    try {
        const data = fs.readFileSync(tabsFile, 'utf8');
        return JSON.parse(data);
    } catch (e) {
        return [];
    }
}

function saveTabs(projectId, tabs) {
    ensureDirectories();
    const tabsFile = path.join(TABS_DIR, `${projectId}.json`);
    fs.writeFileSync(tabsFile, JSON.stringify(tabs, null, 2));
}

// Notes Management
function loadNotes(projectId) {
    ensureDirectories();
    const notesFile = path.join(NOTES_DIR, `${projectId}.md`);
    if (!fs.existsSync(notesFile)) {
        return '';
    }
    try {
        return fs.readFileSync(notesFile, 'utf8');
    } catch (e) {
        return '';
    }
}

function saveNotes(projectId, notes) {
    ensureDirectories();
    const notesFile = path.join(NOTES_DIR, `${projectId}.md`);
    fs.writeFileSync(notesFile, notes);
}

module.exports = {
    loadProjects,
    createProject,
    updateProject,
    deleteProject,
    loadTabs,
    saveTabs,
    loadNotes,
    saveNotes,
    ensureDirectories
};

