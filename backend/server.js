const crypto = require('crypto');
const express = require('express');
const mysql = require('mysql');
const cors = require('cors');

const PORT = Number(process.env.PORT) || 8081;
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const app = express();
const sessions = new Map();

app.use(cors({
    origin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '3mb' }));

const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'nursery_development_db',
    connectionLimit: 10
});

function query(sql, values = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, values, (error, results) => {
            if (error) {
                reject(error);
                return;
            }
            resolve(results);
        });
    });
}

function transactionQuery(connection, sql, values = []) {
    return new Promise((resolve, reject) => {
        connection.query(sql, values, (error, results) => {
            if (error) {
                reject(error);
                return;
            }
            resolve(results);
        });
    });
}

function getConnection() {
    return new Promise((resolve, reject) => {
        db.getConnection((error, connection) => error ? reject(error) : resolve(connection));
    });
}

function beginTransaction(connection) {
    return new Promise((resolve, reject) => {
        connection.beginTransaction(error => error ? reject(error) : resolve());
    });
}

function commitTransaction(connection) {
    return new Promise((resolve, reject) => {
        connection.commit(error => error ? reject(error) : resolve());
    });
}

function rollbackTransaction(connection) {
    return new Promise((resolve, reject) => {
        connection.rollback(error => error ? reject(error) : resolve());
    });
}

class RequestError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function isValidChildDetails(details, parsedClassId, parsedParentUserId, hasParentUser) {
    const isValidDate = value => {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const date = new Date(`${value}T00:00:00Z`);
        return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    };
    const relationships = ['Father', 'Mother', 'Guardian', 'Other'];
    const { firstName, lastName, dateOfBirth, gender, dateJoined, homeLanguage, dietaryNeeds, medicalNotes, photoData, guardianName, relationship, guardianPhone, guardianEmail, status } = details;

    return typeof firstName === 'string' && firstName.trim() && firstName.trim().length <= 50 &&
        typeof lastName === 'string' && lastName.trim() && lastName.trim().length <= 50 &&
        isValidDate(dateOfBirth) && isValidDate(dateJoined) && dateJoined >= dateOfBirth &&
        ['Male', 'Female'].includes(gender) &&
        (parsedClassId === null || (Number.isInteger(parsedClassId) && parsedClassId > 0)) &&
        (homeLanguage == null || (typeof homeLanguage === 'string' && homeLanguage.length <= 40)) &&
        (dietaryNeeds == null || (typeof dietaryNeeds === 'string' && dietaryNeeds.length <= 200)) &&
        (medicalNotes == null || (typeof medicalNotes === 'string' && medicalNotes.length <= 255)) &&
        (photoData == null || photoData === '' || (typeof photoData === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(photoData) && photoData.length <= 3000000)) &&
        typeof guardianName === 'string' && guardianName.trim() && guardianName.trim().length <= 100 &&
        relationships.includes(relationship) &&
        typeof guardianPhone === 'string' && guardianPhone.trim() && guardianPhone.trim().length <= 20 &&
        (guardianEmail == null || (typeof guardianEmail === 'string' && guardianEmail.length <= 100)) &&
        (!hasParentUser || (Number.isInteger(parsedParentUserId) && parsedParentUserId > 0)) &&
        (status === undefined || ['Active', 'Graduated', 'Withdrawn'].includes(status));
}

function sendDatabaseError(res, error, action) {
    console.error(`${action} failed:`, error);
    return res.status(500).json({ message: `Unable to ${action} right now.` });
}

function getBearerToken(req) {
    const authorization = req.get('authorization') || '';
    const match = authorization.match(/^Bearer ([A-Za-z0-9_-]+)$/);
    return match ? match[1] : null;
}

async function authenticate(req, res, next) {
    const token = getBearerToken(req);
    const session = token && sessions.get(token);
    if (!session || session.expiresAt <= Date.now()) {
        if (token) {
            sessions.delete(token);
        }
        return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
    }

    try {
        const users = await query(
            'SELECT `user_id`, `name`, `full_name`, `role`, `email`, `linked_id` FROM `users` WHERE `user_id` = ? AND `is_active` = 1 LIMIT 1',
            [session.userId]
        );
        if (!users.length) {
            sessions.delete(token);
            return res.status(401).json({ message: 'This account is inactive. Please contact your administrator.' });
        }

        req.user = users[0];
        req.sessionToken = token;
        return next();
    } catch (error) {
        return sendDatabaseError(res, error, 'authenticate your session');
    }
}

async function getRecordScope(user) {
    if (user.role === 'Administrator' || user.role === 'Head of Nursery') {
        return { childIds: null, staffId: null, classIds: null, linkRequired: false };
    }

    if (user.role === 'Parent') {
        if (!user.linked_id) {
            return { childIds: [], staffId: null, classIds: null, linkRequired: true };
        }

        const guardians = await query(
            'SELECT `child_id` FROM `child_guardians` WHERE `guardian_id` = ?',
            [user.linked_id]
        );
        return {
            childIds: [...new Set(guardians.map(guardian => guardian.child_id))],
            staffId: null,
            classIds: null,
            linkRequired: guardians.length === 0
        };
    }

    if (user.role === 'Teacher') {
        const staff = await query(
            'SELECT `staff_id`, `first_name`, `last_name` FROM `staff` WHERE `staff_id` = ? OR ((`email` IS NOT NULL AND `email` <> \'\') AND `email` = ?) OR CONCAT(`first_name`, \' \', `last_name`) IN (?, ?) OR `first_name` IN (?, ?) OR `last_name` IN (?, ?) ORDER BY (`staff_id` = ?) DESC LIMIT 1',
            [user.linked_id || -1, user.email || '', user.full_name || '', user.name || '', user.full_name || '', user.name || '', user.full_name || '', user.name || '', user.linked_id || -1]
        );
        if (!staff.length) {
            return { childIds: [], staffId: null, classIds: [], linkRequired: true };
        }

        const staffMember = staff[0];
        const staffName = `${staffMember.first_name} ${staffMember.last_name}`;
        const classes = await query(
            'SELECT `class_id` FROM `nursery_classes` WHERE TRIM(`teacher_name`) IN (?, ?, ?) OR TRIM(`assistant_name`) IN (?, ?, ?)',
            [staffName, staffMember.first_name, staffMember.last_name, staffName, staffMember.first_name, staffMember.last_name]
        );
        const classIds = classes.map(nurseryClass => nurseryClass.class_id);
        if (!classIds.length) {
            return { childIds: [], staffId: staffMember.staff_id, classIds, linkRequired: true };
        }

        const children = await query(
            'SELECT `child_id` FROM `children` WHERE `class_id` IN (?)',
            [classIds]
        );
        return {
            childIds: [...new Set(children.map(child => child.child_id))],
            staffId: staffMember.staff_id,
            classIds,
            linkRequired: false
        };
    }

    return { childIds: [], staffId: null, classIds: [], linkRequired: true };
}

function scopedWhere(scope, childAlias = 'c') {
    if (scope.childIds === null) {
        return { sql: '', values: [] };
    }
    if (scope.childIds.length === 0) {
        return { sql: ' WHERE 1 = 0', values: [] };
    }
    return { sql: ` WHERE ${childAlias}.child_id IN (?)`, values: [scope.childIds] };
}

async function fetchDashboard(user) {
    const scope = await getRecordScope(user);
    const childWhere = scopedWhere(scope);
    const childValues = childWhere.values;
    const childManagementFields = user.role === 'Administrator' || user.role === 'Head of Nursery'
        ? ', cg.`guardian_id` AS primaryGuardianId, cg.`full_name` AS guardianName, cg.`relationship` AS guardianRelationship, cg.`phone` AS guardianPhone, cg.`email` AS guardianEmail, pu.`user_id` AS parentUserId'
        : '';
    const childManagementJoins = user.role === 'Administrator' || user.role === 'Head of Nursery'
        ? ' LEFT JOIN `child_guardians` cg ON cg.`child_id` = c.`child_id` AND cg.`is_primary` = 1 LEFT JOIN `users` pu ON pu.`linked_id` = cg.`guardian_id` AND pu.`role` = \'Parent\''
        : '';
    const childrenSql = `SELECT c.child_id AS childId, c.registration_no AS registrationNo, c.first_name AS firstName, c.last_name AS lastName, c.date_of_birth AS dateOfBirth, c.gender, c.status, c.date_joined AS dateJoined, c.home_language AS homeLanguage, c.dietary_needs AS dietaryNeeds, c.medical_notes AS medicalNotes, c.photo_path AS photoData, nc.class_id AS classId, nc.class_name AS className, nc.age_band AS ageBand${childManagementFields} FROM children c LEFT JOIN nursery_classes nc ON nc.class_id = c.class_id${childManagementJoins}${childWhere.sql} ORDER BY c.first_name, c.last_name LIMIT 500`;
    const scopedRecordWhere = (alias = 'c') => scopedWhere(scope, alias);

    const [children, staff, classes, users, parentAccounts, observations, dailyCare, portfolios, assessments, reports, activities, conferences, referrals, milestones, domains, terms] = await Promise.all([
        query(childrenSql, childValues),
        user.role === 'Administrator' || user.role === 'Head of Nursery'
            ? query('SELECT `staff_id` AS staffId, `staff_no` AS staffNo, `first_name` AS firstName, `last_name` AS lastName, `gender`, `phone`, `email`, `staff_type` AS staffType, `status` FROM `staff` ORDER BY `first_name`, `last_name` LIMIT 500')
            : scope.staffId
                ? query('SELECT `staff_id` AS staffId, `staff_no` AS staffNo, `first_name` AS firstName, `last_name` AS lastName, `gender`, `phone`, `email`, `staff_type` AS staffType, `status` FROM `staff` WHERE `staff_id` = ?', [scope.staffId])
                : Promise.resolve([]),
        user.role === 'Administrator' || user.role === 'Head of Nursery'
            ? query('SELECT nc.`class_id` AS classId, nc.`class_name` AS className, nc.`age_band` AS ageBand, nc.`teacher_name` AS teacherName, nc.`assistant_name` AS assistantName, nc.`capacity`, (SELECT COUNT(*) FROM `children` c WHERE c.`class_id` = nc.`class_id`) AS childCount FROM `nursery_classes` nc ORDER BY nc.`class_name` LIMIT 500')
            : scope.classIds && scope.classIds.length
                ? query('SELECT nc.`class_id` AS classId, nc.`class_name` AS className, nc.`age_band` AS ageBand, nc.`teacher_name` AS teacherName, nc.`assistant_name` AS assistantName, nc.`capacity`, (SELECT COUNT(*) FROM `children` c WHERE c.`class_id` = nc.`class_id`) AS childCount FROM `nursery_classes` nc WHERE nc.`class_id` IN (?) ORDER BY nc.`class_name`', [scope.classIds])
                : Promise.resolve([]),
        user.role === 'Administrator'
            ? query('SELECT `user_id` AS userId, `name`, `full_name` AS fullName, `email`, `role`, `linked_id` AS linkedId, `is_active` AS isActive, `last_login` AS lastLogin, `created_at` AS createdAt, `photo_path` AS photoData FROM `users` ORDER BY `created_at` DESC LIMIT 500')
            : Promise.resolve([]),
        user.role === 'Administrator' || user.role === 'Head of Nursery'
            ? query('SELECT `user_id` AS userId, `name`, `full_name` AS fullName, `email`, `linked_id` AS linkedId FROM `users` WHERE `role` = \'Parent\' AND `is_active` = 1 ORDER BY `full_name`, `name` LIMIT 500')
            : Promise.resolve([]),
        (() => {
            const filter = scopedRecordWhere();
            return query(`SELECT o.\`observation_id\` AS observationId, o.\`child_id\` AS childId, CONCAT(c.\`first_name\`, ' ', c.\`last_name\`) AS childName, d.\`domain_name\` AS domainName, o.\`observation_date\` AS observationDate, o.\`setting\`, o.\`narrative\`, o.\`next_steps\` AS nextSteps, CONCAT(s.\`first_name\`, ' ', s.\`last_name\`) AS observerName FROM \`observations\` o JOIN \`children\` c ON c.\`child_id\` = o.\`child_id\` LEFT JOIN \`development_domains\` d ON d.\`domain_id\` = o.\`domain_id\` LEFT JOIN \`staff\` s ON s.\`staff_id\` = o.\`observer_id\`${filter.sql} ORDER BY o.\`observation_date\` DESC, o.\`created_at\` DESC LIMIT 100`, filter.values);
        })(),
        (() => {
            const filter = scopedRecordWhere();
            return query(`SELECT l.\`log_id\` AS logId, l.\`child_id\` AS childId, CONCAT(c.\`first_name\`, ' ', c.\`last_name\`) AS childName, l.\`log_date\` AS logDate, l.\`arrival_time\` AS arrivalTime, l.\`departure_time\` AS departureTime, l.\`collected_by\` AS collectedBy, l.\`meals_taken\` AS mealsTaken, l.\`nap_minutes\` AS napMinutes, l.\`toileting_notes\` AS toiletingNotes, l.\`mood\`, CONCAT(s.\`first_name\`, ' ', s.\`last_name\`) AS careGiverName FROM \`daily_care_logs\` l JOIN \`children\` c ON c.\`child_id\` = l.\`child_id\` LEFT JOIN \`staff\` s ON s.\`staff_id\` = l.\`care_giver_id\`${filter.sql} ORDER BY l.\`log_date\` DESC, l.\`created_at\` DESC LIMIT 100`, filter.values);
        })(),
        (() => {
            const filter = scopedRecordWhere();
            return query(`SELECT p.\`portfolio_id\` AS portfolioId, p.\`child_id\` AS childId, CONCAT(c.\`first_name\`, ' ', c.\`last_name\`) AS childName, p.\`item_type\` AS itemType, p.\`title\`, p.\`file_path\` AS filePath, p.\`date_created\` AS dateCreated, d.\`domain_name\` AS domainName, p.\`caregiver_note\` AS caregiverNote FROM \`portfolios\` p JOIN \`children\` c ON c.\`child_id\` = p.\`child_id\` LEFT JOIN \`development_domains\` d ON d.\`domain_id\` = p.\`domain_id\`${filter.sql} ORDER BY p.\`date_created\` DESC LIMIT 100`, filter.values);
        })(),
        (() => {
            const filter = scopedRecordWhere();
            const publishedReportJoin = user.role === 'Parent'
                ? ' JOIN `progress_reports` published ON published.`child_id` = a.`child_id` AND published.`term_id` = a.`term_id` AND published.`is_published` = 1'
                : '';
            return query(`SELECT a.\`assessment_id\` AS assessmentId, a.\`child_id\` AS childId, CONCAT(c.\`first_name\`, ' ', c.\`last_name\`) AS childName, m.\`milestone_text\` AS milestone, d.\`domain_name\` AS domainName, a.\`rating\`, a.\`evidence\`, a.\`assessment_date\` AS assessmentDate, t.\`term_name\` AS termName, t.\`academic_year\` AS academicYear FROM \`assessments\` a JOIN \`children\` c ON c.\`child_id\` = a.\`child_id\` JOIN \`milestones\` m ON m.\`milestone_id\` = a.\`milestone_id\` JOIN \`development_domains\` d ON d.\`domain_id\` = m.\`domain_id\` JOIN \`terms\` t ON t.\`term_id\` = a.\`term_id\`${publishedReportJoin}${filter.sql} ORDER BY a.\`assessment_date\` DESC LIMIT 200`, filter.values);
        })(),
        (() => {
            const filter = scopedRecordWhere();
            const publishedClause = user.role === 'Parent' ? (filter.sql ? ' AND' : ' WHERE') + ' r.`is_published` = 1' : '';
            return query(`SELECT r.\`report_id\` AS reportId, r.\`child_id\` AS childId, CONCAT(c.\`first_name\`, ' ', c.\`last_name\`) AS childName, r.\`overall_comment\` AS overallComment, r.\`strengths\`, r.\`areas_to_support\` AS areasToSupport, r.\`home_suggestions\` AS homeSuggestions, r.\`issued_date\` AS issuedDate, r.\`is_published\` AS isPublished, t.\`term_name\` AS termName, t.\`academic_year\` AS academicYear FROM \`progress_reports\` r JOIN \`children\` c ON c.\`child_id\` = r.\`child_id\` JOIN \`terms\` t ON t.\`term_id\` = r.\`term_id\`${filter.sql}${publishedClause} ORDER BY r.\`issued_date\` DESC LIMIT 100`, filter.values);
        })(),
        (() => {
            const activityFilter = scope.childIds === null
                ? { sql: '', values: [] }
                : scope.childIds.length
                    ? { sql: ' WHERE a.`class_id` IN (SELECT c.`class_id` FROM `children` c WHERE c.`child_id` IN (?))', values: [scope.childIds] }
                    : { sql: ' WHERE 1 = 0', values: [] };
            return query(`SELECT a.\`activity_id\` AS activityId, a.\`activity_name\` AS activityName, a.\`activity_date\` AS activityDate, a.\`materials\`, a.\`description\`, d.\`domain_name\` AS domainName, nc.\`class_name\` AS className FROM \`activities\` a LEFT JOIN \`nursery_classes\` nc ON nc.\`class_id\` = a.\`class_id\` LEFT JOIN \`development_domains\` d ON d.\`domain_id\` = a.\`domain_id\`${activityFilter.sql} ORDER BY a.\`activity_date\` DESC LIMIT 100`, activityFilter.values);
        })(),
        (() => {
            const filter = scopedRecordWhere();
            return query(`SELECT pc.\`conference_id\` AS conferenceId, pc.\`child_id\` AS childId, CONCAT(c.\`first_name\`, ' ', c.\`last_name\`) AS childName, pc.\`meeting_date\` AS meetingDate, pc.\`attended_by\` AS attendedBy, pc.\`discussion\`, pc.\`agreed_actions\` AS agreedActions FROM \`parent_conferences\` pc JOIN \`children\` c ON c.\`child_id\` = pc.\`child_id\`${filter.sql} ORDER BY pc.\`meeting_date\` DESC LIMIT 100`, filter.values);
        })(),
        user.role === 'Parent'
            ? Promise.resolve([])
            : (() => {
                const filter = scopedRecordWhere();
                return query(`SELECT sr.\`referral_id\` AS referralId, sr.\`child_id\` AS childId, CONCAT(c.\`first_name\`, ' ', c.\`last_name\`) AS childName, d.\`domain_name\` AS domainName, sr.\`concern\`, sr.\`referred_to\` AS referredTo, sr.\`referral_date\` AS referralDate, sr.\`outcome\`, sr.\`status\` FROM \`support_referrals\` sr JOIN \`children\` c ON c.\`child_id\` = sr.\`child_id\` LEFT JOIN \`development_domains\` d ON d.\`domain_id\` = sr.\`domain_id\`${filter.sql} ORDER BY sr.\`referral_date\` DESC LIMIT 100`, filter.values);
            })(),
        query('SELECT m.`milestone_id` AS milestoneId, m.`milestone_text` AS milestoneText, m.`age_band` AS ageBand, m.`indicator`, d.`domain_name` AS domainName FROM `milestones` m JOIN `development_domains` d ON d.`domain_id` = m.`domain_id` ORDER BY d.`sequence_no`, m.`sequence_no` LIMIT 500'),
        query('SELECT `domain_id` AS domainId, `domain_name` AS domainName, `description` FROM `development_domains` ORDER BY `sequence_no` LIMIT 100'),
        query('SELECT `term_id` AS termId, `academic_year` AS academicYear, `term_name` AS termName, `start_date` AS startDate, `end_date` AS endDate, `is_current` AS isCurrent FROM `terms` ORDER BY `start_date` DESC LIMIT 50')
    ]);

    const overview = {
        childCount: children.length,
        classCount: classes.length,
        staffCount: staff.length,
        accountCount: users.length,
        observationCount: observations.length,
        dailyCareCount: dailyCare.length,
        portfolioCount: portfolios.length,
        assessmentCount: assessments.length
    };

    return {
        role: user.role,
        linkRequired: scope.linkRequired,
        overview,
        children,
        staff,
        classes,
        users,
        parentAccounts,
        observations,
        dailyCare,
        portfolios,
        assessments,
        reports,
        activities,
        conferences,
        referrals,
        milestones,
        domains,
        terms
    };
}

app.post('/signup', async (req, res) => {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string' ||
        !name.trim() || !email.trim() || !password ||
        name.trim().length > 50 || email.trim().length > 255 || password.length > 255) {
        return res.status(400).json({ message: 'A valid name, email, and password are required.' });
    }

    try {
        const trimmedName = name.trim();
        const trimmedEmail = email.trim();
        const result = await query(
            'INSERT INTO `users` (`name`, `email`, `password`, `full_name`, `role`, `is_active`) VALUES (?, ?, ?, ?, ?, 1)',
            [trimmedName, trimmedEmail, password, trimmedName, 'Parent']
        );
        return res.status(201).json({ userId: result.insertId, role: 'Parent' });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'An account with these details already exists.' });
        }
        return sendDatabaseError(res, error, 'create your account');
    }
});

app.post('/login', async (req, res) => {
    const { identifier, password } = req.body || {};
    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
        return res.status(400).json({ message: 'Username/email and password are required.' });
    }

    try {
        const normalizedIdentifier = identifier.trim();
        const users = await query(
            'SELECT `user_id`, `name`, `full_name`, `role`, `email`, `linked_id` FROM `users` WHERE (`email` = ? OR `name` = ?) AND `password` = ? AND `is_active` = 1 ORDER BY (`name` = ?) DESC LIMIT 1',
            [normalizedIdentifier, normalizedIdentifier, password, normalizedIdentifier]
        );
        if (!users.length) {
            return res.status(401).json({ message: 'Invalid username/email or password.' });
        }

        const user = users[0];
        const token = crypto.randomBytes(32).toString('base64url');
        const expiresAt = Date.now() + SESSION_TTL_MS;
        sessions.set(token, { userId: user.user_id, expiresAt });
        await query('UPDATE `users` SET `last_login` = CURRENT_TIMESTAMP WHERE `user_id` = ?', [user.user_id]);
        return res.json({ token, expiresAt, user });
    } catch (error) {
        return sendDatabaseError(res, error, 'sign in');
    }
});

app.post('/logout', authenticate, (req, res) => {
    sessions.delete(req.sessionToken);
    return res.status(204).end();
});

app.get('/api/dashboard', authenticate, async (req, res) => {
    try {
        return res.json(await fetchDashboard(req.user));
    } catch (error) {
        return sendDatabaseError(res, error, 'load nursery records');
    }
});

app.put('/api/users/:userId', authenticate, async (req, res) => {
    if (req.user.role !== 'Administrator') {
        return res.status(403).json({ message: 'Only Administrators can update accounts.' });
    }

    const userId = Number(req.params.userId);
    const { name, fullName, email, role, isActive, password, photoData } = req.body || {};
    const allowedRoles = ['Administrator', 'Head of Nursery', 'Teacher', 'Parent'];

    if (!Number.isInteger(userId) || userId <= 0 ||
        typeof name !== 'string' || !name.trim() || name.trim().length > 50 ||
        typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length > 100 ||
        typeof email !== 'string' || !email.trim() || email.trim().length > 255 ||
        !allowedRoles.includes(role) || typeof isActive !== 'boolean' ||
        (password != null && password !== '' && (typeof password !== 'string' || password.length > 255)) ||
        (photoData != null && photoData !== '' && (typeof photoData !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(photoData) || photoData.length > 3000000))) {
        return res.status(400).json({ message: 'Provide valid account details, a supported role, and status.' });
    }

    try {
        const fields = '`name` = ?, `full_name` = ?, `email` = ?, `role` = ?, `is_active` = ?, `photo_path` = COALESCE(?, `photo_path`), `updated_at` = CURRENT_TIMESTAMP';
        const values = [name.trim(), fullName.trim(), email.trim(), role, isActive ? 1 : 0, photoData || null];
        if (typeof password === 'string' && password.trim()) {
            await query(
                'UPDATE `users` SET `name` = ?, `full_name` = ?, `email` = ?, `role` = ?, `is_active` = ?, `password` = ?, `photo_path` = COALESCE(?, `photo_path`), `updated_at` = CURRENT_TIMESTAMP WHERE `user_id` = ?',
                [name.trim(), fullName.trim(), email.trim(), role, isActive ? 1 : 0, password, photoData || null, userId]
            );
        } else {
            await query(
                `UPDATE \`users\` SET ${fields} WHERE \`user_id\` = ?`,
                [...values, userId]
            );
        }
        return res.json({ userId, role, isActive });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'A user account with that username or email already exists.' });
        return sendDatabaseError(res, error, 'update the account');
    }
});

app.post('/api/children', authenticate, async (req, res) => {
    if (req.user.role !== 'Administrator' && req.user.role !== 'Head of Nursery') {
        return res.status(403).json({ message: 'Only Administrators and the Head of Nursery can register children.' });
    }

    const {
        firstName,
        lastName,
        dateOfBirth,
        gender,
        classId,
        dateJoined,
        homeLanguage,
        dietaryNeeds,
        medicalNotes,
        photoData,
        guardianName,
        relationship,
        guardianPhone,
        guardianEmail,
        parentUserId
    } = req.body || {};
    const hasParentUser = parentUserId !== undefined && parentUserId !== null && parentUserId !== '';
    const parsedClassId = classId === undefined || classId === null || classId === '' ? null : Number(classId);
    const parsedParentUserId = hasParentUser ? Number(parentUserId) : null;

    if (!isValidChildDetails(req.body || {}, parsedClassId, parsedParentUserId, hasParentUser)) {
        return res.status(400).json({ message: 'Complete the required child and guardian details with valid values.' });
    }

    let connection;
    let transactionStarted = false;
    try {
        connection = await getConnection();
        await beginTransaction(connection);
        transactionStarted = true;

        let parentAccount = null;
        if (parsedParentUserId !== null) {
            const parentAccounts = await transactionQuery(
                connection,
                'SELECT `user_id`, `email` FROM `users` WHERE `user_id` = ? AND `role` = \'Parent\' AND `is_active` = 1 AND `linked_id` IS NULL FOR UPDATE',
                [parsedParentUserId]
            );
            if (!parentAccounts.length) {
                throw new RequestError(409, 'The selected Parent account is inactive, already linked, or no longer available.');
            }
            parentAccount = parentAccounts[0];
        }

        const temporaryRegistrationNo = `T${crypto.randomBytes(9).toString('hex')}`;
        const childResult = await transactionQuery(
            connection,
            'INSERT INTO `children` (`registration_no`, `first_name`, `last_name`, `date_of_birth`, `gender`, `class_id`, `date_joined`, `home_language`, `dietary_needs`, `medical_notes`, `photo_path`, `status`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, \'Active\')',
            [
                temporaryRegistrationNo,
                firstName.trim(),
                lastName.trim(),
                dateOfBirth,
                gender,
                parsedClassId,
                dateJoined,
                homeLanguage?.trim() || null,
                dietaryNeeds?.trim() || null,
                medicalNotes?.trim() || null,
                photoData || null
            ]
        );
        const registrationNo = `N-${new Date().getFullYear()}-${String(childResult.insertId).padStart(6, '0')}`;
        await transactionQuery(
            connection,
            'UPDATE `children` SET `registration_no` = ? WHERE `child_id` = ?',
            [registrationNo, childResult.insertId]
        );
        const guardianResult = await transactionQuery(
            connection,
            'INSERT INTO `child_guardians` (`child_id`, `full_name`, `relationship`, `phone`, `email`, `is_primary`) VALUES (?, ?, ?, ?, ?, 1)',
            [
                childResult.insertId,
                guardianName.trim(),
                relationship,
                guardianPhone.trim(),
                guardianEmail?.trim() || parentAccount?.email || null
            ]
        );

        if (parentAccount) {
            const linkResult = await transactionQuery(
                connection,
                'UPDATE `users` SET `linked_id` = ? WHERE `user_id` = ? AND `linked_id` IS NULL',
                [guardianResult.insertId, parentAccount.user_id]
            );
            if (linkResult.affectedRows !== 1) {
                throw new RequestError(409, 'The selected Parent account is no longer available.');
            }
        }

        await commitTransaction(connection);
        transactionStarted = false;
        return res.status(201).json({
            childId: childResult.insertId,
            registrationNo,
            guardianId: guardianResult.insertId,
            parentAccountLinked: Boolean(parentAccount)
        });
    } catch (error) {
        if (transactionStarted) {
            try {
                await rollbackTransaction(connection);
            } catch (rollbackError) {
                console.error('Child registration rollback failed:', rollbackError);
            }
        }
        if (error instanceof RequestError) {
            return res.status(error.status).json({ message: error.message });
        }
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'Unable to generate a unique registration number. Please try again.' });
        }
        if (error.code === 'ER_NO_REFERENCED_ROW_2') {
            return res.status(400).json({ message: 'The selected classroom no longer exists.' });
        }
        return sendDatabaseError(res, error, 'register the child');
    } finally {
        connection?.release();
    }
});

app.put('/api/children/:childId', authenticate, async (req, res) => {
    if (req.user.role !== 'Administrator' && req.user.role !== 'Head of Nursery') {
        return res.status(403).json({ message: 'Only Administrators and the Head of Nursery can edit child records.' });
    }

    const childId = Number(req.params.childId);
    if (!Number.isInteger(childId) || childId < 1) {
        return res.status(400).json({ message: 'A valid child record is required.' });
    }

    const {
        firstName,
        lastName,
        dateOfBirth,
        gender,
        classId,
        dateJoined,
        homeLanguage,
        dietaryNeeds,
        medicalNotes,
        photoData,
        status,
        guardianName,
        relationship,
        guardianPhone,
        guardianEmail,
        parentUserId
    } = req.body || {};
    const hasParentUser = parentUserId !== undefined && parentUserId !== null && parentUserId !== '';
    const parsedClassId = classId === undefined || classId === null || classId === '' ? null : Number(classId);
    const parsedParentUserId = hasParentUser ? Number(parentUserId) : null;

    if (!isValidChildDetails(req.body || {}, parsedClassId, parsedParentUserId, hasParentUser) ||
        !['Active', 'Graduated', 'Withdrawn'].includes(status)) {
        return res.status(400).json({ message: 'Complete the child and guardian details with valid values.' });
    }

    let connection;
    let transactionStarted = false;
    try {
        connection = await getConnection();
        await beginTransaction(connection);
        transactionStarted = true;

        const children = await transactionQuery(
            connection,
            'SELECT `child_id` FROM `children` WHERE `child_id` = ? FOR UPDATE',
            [childId]
        );
        if (!children.length) {
            throw new RequestError(404, 'The child record was not found.');
        }

        const guardians = await transactionQuery(
            connection,
            'SELECT `guardian_id` FROM `child_guardians` WHERE `child_id` = ? AND `is_primary` = 1 LIMIT 1 FOR UPDATE',
            [childId]
        );
        const guardianId = guardians[0]?.guardian_id || null;
        const linkedParents = guardianId
            ? await transactionQuery(
                connection,
                'SELECT `user_id` FROM `users` WHERE `role` = \'Parent\' AND `linked_id` = ? FOR UPDATE',
                [guardianId]
            )
            : [];
        let parentAccount = null;
        if (parsedParentUserId !== null) {
            const parentAccounts = await transactionQuery(
                connection,
                'SELECT `user_id`, `email` FROM `users` WHERE `user_id` = ? AND `role` = \'Parent\' AND `is_active` = 1 AND (`linked_id` IS NULL OR `linked_id` = ?) FOR UPDATE',
                [parsedParentUserId, guardianId || 0]
            );
            if (!parentAccounts.length) {
                throw new RequestError(409, 'The selected Parent account is inactive, linked to another child, or no longer available.');
            }
            parentAccount = parentAccounts[0];
        }

        await transactionQuery(
            connection,
            'UPDATE `children` SET `first_name` = ?, `last_name` = ?, `date_of_birth` = ?, `gender` = ?, `class_id` = ?, `date_joined` = ?, `home_language` = ?, `dietary_needs` = ?, `medical_notes` = ?, `photo_path` = COALESCE(?, `photo_path`), `status` = ? WHERE `child_id` = ?',
            [
                firstName.trim(),
                lastName.trim(),
                dateOfBirth,
                gender,
                parsedClassId,
                dateJoined,
                homeLanguage?.trim() || null,
                dietaryNeeds?.trim() || null,
                medicalNotes?.trim() || null,
                photoData || null,
                status,
                childId
            ]
        );

        let savedGuardianId = guardianId;
        if (savedGuardianId) {
            await transactionQuery(
                connection,
                'UPDATE `child_guardians` SET `full_name` = ?, `relationship` = ?, `phone` = ?, `email` = ?, `is_primary` = 1 WHERE `guardian_id` = ?',
                [
                    guardianName.trim(),
                    relationship,
                    guardianPhone.trim(),
                    guardianEmail?.trim() || parentAccount?.email || null,
                    savedGuardianId
                ]
            );
        } else {
            const guardianResult = await transactionQuery(
                connection,
                'INSERT INTO `child_guardians` (`child_id`, `full_name`, `relationship`, `phone`, `email`, `is_primary`) VALUES (?, ?, ?, ?, ?, 1)',
                [childId, guardianName.trim(), relationship, guardianPhone.trim(), guardianEmail?.trim() || parentAccount?.email || null]
            );
            savedGuardianId = guardianResult.insertId;
        }

        if (guardianId) {
            await transactionQuery(
                connection,
                'UPDATE `users` SET `linked_id` = NULL WHERE `role` = \'Parent\' AND `linked_id` = ? AND (? IS NULL OR `user_id` <> ?)',
                [guardianId, parsedParentUserId, parsedParentUserId]
            );
        }
        if (parentAccount) {
            const linkResult = await transactionQuery(
                connection,
                'UPDATE `users` SET `linked_id` = ? WHERE `user_id` = ? AND (`linked_id` IS NULL OR `linked_id` = ?)',
                [savedGuardianId, parentAccount.user_id, guardianId || 0]
            );
            if (linkResult.affectedRows !== 1) {
                throw new RequestError(409, 'The selected Parent account is no longer available.');
            }
        }

        await commitTransaction(connection);
        transactionStarted = false;
        return res.json({ childId, guardianId: savedGuardianId, parentAccountLinked: Boolean(parentAccount) });
    } catch (error) {
        if (transactionStarted) {
            try {
                await rollbackTransaction(connection);
            } catch (rollbackError) {
                console.error('Child record update rollback failed:', rollbackError);
            }
        }
        if (error instanceof RequestError) {
            return res.status(error.status).json({ message: error.message });
        }
        if (error.code === 'ER_NO_REFERENCED_ROW_2') {
            return res.status(400).json({ message: 'The selected classroom no longer exists.' });
        }
        return sendDatabaseError(res, error, 'update the child record');
    } finally {
        connection?.release();
    }
});

app.post('/api/observations', authenticate, async (req, res) => {
    if (req.user.role !== 'Teacher') {
        return res.status(403).json({ message: 'Only Teacher accounts can create observations.' });
    }
    const { childId, domainId, setting, narrative, nextSteps } = req.body || {};
    if (!Number.isInteger(Number(childId)) || Number(childId) < 1 ||
        (domainId != null && (!Number.isInteger(Number(domainId)) || Number(domainId) < 1)) ||
        typeof narrative !== 'string' || !narrative.trim() ||
        (setting != null && (typeof setting !== 'string' || setting.length > 80)) ||
        (nextSteps != null && (typeof nextSteps !== 'string' || nextSteps.length > 255)) ||
        narrative.length > 10000) {
        return res.status(400).json({ message: 'Provide a child and valid observation details.' });
    }

    try {
        const scope = await getRecordScope(req.user);
        const parsedChildId = Number(childId);
        if (!scope.childIds.includes(parsedChildId)) {
            return res.status(403).json({ message: 'You can only add observations for children in your assigned classes.' });
        }
        const result = await query(
            'INSERT INTO `observations` (`child_id`, `domain_id`, `observation_date`, `setting`, `narrative`, `next_steps`, `observer_id`) VALUES (?, ?, CURDATE(), ?, ?, ?, ?)',
            [parsedChildId, domainId == null ? null : Number(domainId), setting?.trim() || null, narrative.trim(), nextSteps?.trim() || null, scope.staffId]
        );
        return res.status(201).json({ observationId: result.insertId });
    } catch (error) {
        return sendDatabaseError(res, error, 'save the observation');
    }
});

app.post('/api/daily-care', authenticate, async (req, res) => {
    if (req.user.role !== 'Teacher') {
        return res.status(403).json({ message: 'Only Teacher accounts can create daily care records.' });
    }
    const { childId, mealsTaken, napMinutes, toiletingNotes, mood } = req.body || {};
    const meals = ['All', 'Most', 'Some', 'None'];
    const moods = ['Happy', 'Calm', 'Tired', 'Unsettled', 'Unwell'];
    if (!Number.isInteger(Number(childId)) || Number(childId) < 1 ||
        (mealsTaken != null && !meals.includes(mealsTaken)) ||
        (mood != null && !moods.includes(mood)) ||
        (napMinutes != null && (!Number.isInteger(Number(napMinutes)) || Number(napMinutes) < 0 || Number(napMinutes) > 1440)) ||
        (toiletingNotes != null && (typeof toiletingNotes !== 'string' || toiletingNotes.length > 150))) {
        return res.status(400).json({ message: 'Provide a child and valid daily care details.' });
    }

    try {
        const scope = await getRecordScope(req.user);
        const parsedChildId = Number(childId);
        if (!scope.childIds.includes(parsedChildId)) {
            return res.status(403).json({ message: 'You can only add care records for children in your assigned classes.' });
        }
        const result = await query(
            'INSERT INTO `daily_care_logs` (`child_id`, `log_date`, `meals_taken`, `nap_minutes`, `toileting_notes`, `mood`, `care_giver_id`) VALUES (?, CURDATE(), ?, ?, ?, ?, ?)',
            [parsedChildId, mealsTaken || null, napMinutes == null ? null : Number(napMinutes), toiletingNotes?.trim() || null, mood || null, scope.staffId]
        );
        return res.status(201).json({ logId: result.insertId });
    } catch (error) {
        return sendDatabaseError(res, error, 'save the daily care record');
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
