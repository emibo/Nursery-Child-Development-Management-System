import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import App from './App';

jest.mock('axios');

test.each([
  ['Administrator', 'administrator'],
  ['Head of Nursery', 'head-of-nursery'],
  ['Teacher', 'teacher'],
  ['Parent', 'parent']
])('signs in and routes %s to its dashboard', async (role, slug) => {
  sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  axios.post.mockResolvedValue({
    data: {
      token: 'test-session',
      user: {
        user_id: 1,
        name: 'testuser',
        full_name: 'Test User',
        role
      }
    }
  });
  axios.get.mockResolvedValue({ data: { overview: {}, children: [], classes: [], staff: [], users: [], observations: [], dailyCare: [], portfolios: [], assessments: [], reports: [], activities: [], conferences: [], referrals: [], milestones: [], domains: [], terms: [] } });

  render(<App />);

  fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'testuser' } });
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: /log in/i }));

  expect(await screen.findByRole('heading', {
    name: role === 'Administrator' ? 'Administrator Dashboard' : /Good (morning|afternoon|evening)/
  })).toBeInTheDocument();
  expect(window.location.pathname).toBe(`/home/${slug}`);
  expect(JSON.parse(sessionStorage.getItem('ncdmsUser'))).toMatchObject({ role });
  expect(axios.get).toHaveBeenCalledWith('http://localhost:8081/api/dashboard', {
    headers: { Authorization: 'Bearer test-session' }
  });
});

test('registers new accounts without accepting a role from the form', async () => {
  window.history.replaceState({}, '', '/');
  axios.post.mockResolvedValue({ status: 201, data: { userId: 5, role: 'Parent' } });

  render(<App />);
  fireEvent.click(screen.getByRole('link', { name: /create account/i }));
  fireEvent.change(screen.getByLabelText(/^name$/i), { target: { value: 'New Parent' } });
  fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'parent@example.com' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'Parent123' } });
  fireEvent.click(screen.getByRole('button', { name: /sign up/i }));

  await waitFor(() => {
    expect(axios.post).toHaveBeenCalledWith('http://localhost:8081/signup', {
      name: 'New Parent',
      email: 'parent@example.com',
      password: 'Parent123'
    });
  });
  expect(await screen.findByRole('heading', { name: /sign in/i })).toBeInTheDocument();
});

test('lets caregivers create observation and care records through the nursery API', async () => {
  window.history.replaceState({}, '', '/');
  axios.post.mockResolvedValue({
    data: {
      token: 'caregiver-session',
      user: {
        user_id: 2,
        name: 'caregiver',
        full_name: 'Teacher',
        role: 'Teacher'
      }
    }
  });
  axios.get.mockResolvedValue({
    data: {
      overview: {},
      children: [{ childId: 7, firstName: 'Example', lastName: 'Child' }],
      domains: [{ domainId: 3, domainName: 'Language' }],
      observations: [],
      dailyCare: [],
      portfolios: [],
      assessments: [],
      reports: [],
      activities: [],
      referrals: [],
      milestones: [],
      users: [],
      staff: [],
      classes: [],
      conferences: [],
      terms: []
    }
  });
  axios.post.mockResolvedValueOnce({
    data: {
      token: 'caregiver-session',
      user: {
        user_id: 2,
        name: 'caregiver',
        full_name: 'Teacher',
        role: 'Teacher'
      }
    }
  }).mockResolvedValueOnce({ data: { observationId: 19 } });
  axios.post.mockResolvedValueOnce({ data: { logId: 20 } });

  render(<App />);
  fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'caregiver' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: /log in/i }));

  expect(await screen.findByRole('heading', { name: /quick anecdotal log/i })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: /save observation/i })).toBeEnabled());
  fireEvent.change(screen.getByLabelText(/^child$/i), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText(/anecdotal notes/i), { target: { value: 'Explored a new puzzle.' } });
  fireEvent.click(screen.getByRole('button', { name: /save observation/i }));

  expect(await screen.findByText(/observation saved to nursery records/i)).toBeInTheDocument();
  expect(axios.post).toHaveBeenLastCalledWith('http://localhost:8081/api/observations', {
    childId: 7,
    domainId: null,
    setting: '',
    narrative: 'Explored a new puzzle.',
    nextSteps: ''
  }, { headers: { Authorization: 'Bearer caregiver-session' } });

  fireEvent.click(screen.getAllByRole('button', { name: /daily care/i })[0]);
  fireEvent.change(screen.getByLabelText(/^child$/i), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText(/meals taken/i), { target: { value: 'Most' } });
  fireEvent.change(screen.getByLabelText(/nap duration/i), { target: { value: '45' } });
  fireEvent.change(screen.getByLabelText(/^mood$/i), { target: { value: 'Happy' } });
  fireEvent.click(screen.getByRole('button', { name: /save care record/i }));

  expect(await screen.findByText(/daily care record saved/i)).toBeInTheDocument();
  expect(axios.post).toHaveBeenLastCalledWith('http://localhost:8081/api/daily-care', {
    childId: 7,
    mealsTaken: 'Most',
    napMinutes: 45,
    toiletingNotes: '',
    mood: 'Happy'
  }, { headers: { Authorization: 'Bearer caregiver-session' } });
});

test('lets administrators open role-specific management sections', async () => {
  window.history.replaceState({}, '', '/');
  axios.post.mockResolvedValue({
    data: {
      token: 'admin-session',
      user: {
        user_id: 1,
        name: 'admin',
        full_name: 'Nursery Admin',
        role: 'Administrator'
      }
    }
  });
  axios.get.mockResolvedValue({
    data: {
      overview: { childCount: 2, classCount: 1, staffCount: 1, accountCount: 2 },
      children: [],
      classes: [],
      staff: [],
      users: [{ userId: 5, name: 'newparent', fullName: 'New Parent', role: 'Parent', email: 'parent@example.com', isActive: 1 }],
      observations: [],
      dailyCare: [],
      portfolios: [],
      assessments: [],
      reports: [],
      activities: [],
      conferences: [],
      referrals: [],
      milestones: [],
      domains: [],
      terms: []
    }
  });

  render(<App />);
  fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'admin' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: /log in/i }));

  expect(await screen.findByRole('heading', { name: /nursery at a glance/i })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /open section/i })[0]);
  expect(await screen.findByRole('heading', { name: /user accounts/i })).toBeInTheDocument();
  expect(await screen.findByText('New Parent')).toBeInTheDocument();
});

test.each(['Administrator', 'Head of Nursery'])('%s can edit a child enrollment and link a Parent account', async role => {
  window.history.replaceState({}, '', '/');
  axios.post.mockResolvedValueOnce({
    data: {
      token: 'nursery-session',
      user: {
        user_id: 1,
        name: 'nursery-staff',
        full_name: 'Nursery Staff',
        role
      }
    }
  });
  axios.put.mockResolvedValue({ data: { childId: 31, guardianId: 42, parentAccountLinked: true } });
  axios.get.mockResolvedValue({
    data: {
      overview: {},
      children: [{
        childId: 31,
        registrationNo: 'N-2026-000031',
        firstName: 'Sam',
        lastName: 'Child',
        dateOfBirth: '2022-01-03',
        dateJoined: '2024-01-01',
        gender: 'Male',
        status: 'Active',
        classId: 4,
        className: 'Sunshine Room',
        guardianName: 'Alex Parent',
        guardianRelationship: 'Mother',
        guardianPhone: '55512345',
        guardianEmail: 'alex@example.com',
        primaryGuardianId: 42,
        parentUserId: 12
      }],
      classes: [
        { classId: 4, className: 'Sunshine Room' },
        { classId: 9, className: 'Garden Room' }
      ],
      parentAccounts: [
        { userId: 12, name: 'parent12', fullName: 'Alex Parent', email: 'alex@example.com', linkedId: 42 },
        { userId: 13, name: 'parent13', fullName: 'Casey Parent', email: 'casey@example.com', linkedId: null }
      ],
      staff: [],
      users: [],
      observations: [],
      dailyCare: [],
      portfolios: [],
      assessments: [],
      reports: [],
      activities: [],
      conferences: [],
      referrals: [],
      milestones: [],
      domains: [],
      terms: []
    }
  });

  render(<App />);
  fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'nursery-staff' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: /log in/i }));

  expect(await screen.findByRole('heading', {
    name: role === 'Administrator' ? 'Administrator Dashboard' : /Good (morning|afternoon|evening)/
  })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /^children$/i })[0]);
  expect(await screen.findByText('Sam Child')).toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: /edit child/i }));
  expect(screen.getByRole('heading', { name: /edit sam child/i })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/classroom/i), { target: { value: '9' } });
  fireEvent.change(screen.getByLabelText(/link parent account/i), { target: { value: '13' } });
  fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

  expect(await screen.findByText(/sam child’s record was updated/i)).toBeInTheDocument();
  expect(axios.put).toHaveBeenCalledWith('http://localhost:8081/api/children/31', expect.objectContaining({
    firstName: 'Sam',
    lastName: 'Child',
    classId: 9,
    parentUserId: 13,
    guardianName: 'Alex Parent',
    relationship: 'Mother'
  }), expect.objectContaining({ headers: expect.objectContaining({ Authorization: expect.any(String) }) }));
});

test.each(['Administrator', 'Head of Nursery'])('%s can register a child and optionally link a Parent account', async role => {
  window.history.replaceState({}, '', '/');
  axios.post.mockResolvedValueOnce({
    data: {
      token: 'nursery-session',
      user: {
        user_id: 1,
        name: 'nursery-staff',
        full_name: 'Nursery Staff',
        role
      }
    }
  }).mockResolvedValueOnce({ status: 201, data: { childId: 31, registrationNo: 'N-2026-000031', guardianId: 42, parentAccountLinked: true } });
  axios.get.mockResolvedValue({
    data: {
      overview: {},
      children: [],
      classes: [{ classId: 4, className: 'Sunshine Room' }],
      parentAccounts: [{ userId: 12, name: 'parent12', fullName: 'Alex Parent', email: 'alex@example.com' }],
      staff: [],
      users: [],
      observations: [],
      dailyCare: [],
      portfolios: [],
      assessments: [],
      reports: [],
      activities: [],
      conferences: [],
      referrals: [],
      milestones: [],
      domains: [],
      terms: []
    }
  });

  render(<App />);
  fireEvent.change(screen.getByLabelText(/email or username/i), { target: { value: 'nursery-staff' } });
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'secret' } });
  fireEvent.click(screen.getByRole('button', { name: /log in/i }));

  expect(await screen.findByRole('heading', {
    name: role === 'Administrator' ? 'Administrator Dashboard' : /Good (morning|afternoon|evening)/
  })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /^children$/i })[0]);
  fireEvent.click(await screen.findByRole('button', { name: /register child/i }));
  expect(screen.queryByLabelText(/registration number/i)).not.toBeInTheDocument();
  expect(screen.getByText(/registration number will be generated automatically/i)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/^first name$/i), { target: { value: 'Sam' } });
  fireEvent.change(screen.getByLabelText(/^last name$/i), { target: { value: 'Child' } });
  fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: '2022-01-03' } });
  fireEvent.change(screen.getByLabelText(/^gender$/i), { target: { value: 'Male' } });
  fireEvent.change(screen.getByLabelText(/classroom/i), { target: { value: '4' } });
  fireEvent.change(screen.getByLabelText(/date joined/i), { target: { value: '2024-01-01' } });
  fireEvent.change(screen.getByLabelText(/link parent account/i), { target: { value: '12' } });
  fireEvent.change(screen.getByLabelText(/guardian full name/i), { target: { value: 'Alex Parent' } });
  fireEvent.change(screen.getByLabelText(/^relationship$/i), { target: { value: 'Mother' } });
  fireEvent.change(screen.getByLabelText(/guardian phone/i), { target: { value: '55512345' } });
  fireEvent.change(screen.getByLabelText(/guardian email/i), { target: { value: 'alex@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: /save child/i }));

  expect(await screen.findByText(/child registered as N-2026-000031 and added to nursery records/i)).toBeInTheDocument();
  const registrationRequest = axios.post.mock.calls.find(([url]) => url === 'http://localhost:8081/api/children');
  expect(registrationRequest[1]).toEqual({
    firstName: 'Sam',
    lastName: 'Child',
    dateOfBirth: '2022-01-03',
    gender: 'Male',
    classId: 4,
    dateJoined: '2024-01-01',
    homeLanguage: '',
    dietaryNeeds: '',
    medicalNotes: '',
    guardianName: 'Alex Parent',
    relationship: 'Mother',
    guardianPhone: '55512345',
    guardianEmail: 'alex@example.com',
    parentUserId: 12
  });
  expect(registrationRequest[2].headers.Authorization).toBe('Bearer nursery-session');
});
