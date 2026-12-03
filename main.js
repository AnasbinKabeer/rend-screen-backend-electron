
const {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  screen,
} = require("electron");

const path = require("path");

app.setName("Screen Caster");

// Window references
let win = null;
let screenWindow = null;

// Audience display state
let screenReady = false;
let pendingBroadcastData = null;

const APP_URL = "http://localhost:3000/";
const PREVIEW_URL = "http://localhost:3000/preview";

const PRELOAD_PATH = path.join(__dirname, "preload.js");
const APP_ICON = path.join(__dirname, "assets", "app-icon.ico");

// --------------------------------------------------
// DISPLAY MANAGEMENT
// --------------------------------------------------

function getAudienceDisplay() {
  const displays = screen.getAllDisplays();
  const primaryDisplay = screen.getPrimaryDisplay();

  // Prefer an external monitor.
  const externalDisplay = displays.find(
    (display) => display.id !== primaryDisplay.id
  );

  // If no external monitor is connected, fall back
  // to the primary monitor.
  return externalDisplay || primaryDisplay;
}

// --------------------------------------------------
// MAIN OPERATOR WINDOW
// --------------------------------------------------

function createWindow() {
  if (win && !win.isDestroyed()) {
    win.focus();
    return;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { x, y, width, height } = primaryDisplay.bounds;

  win = new BrowserWindow({
    x,
    y,
    width,
    height,

    // fullscreen: true,
    // fullscreenable: true,

    show: true,
    backgroundColor: "#ffffff",

    icon: APP_ICON,

    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL(APP_URL);

  // ------------------------------------------------
  // APPLICATION MENU
  // ------------------------------------------------

  const template = [
    {
      label: app.getName(),
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "File",
      submenu: [
        {
          label: "Open Preview",
          click: () => openScreenWindow(),
        },
        {
          label: "Close Preview",
          click: () => closeScreenWindow(),
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forcereload" },
        { type: "separator" },
        { role: "resetzoom" },
        { role: "zoomin" },
        { role: "zoomout" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Settings",
      submenu: [
        { role: "toggledevtools" },
        { type: "separator" },
        { role: "resetzoom" },
        { role: "zoomin" },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));

  // ------------------------------------------------
  // MAIN WINDOW EVENTS
  // ------------------------------------------------

  win.on("closed", () => {
    win = null;

    // Close the audience display when the operator
    // application is closed.
    closeScreenWindow();
  });
}

// --------------------------------------------------
// AUDIENCE DISPLAY WINDOW
// --------------------------------------------------

function openScreenWindow() {
  // Prevent duplicate audience windows.
  if (screenWindow && !screenWindow.isDestroyed()) {
    if (screenWindow.isMinimized()) {
      screenWindow.restore();
    }

    screenWindow.focus();
    return;
  }

  const audienceDisplay = getAudienceDisplay();

  const { x, y, width, height } = audienceDisplay.bounds;

  screenReady = false;

  screenWindow = new BrowserWindow({
    x,
    y,
    width,
    height,

    fullscreen: true,
    fullscreenable: true,

    autoHideMenuBar: true,
    show: true,

    backgroundColor: "#000000",
    icon: APP_ICON,

    webPreferences: {
      preload: PRELOAD_PATH,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Load the audience display.
  screenWindow.loadURL(PREVIEW_URL);

  // ------------------------------------------------
  // PREVIEW READY
  // ------------------------------------------------

  screenWindow.webContents.on("did-finish-load", () => {
    screenReady = true;

    // Send the latest broadcast after the preview
    // has finished loading.
    if (pendingBroadcastData !== null) {
      screenWindow.webContents.send(
        "data-updated",
        pendingBroadcastData
      );

      pendingBroadcastData = null;
    }
  });

  // ------------------------------------------------
  // DEVELOPMENT TOOLS
  // ------------------------------------------------

  if (!app.isPackaged) {
    screenWindow.webContents.openDevTools({
      mode: "detach",
    });
  }

  // ------------------------------------------------
  // KEYBOARD SHORTCUTS
  // ------------------------------------------------

  screenWindow.webContents.on(
    "before-input-event",
    (event, input) => {
      if (
        input.type === "keyDown" &&
        input.key === "F11"
      ) {
        const isFullScreen = screenWindow?.isFullScreen();

        if (screenWindow && !screenWindow.isDestroyed()) {
          screenWindow.setFullScreen(!isFullScreen);
        }

        event.preventDefault();
      }
    }
  );

  // ------------------------------------------------
  // PREVIEW WINDOW CLOSED
  // ------------------------------------------------

  screenWindow.on("closed", () => {
    screenWindow = null;
    screenReady = false;
  });
}

// --------------------------------------------------
// CLOSE AUDIENCE DISPLAY
// --------------------------------------------------

function closeScreenWindow() {
  if (screenWindow && !screenWindow.isDestroyed()) {
    screenWindow.close();
  }
}

// --------------------------------------------------
// BROADCAST IPC
// --------------------------------------------------

ipcMain.on("update-data", (event, data) => {
  // Only accept broadcast commands from the operator
  // window, not from the audience display.
  if (!win || event.sender !== win.webContents) {
    return;
  }

  if (!data || typeof data !== "object") {
    return;
  }

  // Keep the most recent payload if the audience
  // display is not ready yet.
  if (
    !screenWindow ||
    screenWindow.isDestroyed() ||
    !screenReady
  ) {
    pendingBroadcastData = data;
    return;
  }

  screenWindow.webContents.send("data-updated", data);
});

// --------------------------------------------------
// APPLICATION LIFECYCLE
// --------------------------------------------------

app.whenReady().then(() => {
  createWindow();
});

app.on("activate", () => {
  if (!win || win.isDestroyed()) {
    createWindow();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
