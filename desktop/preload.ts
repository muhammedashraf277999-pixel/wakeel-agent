import { contextBridge, ipcRenderer } from 'electron'
contextBridge.exposeInMainWorld('wakeel', { call: (method: string, path: string, body?: unknown) => ipcRenderer.invoke('call', method, path, body) })
