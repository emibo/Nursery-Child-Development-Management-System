import React, { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import logo from './images/ncdms_logo.png'

const roleNavigation = {
  Administrator: ['Overview', 'Accounts', 'Children', 'Staff', 'Classes'],
  'Head of Nursery': ['Overview', 'Children', 'Staff', 'Development'],
  'Teacher': ['Observations', 'Portfolios', 'Daily Care', 'Milestones'],
  Parent: ['Overview', 'Child Profile', 'Daily Care', 'Progress']
}

const roleDescriptions = {
  Administrator: 'Manage nursery access, people, and classroom setup.',
  'Head of Nursery': 'Oversee children, staff, and learning across the nursery.',
  'Teacher': 'Capture everyday moments and support each child’s development.',
  Parent: 'Stay connected with your child’s care and learning journey.'
}

const pageContent = {
  Administrator: {
    Overview: {
      title: 'Nursery at a glance',
      description: 'A live view of nursery accounts, staff, and classroom setup.',
      cards: [
        { icon: 'A', title: 'User accounts', detail: 'Review access and account roles.', section: 'Accounts' },
        { icon: 'C', title: 'Children', detail: 'View enrolment and register new children.', section: 'Children' },
        { icon: 'S', title: 'Staff & educators', detail: 'Keep staff information organized.', section: 'Staff' },
        { icon: 'C', title: 'Classes & rooms', detail: 'Manage classroom details and capacity.', section: 'Classes' }
      ]
    },
    Accounts: {
      title: 'User accounts',
      description: 'Account access and role management.',
      records: 'users'
    },
    Children: {
      title: 'Children',
      description: 'View nursery enrolments and register children with their guardian details.',
      records: 'children'
    },
    Staff: {
      title: 'Staff directory',
      description: 'Staff members and their nursery roles.',
      records: 'staff'
    },
    Classes: {
      title: 'Classes & rooms',
      description: 'Classroom assignments and capacity.',
      records: 'classes'
    }
  },
  'Head of Nursery': {
    Overview: {
      title: 'Nursery overview',
      description: 'Keep an eye on children, classroom teams, and development.',
      cards: [
        { icon: 'C', title: 'Children', detail: 'View enrolment and classroom groups.', section: 'Children' },
        { icon: 'T', title: 'Staff team', detail: 'Check the people supporting each room.', section: 'Staff' },
        { icon: 'D', title: 'Development', detail: 'Follow learning and milestone progress.', section: 'Development' }
      ]
    },
    Children: {
      title: 'Children',
      description: 'Children enrolled across nursery classes.',
      records: 'children'
    },
    Staff: {
      title: 'Staff team',
      description: 'Teaching and care teams across the nursery.',
      records: 'staff'
    },
    Development: {
      title: 'Development overview',
      description: 'Learning milestones across the nursery.',
      cards: [
        { icon: 'L', title: 'Language & literacy', detail: 'Communication, words, and early reading.' },
        { icon: 'S', title: 'Social & emotional', detail: 'Relationships, confidence, and self-regulation.' },
        { icon: 'P', title: 'Physical development', detail: 'Movement, coordination, and self-help.' }
      ],
      records: 'assessments'
    }
  },
  'Teacher': {
    Observations: {
      title: 'Quick anecdotal log',
      description: 'Record a learning moment in the nursery observation register.',
      form: true
    },
    Portfolios: {
      title: 'Learner stories & evidence',
      description: 'A child’s observations and portfolio evidence in one place.',
      records: 'portfolios'
    },
    'Daily Care': {
      title: 'Daily care',
      description: 'Record and review the small details of each child’s day.',
      cards: [
        { icon: 'M', title: 'Meals', detail: 'Meal notes and food intake.' },
        { icon: 'N', title: 'Naps', detail: 'Rest times and sleep duration.' },
        { icon: 'W', title: 'Wellbeing', detail: 'Mood, toileting, and care notes.' }
      ],
      form: true,
      records: 'dailyCare'
    },
    Milestones: {
      title: 'Learning milestones',
      description: 'Observe progress across early-years development domains.',
      cards: [
        { icon: 'C', title: 'Cognitive', detail: 'Thinking and problem-solving.' },
        { icon: 'L', title: 'Language', detail: 'Communication and expression.' },
        { icon: 'S', title: 'Social & emotional', detail: 'Relationships and self-awareness.' },
        { icon: 'P', title: 'Physical', detail: 'Movement and coordination.' }
      ],
      records: 'assessments'
    }
  },
  Parent: {
    Overview: {
      title: 'Your child’s day',
      description: 'Care notes, learning moments, and milestones—all in one place.',
      cards: [
        { icon: 'D', title: 'Daily care', detail: 'Meals, rest, and wellbeing updates.', section: 'Daily Care' },
        { icon: 'S', title: 'Learning progress', detail: 'See milestones and recent achievements.', section: 'Progress' },
        { icon: 'C', title: 'Child profile', detail: 'View your child’s nursery information.', section: 'Child Profile' }
      ],
      records: 'children'
    },
    'Child Profile': {
      title: 'Child profile',
      description: 'Your child’s nursery details and classroom.',
      records: 'children'
    },
    'Daily Care': {
      title: 'Daily care updates',
      description: 'A gentle recap of meals, rest, and wellbeing.',
      cards: [
        { icon: 'M', title: 'Meals', detail: 'Food and mealtime updates.' },
        { icon: 'N', title: 'Rest', detail: 'Nap and rest-time updates.' },
        { icon: 'W', title: 'Wellbeing', detail: 'Mood and daily care notes.' }
      ],
      records: 'dailyCare'
    },
    Progress: {
      title: 'Learning progress',
      description: 'Celebrate the skills and milestones your child is developing.',
      records: 'progress'
    }
  }
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(date)
}

function getDayGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function dateInputValue(value) {
  if (!value) return ''
  if (typeof value === 'string') return value.slice(0, 10)
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

function getRecordRows(role, section, data) {
  if (!data) return []

  if (section === 'Accounts') {
    return data.users.map(record => ({
      id: record.userId,
      title: record.fullName || record.name,
      meta: `${record.role} · ${record.email || 'No email provided'}`,
      photoData: record.photoData,
      showAccount: true,
      badge: Number(record.isActive) ? 'Active' : 'Inactive'
    }))
  }
  if (section === 'Staff') {
    return data.staff.map(record => ({
      id: record.staffId,
      title: `${record.firstName} ${record.lastName}`,
      meta: `${record.staffType} · ${record.staffNo}`,
      summary: [record.email, record.phone].filter(Boolean).join(' · '),
      badge: record.status
    }))
  }
  if (section === 'Classes') {
    return data.classes.map(record => ({
      id: record.classId,
      title: record.className,
      meta: [record.ageBand, `${record.childCount} children`].filter(Boolean).join(' · '),
      summary: [
        record.teacherName && `Teacher: ${record.teacherName}`,
        record.assistantName && `Assistant: ${record.assistantName}`,
        record.capacity && `Capacity: ${record.capacity}`
      ].filter(Boolean).join(' · ')
    }))
  }
  if (section === 'Children' || section === 'Child Profile' || (section === 'Overview' && role === 'Parent')) {
    return data.children.map(record => ({
      id: record.childId,
      title: `${record.firstName} ${record.lastName}`,
      meta: [
        record.registrationNo && `Registration: ${record.registrationNo}`,
        record.className,
        record.ageBand,
        `Born ${formatDate(record.dateOfBirth)}`
      ].filter(Boolean).join(' · '),
      photoData: record.photoData,
      showPhoto: true,
      summary: [
        record.homeLanguage && `Home language: ${record.homeLanguage}`,
        record.dietaryNeeds && `Dietary needs: ${record.dietaryNeeds}`,
        record.medicalNotes && `Care note: ${record.medicalNotes}`
      ].filter(Boolean).join(' · '),
      badge: record.status
    }))
  }
  if (section === 'Observations') {
    return data.observations.map(record => ({
      id: record.observationId,
      title: record.childName,
      meta: [formatDate(record.observationDate), record.domainName, record.setting].filter(Boolean).join(' · '),
      summary: [record.narrative, record.nextSteps && `Next steps: ${record.nextSteps}`].filter(Boolean).join(' ')
    }))
  }
  if (section === 'Portfolios') {
    return data.portfolios.map(record => ({
      id: record.portfolioId,
      title: record.title || record.itemType,
      meta: [record.childName, formatDate(record.dateCreated), record.domainName].filter(Boolean).join(' · '),
      summary: record.caregiverNote,
      badge: record.itemType
    }))
  }
  if (section === 'Daily Care') {
    return data.dailyCare.map(record => ({
      id: record.logId,
      title: record.childName,
      meta: [formatDate(record.logDate), record.careGiverName && `Care giver: ${record.careGiverName}`].filter(Boolean).join(' · '),
      summary: [
        record.mealsTaken && `Meals: ${record.mealsTaken}`,
        record.napMinutes != null && `Nap: ${record.napMinutes} min`,
        record.mood && `Mood: ${record.mood}`,
        record.toiletingNotes
      ].filter(Boolean).join(' · ')
    }))
  }
  if (section === 'Milestones') {
    return data.assessments.length
      ? data.assessments.map(record => ({
          id: record.assessmentId,
          title: record.milestone,
          meta: [record.childName, record.domainName, formatDate(record.assessmentDate)].filter(Boolean).join(' · '),
          summary: record.evidence,
          badge: record.rating
        }))
      : data.milestones.map(record => ({
          id: record.milestoneId,
          title: record.milestoneText,
          meta: [record.domainName, record.ageBand].filter(Boolean).join(' · '),
          summary: record.indicator,
          badge: 'Not assessed'
        }))
  }
  if (section === 'Development') {
    const assessments = data.assessments.map(record => ({
      id: `assessment-${record.assessmentId}`,
      title: record.milestone,
      meta: [record.childName, record.domainName, formatDate(record.assessmentDate)].filter(Boolean).join(' · '),
      summary: record.evidence,
      badge: record.rating
    }))
    const activities = data.activities.map(record => ({
      id: `activity-${record.activityId}`,
      title: record.activityName,
      meta: [record.className, record.domainName, formatDate(record.activityDate)].filter(Boolean).join(' · '),
      summary: record.description
    }))
    const referrals = data.referrals.map(record => ({
      id: `referral-${record.referralId}`,
      title: record.childName,
      meta: [record.domainName, formatDate(record.referralDate)].filter(Boolean).join(' · '),
      summary: record.concern,
      badge: record.status
    }))
    return [...assessments, ...activities, ...referrals]
  }
  if (section === 'Progress') {
    const reports = data.reports.map(record => ({
      id: `report-${record.reportId}`,
      title: `${record.childName} · ${record.termName}`,
      meta: [record.academicYear, formatDate(record.issuedDate)].filter(Boolean).join(' · '),
      summary: [
        record.overallComment,
        record.strengths && `Strengths: ${record.strengths}`,
        record.areasToSupport && `Areas to support: ${record.areasToSupport}`,
        record.homeSuggestions && `At home: ${record.homeSuggestions}`
      ].filter(Boolean).join(' '),
      badge: 'Published'
    }))
    const assessments = data.assessments.map(record => ({
      id: `progress-assessment-${record.assessmentId}`,
      title: record.milestone,
      meta: [record.childName, record.domainName, formatDate(record.assessmentDate)].filter(Boolean).join(' · '),
      summary: record.evidence,
      badge: record.rating
    }))
    const portfolios = data.portfolios.map(record => ({
      id: `progress-portfolio-${record.portfolioId}`,
      title: record.title || record.itemType,
      meta: [record.childName, record.domainName, formatDate(record.dateCreated)].filter(Boolean).join(' · '),
      summary: record.caregiverNote,
      badge: record.itemType
    }))
    return [...reports, ...assessments, ...portfolios]
  }
  return []
}

function getSummaryItems(role, dashboard) {
  const overview = dashboard.overview || {}
  const items = role === 'Administrator'
    ? [['Children', overview.childCount], ['Classes', overview.classCount], ['Staff', overview.staffCount], ['Accounts', overview.accountCount]]
    : role === 'Head of Nursery'
      ? [['Children', overview.childCount], ['Classes', overview.classCount], ['Staff', overview.staffCount], ['Observations', overview.observationCount]]
      : role === 'Teacher'
        ? [['My children', overview.childCount], ['Observations', overview.observationCount], ['Daily care logs', overview.dailyCareCount], ['Portfolios', overview.portfolioCount]]
        : [['Linked children', overview.childCount], ['Daily care updates', overview.dailyCareCount], ['Learning records', overview.assessmentCount], ['Portfolio items', overview.portfolioCount]]
  return items.map(([label, value]) => ({ label, value: value ?? 0 }))
}

function RoleDashboard({ role, user, onSignOut }) {
  const navigation = roleNavigation[role]
  const [activeSection, setActiveSection] = useState(navigation[0])
  const [dashboard, setDashboard] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitMessage, setSubmitMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isChildFormOpen, setIsChildFormOpen] = useState(false)
  const [editingChild, setEditingChild] = useState(null)
  const [selectedChild, setSelectedChild] = useState(null)
  const [selectedAccount, setSelectedAccount] = useState(null)
  const [accountPhotoData, setAccountPhotoData] = useState('')
  const [accountPhotoPreview, setAccountPhotoPreview] = useState('')
  const [editingAccount, setEditingAccount] = useState(null)
  const [childPhotoData, setChildPhotoData] = useState('')
  const [childPhotoPreview, setChildPhotoPreview] = useState('')
  const page = pageContent[role][activeSection]
  const token = sessionStorage.getItem('ncdmsToken')
  const displayName = user.full_name || user.name
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('')

  const loadDashboard = useCallback(async () => {
    const response = await axios.get('http://localhost:8081/api/dashboard', {
      headers: { Authorization: 'Bearer ' + token }
    })
    setDashboard(response.data)
  }, [token])

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setLoadError('')
    axios.get('http://localhost:8081/api/dashboard', {
      headers: { Authorization: 'Bearer ' + token }
    })
      .then(response => {
        if (active) setDashboard(response.data)
      })
      .catch(error => {
        if (active) {
          setLoadError(error.response?.data?.message || 'Unable to load nursery records. Please try again.')
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
  }, [token])

  const handleRecordSubmit = async event => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setSubmitError('')
    setSubmitMessage('')
    setIsSubmitting(true)

    const isObservation = activeSection === 'Observations'
    const payload = isObservation
      ? {
          childId: Number(formData.get('childId')),
          domainId: formData.get('domainId') ? Number(formData.get('domainId')) : null,
          setting: formData.get('setting'),
          narrative: formData.get('narrative'),
          nextSteps: formData.get('nextSteps')
        }
      : {
          childId: Number(formData.get('childId')),
          mealsTaken: formData.get('mealsTaken') || null,
          napMinutes: formData.get('napMinutes') ? Number(formData.get('napMinutes')) : null,
          toiletingNotes: formData.get('toiletingNotes'),
          mood: formData.get('mood') || null
        }

    try {
      const endpoint = isObservation ? '/api/observations' : '/api/daily-care'
      await axios.post(`http://localhost:8081${endpoint}`, payload, {
        headers: { Authorization: 'Bearer ' + token }
      })
      form.reset()
      setSubmitMessage(isObservation ? 'Observation saved to nursery records.' : 'Daily care record saved.')
      try {
        await loadDashboard()
      } catch (error) {
        setLoadError(error.response?.data?.message || 'The record was saved, but the latest records could not be reloaded.')
      }
    } catch (error) {
      setSubmitError(error.response?.data?.message || 'Unable to save this record. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChildRegistration = async event => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setSubmitError('')
    setSubmitMessage('')
    setIsSubmitting(true)

    const classId = formData.get('classId')
    const parentUserId = formData.get('parentUserId')
    const payload = {
      firstName: formData.get('firstName'),
      lastName: formData.get('lastName'),
      dateOfBirth: formData.get('dateOfBirth'),
      gender: formData.get('gender'),
      classId: classId ? Number(classId) : null,
      dateJoined: formData.get('dateJoined'),
      homeLanguage: formData.get('homeLanguage'),
      dietaryNeeds: formData.get('dietaryNeeds'),
      medicalNotes: formData.get('medicalNotes'),
      photoData: childPhotoData || editingChild?.photoData || undefined,
      ...(editingChild ? { status: formData.get('status') } : {}),
      guardianName: formData.get('guardianName'),
      relationship: formData.get('relationship'),
      guardianPhone: formData.get('guardianPhone'),
      guardianEmail: formData.get('guardianEmail'),
      parentUserId: parentUserId ? Number(parentUserId) : null
    }

    try {
      const request = editingChild
        ? axios.put(`http://localhost:8081/api/children/${editingChild.childId}`, payload, {
          headers: { Authorization: 'Bearer ' + token }
        })
        : axios.post('http://localhost:8081/api/children', payload, {
        headers: { Authorization: 'Bearer ' + token }
      })
      const registrationResponse = await request
      form.reset()
      setChildPhotoData('')
      setChildPhotoPreview('')
      setIsChildFormOpen(false)
      const successMessage = editingChild
        ? `${payload.firstName} ${payload.lastName}’s record was updated.`
        : `Child registered as ${registrationResponse.data.registrationNo} and added to nursery records.`
      setEditingChild(null)
      setSubmitMessage(successMessage)
      try {
        await loadDashboard()
      } catch (error) {
        setLoadError(error.response?.data?.message || 'The child was registered, but the latest records could not be reloaded.')
      }
    } catch (error) {
      setSubmitError(error.response?.data?.message || 'Unable to register this child. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const sectionRecords = getRecordRows(role, activeSection, dashboard)
  const canManageChildren = (role === 'Administrator' || role === 'Head of Nursery') && activeSection === 'Children'
  const today = new Date()
  const defaultDateJoined = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-')

  return (
    <div className="ncdms-workspace">
      <header className="ncdms-topbar">
        <div className="ncdms-topbar-brand">
          <img src={logo} alt="NCDMS Nurture" />
          <div>
            <p className="ncdms-product-name">NCDMS</p>
            <p className="ncdms-product-caption">Early Years Development & Care</p>
          </div>
        </div>
        <div className="ncdms-account">
          <span className="ncdms-account-avatar" aria-hidden="true">{initials}</span>
          <span className="ncdms-account-name">{displayName}</span>
          <button type="button" className="ncdms-signout-btn" onClick={onSignOut}>Sign out</button>
        </div>
      </header>

      <div className="ncdms-workspace-layout">
        <aside className="ncdms-sidebar">
          <div className="ncdms-sidebar-profile">
            <span className="ncdms-sidebar-avatar" aria-hidden="true">{initials}</span>
            <p className="ncdms-sidebar-name">{displayName}</p>
            <span className="ncdms-role-badge">{role}</span>
          </div>
          <nav className="ncdms-role-nav" aria-label={role + ' sections'}>
            {navigation.map((section, index) => (
              <button
                type="button"
                key={section}
                className={`ncdms-nav-item${activeSection === section ? ' is-active' : ''}`}
                aria-current={activeSection === section ? 'page' : undefined}
                onClick={() => {
                  setActiveSection(section)
                }}
              >
                <span className="ncdms-nav-icon" aria-hidden="true">{['✦', '◉', '◌', '◇'][index]}</span>
                <span>{section}</span>
              </button>
            ))}
          </nav>
          <p className="ncdms-sidebar-note">A thoughtful space for every little step.</p>
        </aside>

        <main className="ncdms-dashboard-main">
          <section className="ncdms-dashboard-intro">
            <div>
              <p className="ncdms-dashboard-eyebrow">{role} workspace</p>
              <h1>{role === 'Administrator' ? `${role} Dashboard` : `${getDayGreeting()}, ${displayName}`}</h1>
              <p className="ncdms-dashboard-description">{roleDescriptions[role]}</p>
            </div>
            <span className="ncdms-today-chip">{new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())}</span>
          </section>

          <section className="ncdms-content-section" aria-live="polite">
            <div className="ncdms-section-heading">
              <div>
                <h2>{page.title}</h2>
                <p>{page.description}</p>
              </div>
              {role === 'Teacher' && activeSection === 'Observations' && (
                <span className="ncdms-soft-badge">Nursery record</span>
              )}
              {canManageChildren && !isChildFormOpen && !editingChild && (
                <button type="button" className="ncdms-primary-action" onClick={() => {
                  setSubmitError('')
                  setSubmitMessage('')
                  setChildPhotoData('')
                  setChildPhotoPreview('')
                  setIsChildFormOpen(true)
                }}>
                  Register child <span aria-hidden="true">+</span>
                </button>
              )}
            </div>

            {loadError && <p className="ncdms-api-error" role="alert">{loadError}</p>}
            {isLoading && <p className="ncdms-api-status" role="status">Loading nursery records…</p>}
            {!isLoading && !loadError && dashboard?.linkRequired && (
              <p className="ncdms-api-notice" role="status">
                {role === 'Parent'
                  ? 'Your account is not linked to a child yet. Ask the nursery administrator to link your guardian record.'
                  : 'Your account is not linked to a staff profile and assigned class yet. Ask the nursery administrator to link your staff record and classroom.'}
              </p>
            )}
            {dashboard && (
              <div className="ncdms-summary-grid" aria-label="Nursery record counts">
                {getSummaryItems(role, dashboard).map(item => (
                  <div className="ncdms-summary-card" key={item.label}>
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
            )}

            {page.form && (
              <form className="ncdms-observation-form" onSubmit={handleRecordSubmit}>
                {role === 'Teacher' && dashboard?.linkRequired && (!dashboard.children || dashboard.children.length === 0) && (
                  <p className="ncdms-api-error" role="alert">
                    No classroom assignment is linked to this account. Ask the Administrator or Head of Nursery to link your staff profile to a class and assign children before recording observations or daily care.
                  </p>
                )}
                <div className="ncdms-form-grid">
                  <label className="ncdms-dashboard-field">
                    <span>Child</span>
                    <select name="childId" required defaultValue="" disabled={role === 'Teacher' && dashboard?.children?.length === 0}>
                      <option value="" disabled>{role === 'Teacher' && dashboard?.children?.length === 0 ? 'No assigned children' : 'Select a child'}</option>
                      {(dashboard?.children || []).map(child => (
                        <option value={child.childId} key={child.childId}>
                          {child.firstName} {child.lastName}
                        </option>
                      ))}
                    </select>
                  </label>
                  {activeSection === 'Observations' ? (
                    <>
                      <label className="ncdms-dashboard-field">
                        <span>Classroom setting</span>
                        <input name="setting" maxLength="80" placeholder="e.g. Outdoor garden" />
                      </label>
                      <label className="ncdms-dashboard-field">
                        <span>Development domain</span>
                        <select name="domainId" defaultValue="" disabled={!dashboard?.domains?.length}>
                          <option value="">{dashboard?.domains?.length ? 'Select a domain (optional)' : 'No development domains available'}</option>
                          {(dashboard?.domains || []).map(domain => (
                            <option value={domain.domainId} key={domain.domainId}>{domain.domainName}</option>
                          ))}
                        </select>
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="ncdms-dashboard-field">
                        <span>Meals taken</span>
                        <select name="mealsTaken" defaultValue="">
                          <option value="">Not recorded</option>
                          {['All', 'Most', 'Some', 'None'].map(value => <option key={value}>{value}</option>)}
                        </select>
                      </label>
                      <label className="ncdms-dashboard-field">
                        <span>Nap duration in minutes</span>
                        <input name="napMinutes" type="number" min="0" max="1440" placeholder="e.g. 45" />
                      </label>
                      <label className="ncdms-dashboard-field">
                        <span>Mood</span>
                        <select name="mood" defaultValue="">
                          <option value="">Not recorded</option>
                          {['Happy', 'Calm', 'Tired', 'Unsettled', 'Unwell'].map(value => <option key={value}>{value}</option>)}
                        </select>
                      </label>
                      <label className="ncdms-dashboard-field">
                        <span>Toileting notes</span>
                        <input name="toiletingNotes" maxLength="150" placeholder="Optional care note" />
                      </label>
                    </>
                  )}
                </div>
                {activeSection === 'Observations' && (
                  <>
                    <label className="ncdms-dashboard-field">
                      <span>Anecdotal notes</span>
                      <textarea name="narrative" rows="4" maxLength="10000" placeholder="Describe what you noticed..." required />
                    </label>
                    <label className="ncdms-dashboard-field">
                      <span>Pedagogical next steps <span className="ncdms-optional">(optional)</span></span>
                      <textarea name="nextSteps" rows="2" maxLength="255" placeholder="What could support their next step?" />
                    </label>
                  </>
                )}
                <div className="ncdms-form-footer">
                  <p>{activeSection === 'Observations' ? 'Saved observations are added to the nursery record for the selected child.' : 'This record is saved to the selected child’s daily care log.'}</p>
                  <button type="submit" className="ncdms-primary-action" disabled={isSubmitting || !dashboard?.children?.length}>
                    {isSubmitting ? 'Saving…' : activeSection === 'Observations' ? 'Save observation' : 'Save care record'}
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
                {submitError && <p className="ncdms-api-error" role="alert">{submitError}</p>}
                {submitMessage && <p className="ncdms-api-success" role="status">{submitMessage}</p>}
              </form>
            )}

            {canManageChildren && (isChildFormOpen || editingChild) && (
              <form key={editingChild ? `edit-child-${editingChild.childId}` : 'new-child'} className="ncdms-observation-form ncdms-child-form" onSubmit={handleChildRegistration}>
                <h3>{editingChild ? `Edit ${editingChild.firstName} ${editingChild.lastName}` : 'Register a child'}</h3>
                {!editingChild && <p className="ncdms-registration-hint">A unique registration number will be generated automatically when you save.</p>}
                <div className="ncdms-child-photo-field">
                  <div className="ncdms-child-photo-preview">
                    {childPhotoPreview || editingChild?.photoData ? (
                      <img src={childPhotoPreview || editingChild.photoData} alt="Child profile preview" />
                    ) : (
                      <span>{`${editingChild?.firstName?.[0] || ''}${editingChild?.lastName?.[0] || ''}`.toUpperCase() || '?'}</span>
                    )}
                  </div>
                  <label className="ncdms-dashboard-field">
                    <span>Child photo <span className="ncdms-optional">(optional)</span></span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
                      const file = event.target.files?.[0]
                      if (!file) return
                      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                        setSubmitError('Please select a JPEG, PNG, or WebP image.')
                        event.target.value = ''
                        return
                      }
                      if (file.size > 2 * 1024 * 1024) {
                        setSubmitError('The child photo must be smaller than 2 MB.')
                        event.target.value = ''
                        return
                      }
                      const reader = new FileReader()
                      reader.onload = () => {
                        const result = String(reader.result || '')
                        setChildPhotoData(result)
                        setChildPhotoPreview(result)
                        setSubmitError('')
                      }
                      reader.readAsDataURL(file)
                    }} />
                  </label>
                </div>
                <div className="ncdms-form-grid">
                  <label className="ncdms-dashboard-field">
                    <span>First name</span>
                    <input name="firstName" maxLength="50" defaultValue={editingChild?.firstName || ''} required />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Last name</span>
                    <input name="lastName" maxLength="50" defaultValue={editingChild?.lastName || ''} required />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Date of birth</span>
                    <input name="dateOfBirth" type="date" max={defaultDateJoined} defaultValue={dateInputValue(editingChild?.dateOfBirth)} required />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Gender</span>
                    <select name="gender" defaultValue={editingChild?.gender || ''} required>
                      <option value="" disabled>Select gender</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                    </select>
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Classroom <span className="ncdms-optional">(optional)</span></span>
                    <select name="classId" defaultValue={editingChild?.classId || ''}>
                      <option value="">Not assigned</option>
                      {(dashboard?.classes || []).map(nurseryClass => (
                        <option value={nurseryClass.classId} key={nurseryClass.classId}>{nurseryClass.className}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Date joined</span>
                    <input name="dateJoined" type="date" defaultValue={dateInputValue(editingChild?.dateJoined) || defaultDateJoined} required />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Home language <span className="ncdms-optional">(optional)</span></span>
                    <input name="homeLanguage" maxLength="40" defaultValue={editingChild?.homeLanguage || ''} />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Dietary needs <span className="ncdms-optional">(optional)</span></span>
                    <input name="dietaryNeeds" maxLength="200" defaultValue={editingChild?.dietaryNeeds || ''} />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Medical notes <span className="ncdms-optional">(optional)</span></span>
                    <input name="medicalNotes" maxLength="255" defaultValue={editingChild?.medicalNotes || ''} />
                  </label>
                  {editingChild && (
                    <label className="ncdms-dashboard-field">
                      <span>Enrollment status</span>
                      <select name="status" defaultValue={editingChild.status}>
                        {['Active', 'Graduated', 'Withdrawn'].map(value => <option key={value}>{value}</option>)}
                      </select>
                    </label>
                  )}
                </div>

                <h3>Primary guardian</h3>
                <div className="ncdms-form-grid">
                  <label className="ncdms-dashboard-field">
                    <span>Link Parent account <span className="ncdms-optional">(optional)</span></span>
                    <select name="parentUserId" defaultValue={editingChild?.parentUserId || ''}>
                      <option value="">Link later</option>
                      {(dashboard?.parentAccounts || [])
                        .filter(parent => !parent.linkedId || Number(parent.linkedId) === Number(editingChild?.primaryGuardianId))
                        .map(parent => (
                        <option value={parent.userId} key={parent.userId}>
                          {parent.fullName || parent.name}{parent.email ? ` · ${parent.email}` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Guardian full name</span>
                    <input name="guardianName" maxLength="100" defaultValue={editingChild?.guardianName || ''} required />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Relationship</span>
                    <select name="relationship" defaultValue={editingChild?.guardianRelationship || ''} required>
                      <option value="" disabled>Select relationship</option>
                      {['Father', 'Mother', 'Guardian', 'Other'].map(value => <option key={value}>{value}</option>)}
                    </select>
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Guardian phone</span>
                    <input name="guardianPhone" type="tel" maxLength="20" defaultValue={editingChild?.guardianPhone || ''} required />
                  </label>
                  <label className="ncdms-dashboard-field">
                    <span>Guardian email <span className="ncdms-optional">(optional)</span></span>
                    <input name="guardianEmail" type="email" maxLength="100" defaultValue={editingChild?.guardianEmail || ''} />
                  </label>
                </div>
                <div className="ncdms-form-footer">
                  <p>Child and guardian details are saved together. Linking a Parent account lets them view this child’s records.</p>
                  <div className="ncdms-child-form-actions">
                    <button type="button" className="ncdms-secondary-action" onClick={() => {
                      setIsChildFormOpen(false)
                      setEditingChild(null)
                      setSubmitError('')
                    }} disabled={isSubmitting}>Cancel</button>
                    <button type="submit" className="ncdms-primary-action" disabled={isSubmitting || isLoading}>
                      {isSubmitting ? (editingChild ? 'Saving…' : 'Registering…') : editingChild ? 'Save changes' : 'Save child'} <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </div>
                {submitError && <p className="ncdms-api-error" role="alert">{submitError}</p>}
              </form>
            )}
            {canManageChildren && submitMessage && !isChildFormOpen && !editingChild && (
              <p className="ncdms-api-success" role="status">{submitMessage}</p>
            )}

            {page.cards && (
              <div className="ncdms-feature-grid">
                {page.cards.map(card => (
                  <article className="ncdms-feature-card" key={card.title}>
                    <span className="ncdms-feature-icon" aria-hidden="true">{card.icon}</span>
                    <h3>{card.title}</h3>
                    <p>{card.detail}</p>
                    {card.section && (
                      <button
                        type="button"
                        className="ncdms-text-action"
                        onClick={() => setActiveSection(card.section)}
                      >
                        Open section <span aria-hidden="true">→</span>
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}

            {page.records && !isLoading && !loadError && sectionRecords.length === 0 && (
              <div className="ncdms-empty-state">
                <span className="ncdms-empty-icon" aria-hidden="true">✿</span>
                <p>{dashboard?.linkRequired
                  ? 'Records will appear here once the nursery links your account to the correct child or classroom.'
                  : 'No records have been added here yet.'}</p>
              </div>
            )}
            {page.records && sectionRecords.length > 0 && (
              <div className="ncdms-record-list">
                <p className="ncdms-record-count">{sectionRecords.length} record{sectionRecords.length === 1 ? '' : 's'}</p>
                {sectionRecords.map(record => (
                  <article
                    className={`ncdms-record-card${record.showPhoto || record.showAccount ? ' ncdms-child-record-card' : ''}`}
                    key={record.id}
                    role={record.showPhoto || record.showAccount ? 'button' : undefined}
                    aria-label={record.showPhoto ? `View ${record.title} full profile` : record.showAccount ? `View ${record.title} account details` : undefined}
                    tabIndex={record.showPhoto || record.showAccount ? 0 : undefined}
                    onClick={() => {
                      if (record.showPhoto) {
                        const child = dashboard.children.find(item => item.childId === record.id)
                        if (child) setSelectedChild(child)
                      } else if (record.showAccount) {
                        const account = dashboard.users.find(item => item.userId === record.id)
                        if (account) setSelectedAccount(account)
                      }
                    }}
                    onKeyDown={event => {
                      if ((record.showPhoto || record.showAccount) && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault()
                        if (record.showPhoto) {
                          const child = dashboard.children.find(item => item.childId === record.id)
                          if (child) setSelectedChild(child)
                        } else {
                          const account = dashboard.users.find(item => item.userId === record.id)
                          if (account) setSelectedAccount(account)
                        }
                      }
                    }}
                  >
                    <div className="ncdms-record-heading">
                      {(record.showPhoto || record.showAccount) && (
                        <div className="ncdms-child-card-avatar" aria-hidden="true">
                          {record.photoData ? <img src={record.photoData} alt="" /> : <span>{record.title.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>}
                        </div>
                      )}
                      <h3>{record.title}</h3>
                      {record.badge && <span className="ncdms-record-badge">{record.badge}</span>}
                    </div>
                    {record.meta && <p className="ncdms-record-meta">{record.meta}</p>}
                    {record.summary && <p className="ncdms-record-summary">{record.summary}</p>}
                    {canManageChildren && (
                      <button type="button" className="ncdms-text-action" onClick={event => {
                        event.stopPropagation()
                        const child = dashboard.children.find(item => item.childId === record.id)
                        if (child) {
                          setSubmitError('')
                          setSubmitMessage('')
                          setChildPhotoData(child.photoData || '')
                          setChildPhotoPreview(child.photoData || '')
                          setIsChildFormOpen(false)
                          setEditingChild(child)
                        }
                      }}>
                        Edit child <span aria-hidden="true">→</span>
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
          <footer className="ncdms-dashboard-footer">Nurturing every step of the journey.</footer>
        </main>
      </div>

      {selectedAccount && (
        <div className="ncdms-profile-overlay" role="presentation" onMouseDown={event => {
          if (event.target === event.currentTarget) {
            setSelectedAccount(null)
            setEditingAccount(null)
          }
        }}>
          <section className="ncdms-child-profile-modal" role="dialog" aria-modal="true" aria-labelledby="account-profile-title">
            <button type="button" className="ncdms-profile-close" aria-label="Close account details" onClick={() => {
              setSelectedAccount(null)
              setEditingAccount(null)
            }}>×</button>
            {!editingAccount ? (
              <>
                <div className="ncdms-child-profile-header">
                  <div className="ncdms-child-profile-avatar">
                    {selectedAccount.photoData ? <img src={selectedAccount.photoData} alt={`${selectedAccount.fullName || selectedAccount.name}`} /> : <span>{`${selectedAccount.fullName || selectedAccount.name}`.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>}
                  </div>
                  <div>
                    <p className="ncdms-profile-eyebrow">Account details</p>
                    <h2 id="account-profile-title">{selectedAccount.fullName || selectedAccount.name}</h2>
                    <p>@{selectedAccount.name}</p>
                  </div>
                  <span className="ncdms-profile-status">{Number(selectedAccount.isActive) ? 'Active' : 'Inactive'}</span>
                </div>
                <div className="ncdms-child-profile-grid">
                  <div><span>Role</span><strong>{selectedAccount.role}</strong></div>
                  <div><span>Email</span><strong>{selectedAccount.email || 'Not provided'}</strong></div>
                  <div><span>Created</span><strong>{formatDate(selectedAccount.createdAt) || 'Not provided'}</strong></div>
                  <div><span>Last login</span><strong>{formatDate(selectedAccount.lastLogin) || 'Never'}</strong></div>
                  <div><span>Linked record</span><strong>{selectedAccount.linkedId || 'Not linked'}</strong></div>
                </div>
                {role === 'Administrator' && (
                  <div className="ncdms-profile-actions">
                    <button type="button" className="ncdms-primary-action" onClick={() => {
                      setAccountPhotoData(selectedAccount.photoData || '')
                      setAccountPhotoPreview(selectedAccount.photoData || '')
                      setEditingAccount(selectedAccount)
                    }}>Edit account</button>
                  </div>
                )}
              </>
            ) : (
              <form className="ncdms-observation-form ncdms-child-form" onSubmit={async event => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const payload = {
                  name: form.get('name'),
                  fullName: form.get('fullName'),
                  email: form.get('email'),
                  role: form.get('role'),
                  isActive: form.get('isActive') === 'true',
                  password: form.get('password') || undefined,
                  photoData: accountPhotoData || undefined
                }
                try {
                  await axios.put(`http://localhost:8081/api/users/${editingAccount.userId}`, payload, {
                    headers: { Authorization: 'Bearer ' + token }
                  })
                  await loadDashboard()
                  setEditingAccount(null)
                  setSelectedAccount(null)
                  setSubmitMessage('Account details updated successfully.')
                } catch (error) {
                  setSubmitError(error.response?.data?.message || 'Unable to update this account.')
                }
              }}>
                <h3>Edit {editingAccount.fullName || editingAccount.name}</h3>
                <div className="ncdms-child-photo-field">
                  <div className="ncdms-child-photo-preview">
                    {accountPhotoPreview ? <img src={accountPhotoPreview} alt="Account photo preview" /> : <span>{`${editingAccount.fullName || editingAccount.name}`.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>}
                  </div>
                  <label className="ncdms-dashboard-field">
                    <span>Account photo <span className="ncdms-optional">(optional)</span></span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
                      const file = event.target.files?.[0]
                      if (!file) return
                      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
                        setSubmitError('Choose a JPEG, PNG, or WebP photo smaller than 2 MB.')
                        event.target.value = ''
                        return
                      }
                      const reader = new FileReader()
                      reader.onload = () => {
                        setAccountPhotoData(String(reader.result || ''))
                        setAccountPhotoPreview(String(reader.result || ''))
                        setSubmitError('')
                      }
                      reader.readAsDataURL(file)
                    }} />
                  </label>
                </div>
                {submitError && <p className="ncdms-api-error">{submitError}</p>}
                <div className="ncdms-form-grid">
                  <label className="ncdms-dashboard-field"><span>Username</span><input name="name" defaultValue={editingAccount.name} required /></label>
                  <label className="ncdms-dashboard-field"><span>Full name</span><input name="fullName" defaultValue={editingAccount.fullName || editingAccount.name} required /></label>
                  <label className="ncdms-dashboard-field"><span>Email</span><input name="email" type="email" defaultValue={editingAccount.email || ''} required /></label>
                  <label className="ncdms-dashboard-field"><span>Role</span>
                    <select name="role" defaultValue={editingAccount.role} required>
                      {['Administrator', 'Head of Nursery', 'Teacher', 'Parent'].map(accountRole => <option key={accountRole}>{accountRole}</option>)}
                    </select>
                  </label>
                  <label className="ncdms-dashboard-field"><span>Account status</span>
                    <select name="isActive" defaultValue={Number(editingAccount.isActive) ? 'true' : 'false'}><option value="true">Active</option><option value="false">Inactive</option></select>
                  </label>
                  <label className="ncdms-dashboard-field"><span>New password <span className="ncdms-optional">(optional)</span></span><input name="password" type="password" minLength="4" placeholder="Leave blank to keep current" /></label>
                </div>
                <div className="ncdms-child-form-actions">
                  <button type="button" className="ncdms-secondary-action" onClick={() => setEditingAccount(null)}>Cancel</button>
                  <button type="submit" className="ncdms-primary-action">Save account</button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}

      {selectedChild && (
        <div className="ncdms-profile-overlay" role="presentation" onMouseDown={event => {
          if (event.target === event.currentTarget) setSelectedChild(null)
        }}>
          <section className="ncdms-child-profile-modal" role="dialog" aria-modal="true" aria-labelledby="child-profile-title">
            <button type="button" className="ncdms-profile-close" aria-label="Close child profile" onClick={() => setSelectedChild(null)}>×</button>
            <div className="ncdms-child-profile-header">
              <div className="ncdms-child-profile-avatar">
                {selectedChild.photoData ? (
                  <img src={selectedChild.photoData} alt={`${selectedChild.firstName} ${selectedChild.lastName}`} />
                ) : (
                  <span>{`${selectedChild.firstName?.[0] || ''}${selectedChild.lastName?.[0] || ''}`.toUpperCase()}</span>
                )}
              </div>
              <div>
                <p className="ncdms-profile-eyebrow">Child profile</p>
                <h2 id="child-profile-title">{selectedChild.firstName} {selectedChild.lastName}</h2>
                <p>{selectedChild.registrationNo || 'Registration number pending'}</p>
              </div>
              <span className={`ncdms-profile-status is-${String(selectedChild.status || 'Active').toLowerCase()}`}>{selectedChild.status || 'Active'}</span>
            </div>
            <div className="ncdms-child-profile-grid">
              <div><span>Date of birth</span><strong>{formatDate(selectedChild.dateOfBirth) || 'Not provided'}</strong></div>
              <div><span>Gender</span><strong>{selectedChild.gender || 'Not provided'}</strong></div>
              <div><span>Classroom</span><strong>{selectedChild.className || 'Not assigned'}</strong></div>
              <div><span>Date joined</span><strong>{formatDate(selectedChild.dateJoined) || 'Not provided'}</strong></div>
              <div><span>Home language</span><strong>{selectedChild.homeLanguage || 'Not provided'}</strong></div>
              <div><span>Dietary needs</span><strong>{selectedChild.dietaryNeeds || 'None recorded'}</strong></div>
              <div className="ncdms-profile-wide"><span>Medical notes / care information</span><strong>{selectedChild.medicalNotes || 'None recorded'}</strong></div>
              {selectedChild.guardianName && (
                <>
                  <div><span>Primary guardian</span><strong>{selectedChild.guardianName}</strong></div>
                  <div><span>Relationship</span><strong>{selectedChild.guardianRelationship || 'Not provided'}</strong></div>
                  <div><span>Guardian phone</span><strong>{selectedChild.guardianPhone || 'Not provided'}</strong></div>
                  <div><span>Guardian email</span><strong>{selectedChild.guardianEmail || 'Not provided'}</strong></div>
                </>
              )}
            </div>
            {canManageChildren && (
              <div className="ncdms-profile-actions">
                <button type="button" className="ncdms-primary-action" onClick={() => {
                  setChildPhotoData(selectedChild.photoData || '')
                  setChildPhotoPreview(selectedChild.photoData || '')
                  setEditingChild(selectedChild)
                  setSelectedChild(null)
                  setSubmitError('')
                  setSubmitMessage('')
                }}>Edit child</button>
              </div>
            )}
          </section>
        </div>
      )}

      <nav
        className="ncdms-mobile-nav"
        aria-label={role + ' sections'}
        style={{ gridTemplateColumns: `repeat(${navigation.length}, minmax(0, 1fr))` }}
      >
        {navigation.map((section, index) => (
          <button
            type="button"
            key={section}
            className={`ncdms-mobile-nav-item${activeSection === section ? ' is-active' : ''}`}
            aria-current={activeSection === section ? 'page' : undefined}
            onClick={() => {
              setActiveSection(section)
            }}
          >
            <span aria-hidden="true">{['✦', '◉', '◌', '◇'][index]}</span>
            {section}
          </button>
        ))}
      </nav>
    </div>
  )
}

export default RoleDashboard
