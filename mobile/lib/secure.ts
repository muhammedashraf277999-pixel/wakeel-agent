import * as SecureStore from 'expo-secure-store'
// Backed by the Android Keystore.
const opts = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
export const getSecret = (k: string) => SecureStore.getItemAsync(k, opts)
export const setSecret = (k: string, v: string) => SecureStore.setItemAsync(k, v, opts)
export const delSecret = (k: string) => SecureStore.deleteItemAsync(k, opts)
