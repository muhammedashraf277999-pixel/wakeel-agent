// On a computer only the look and language are kept here. Keys and passwords stay in the main process.
export const getSecret = async (k: string) => localStorage.getItem(k)
export const setSecret = async (k: string, v: string) => localStorage.setItem(k, v)
export const delSecret = async (k: string) => localStorage.removeItem(k)
