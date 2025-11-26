const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const dataStorage = require('./data-storage');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    backgroundColor: '#1b1b1b',
    autoHideMenuBar: true, // Hide the menu bar
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true
    },
    icon: (() => {
      const iconPath = path.join(__dirname, 'assets', 'icon.ico');
      if (fs.existsSync(iconPath)) {
        return iconPath;
      }
      // Try alternate locations or use default
      return undefined;
    })()
  });
  
  // Remove default menu completely
  mainWindow.setMenuBarVisibility(false);

  mainWindow.loadFile('index.html');

  // Open DevTools in development
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(() => {
  dataStorage.ensureDirectories();
  
  // Remove application menu completely
  const { Menu } = require('electron');
  Menu.setApplicationMenu(null);
  
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Projects IPC handlers
ipcMain.handle('projects:load', async () => {
  return dataStorage.loadProjects();
});

ipcMain.handle('projects:create', async (event, name) => {
  return dataStorage.createProject(name);
});

ipcMain.handle('projects:update', async (event, id, updates) => {
  return dataStorage.updateProject(id, updates);
});

ipcMain.handle('projects:delete', async (event, id) => {
  return dataStorage.deleteProject(id);
});

// Tabs IPC handlers
ipcMain.handle('tabs:load', async (event, projectId) => {
  return dataStorage.loadTabs(projectId);
});

ipcMain.handle('tabs:save', async (event, projectId, tabs) => {
  dataStorage.saveTabs(projectId, tabs);
  return true;
});

// Notes IPC handlers
ipcMain.handle('notes:load', async (event, projectId) => {
  return dataStorage.loadNotes(projectId);
});

ipcMain.handle('notes:save', async (event, projectId, notes) => {
  dataStorage.saveNotes(projectId, notes);
  return true;
});

