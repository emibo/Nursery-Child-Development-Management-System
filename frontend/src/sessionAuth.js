import axios from 'axios'

let interceptorInstalled = false

export function clearSession() {
  sessionStorage.removeItem('ncdmsUser')
  sessionStorage.removeItem('ncdmsToken')
  sessionStorage.removeItem('ncdmsExpiresAt')
}

export function expireSession() {
  clearSession()
  window.dispatchEvent(new Event('ncdms-session-expired'))
}

export function installSessionExpiryHandler() {
  if (interceptorInstalled || !axios.interceptors?.response) return
  interceptorInstalled = true

  axios.interceptors.response.use(
    response => response,
    error => {
      if (error.response?.status === 401 && sessionStorage.getItem('ncdmsToken')) {
        expireSession()
      }
      return Promise.reject(error)
    }
  )
}
