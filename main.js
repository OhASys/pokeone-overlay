const { app, BrowserWindow } = require('electron');
const path = require('path');
const { exec } = require('child_process');
const activeWin = require('active-win');
const { autoUpdater } = require('electron-updater');

let mainWindow;
let overlayWindow;
let isGameRunning = false;
let isLoggedIn = false;

console.log('=== App Started ===');

// Check if PokeOne is running and is active window
async function checkGameRunning() {
  // First check if game is running
  exec('tasklist /FI "IMAGENAME eq pokeone.exe" /FO CSV /NH', async (err, stdout, stderr) => {
    const wasRunning = isGameRunning;
    isGameRunning = stdout.toLowerCase().includes('pokeone.exe');
    
    if (!isGameRunning) {
      // Game not running at all
      if (wasRunning && overlayWindow) {
        console.log('Game closed completely! Hiding overlay...');
        hideOverlay();
      }
      return;
    }
    
    // Game is running, now check if it's the active window
    try {
      const activeWindow = await activeWin();
      const activeProcessName = activeWindow ? activeWindow.owner.name.toLowerCase() : '';
      
      // Consider both PokeOne AND Electron (overlay) as "game active"
      const isGameActive = activeProcessName.includes('pokeone') || activeProcessName.includes('electron');
      
      console.log('Game running:', isGameRunning, 'Active process:', activeProcessName, 'Game active:', isGameActive);
      
      // Show overlay only if game is active
      if (isGameActive && isLoggedIn && !overlayWindow) {
        console.log('Game is active! Creating overlay...');
        showOverlay();
      }
      // Hide overlay if game is not active
      else if (!isGameActive && overlayWindow && overlayWindow.isVisible()) {
        console.log('Switched away from game, hiding overlay...');
        overlayWindow.hide();
      }
      // Show overlay again if game becomes active
      else if (isGameActive && overlayWindow && !overlayWindow.isVisible()) {
        console.log('Back to game! Showing overlay...');
        overlayWindow.show();
        overlayWindow.setAlwaysOnTop(true, 'screen-saver');
      }
    } catch (error) {
      console.error('Error checking active window:', error);
    }
  });
}


function createLoginWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 500,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    frame: true,
    resizable: false
  });

  mainWindow.loadFile('login.html');
  
  mainWindow.on('closed', () => {
    mainWindow = null;
    if (!isLoggedIn) {
      console.log('Login window closed without login - quitting app');
      app.quit();
    }
  });
}

function showOverlay() {
  if (overlayWindow) {
    console.log('Overlay already exists, just showing it');
    overlayWindow.show();
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    return;
  }

  console.log('Creating new overlay window...');
  
  // Get screen size to position on right side
  const { screen } = require('electron');
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: screenWidth } = primaryDisplay.workAreaSize;
  
  const overlayWidth = 320;
  const overlayHeight = 500;
  
  overlayWindow = new BrowserWindow({
    width: overlayWidth,
    height: overlayHeight,
    x: screenWidth - overlayWidth - 10,
    y: 160,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  overlayWindow.loadFile('overlay.html');
  overlayWindow.setIgnoreMouseEvents(false);
  console.log('Overlay window created and shown!');
  
  overlayWindow.on('closed', () => {
    console.log('Overlay window closed');
    overlayWindow = null;
  });
  
  overlayWindow.on('blur', () => {
    console.log('Overlay lost focus, keeping on top...');
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  });
}

function hideOverlay() {
  if (overlayWindow) {
    console.log('Hiding overlay');
    overlayWindow.hide();
  }
}

app.whenReady().then(() => {
  console.log('App ready, creating login window...');
  createLoginWindow();
  
  // Check for updates
  autoUpdater.checkForUpdatesAndNotify();
  
  // Check for game every 3 seconds
  console.log('Starting game detection interval...');
  setInterval(checkGameRunning, 1000);
});



app.on('window-all-closed', () => {
  console.log('All windows closed');
  // Don't quit if user is logged in (waiting for game)
  if (!isLoggedIn && process.platform !== 'darwin') {
    console.log('Not logged in, quitting app...');
    app.quit();
  } else if (isLoggedIn) {
    console.log('Logged in, keeping app running in background...');
  }
});

// Export functions for IPC
const { ipcMain } = require('electron');

ipcMain.on('login-success', () => {
  console.log('=== LOGIN SUCCESSFUL ===');
  isLoggedIn = true;
  console.log('isLoggedIn set to:', isLoggedIn);
  if (mainWindow) {
    mainWindow.close();
  }
  console.log('Checking if game is already running...');
  if (isGameRunning) {
    console.log('Game is running, showing overlay now!');
    showOverlay();
  } else {
    console.log('Game not running yet, waiting...');
  }
});

ipcMain.on('minimize-overlay', () => {
  console.log('Minimize overlay requested');
  if (overlayWindow) {
	const { screen } = require('electron');
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth } = primaryDisplay.workAreaSize;
    overlayWindow.setSize(120, 40);
    overlayWindow.setPosition(screenWidth - 320 - 10, 160);
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  }
});

ipcMain.on('maximize-overlay', () => {
  console.log('Maximize overlay requested');
  if (overlayWindow) {
    const { screen } = require('electron');
    const primaryDisplay = screen.getPrimaryDisplay();
    const { width: screenWidth } = primaryDisplay.workAreaSize;
    
    overlayWindow.setSize(320, 500);
    overlayWindow.setPosition(screenWidth - 320 - 10, 160);
    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  }
});