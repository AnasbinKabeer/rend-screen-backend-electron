// const { contextBridge, ipcRenderer } = require("electron");

// contextBridge.exposeInMainWorld("electron", {
//   send: (channel, data) => {
//     ipcRenderer.send(channel, data);
//   },
//   on: (channel, callback) => {
//     ipcRenderer.on(channel, (event, data) => callback(data));
//   },
// });


const { contextBridge, ipcRenderer } = require("electron");

// Only these IPC channels are available to the renderer.
const SEND_CHANNELS = [
  "update-data",
];

const RECEIVE_CHANNELS = [
  "data-updated",
];

contextBridge.exposeInMainWorld("electron", {
  // Send an approved message to Electron main process.
  send: (channel, data) => {
    if (!SEND_CHANNELS.includes(channel)) {
      console.warn(`Blocked IPC send channel: ${channel}`);
      return;
    }

    ipcRenderer.send(channel, data);
  },

  // Listen to an approved message from Electron main process.
  // Returns an unsubscribe function.
  on: (channel, callback) => {
    if (!RECEIVE_CHANNELS.includes(channel)) {
      console.warn(`Blocked IPC receive channel: ${channel}`);
      return () => { };
    }

    if (typeof callback !== "function") {
      console.warn("IPC listener requires a callback function");
      return () => { };
    }

    const listener = (_event, data) => {
      callback(data);
    };

    ipcRenderer.on(channel, listener);

    // Remove only this specific listener.
    return () => {
      ipcRenderer.removeListener(channel, listener);
    };
  },
});
