import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { getRoleFromSlug, getRolePath } from './roleRoutes'
import RoleDashboard from './RoleDashboard'
import { clearSession, expireSession } from './sessionAuth'
import './Style.css'

function Home() {
  const { role: roleSlug } = useParams()
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const role = getRoleFromSlug(roleSlug)

  useEffect(() => {
    let storedUser
    try {
      storedUser = JSON.parse(sessionStorage.getItem('ncdmsUser') || 'null')
    } catch {
      sessionStorage.removeItem('ncdmsUser')
    }

    if (!role || !sessionStorage.getItem('ncdmsToken') || storedUser?.role !== role || getRolePath(storedUser?.role) !== `/home/${roleSlug}`) {
      navigate('/', { replace: true })
      return
    }

    setUser(storedUser)
  }, [navigate, role, roleSlug])

  useEffect(() => {
    const expiresAt = Number(sessionStorage.getItem('ncdmsExpiresAt'))
    if (!expiresAt) return undefined

    const expireIn = expiresAt - Date.now()
    if (expireIn <= 0) {
      expireSession()
      return undefined
    }

    const timeoutId = window.setTimeout(expireSession, expireIn)
    return () => window.clearTimeout(timeoutId)
  }, [role, roleSlug])

  const handleSignOut = async () => {
    const token = sessionStorage.getItem('ncdmsToken')
    if (token) {
      try {
        await axios.post('http://localhost:8081/logout', null, {
          headers: { Authorization: `Bearer ${token}` }
        })
      } catch (error) {
        console.error('Unable to revoke sign-out session:', error)
      }
    }
    clearSession()
    navigate('/', { replace: true })
  }

  if (!user || !role) {
    return null
  }

  return (
    <RoleDashboard role={role} user={user} onSignOut={handleSignOut} />
  )
}

export default Home