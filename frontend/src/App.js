import React, { useEffect } from 'react'
import Login from './Login'
import {BrowserRouter, Routes, Route, useNavigate} from 'react-router-dom'
import Signup from './Signup'
import Home from './Home'
import { clearSession, installSessionExpiryHandler } from './sessionAuth'

function SessionExpiryRedirect() {
  const navigate = useNavigate()

  useEffect(() => {
    const handleExpiredSession = () => {
      clearSession()
      navigate('/', { replace: true })
    }
    window.addEventListener('ncdms-session-expired', handleExpiredSession)
    return () => window.removeEventListener('ncdms-session-expired', handleExpiredSession)
  }, [navigate])

  return null
}

function App() {
  useEffect(() => {
    installSessionExpiryHandler()
  }, [])

  return (
    <BrowserRouter>
      <SessionExpiryRedirect />
      <Routes>
        <Route path='/' element={<Login />}></Route>
        <Route path='/signup' element={<Signup />}></Route>
        <Route path='/home/:role' element={<Home />}></Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App