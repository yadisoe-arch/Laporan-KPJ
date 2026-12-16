const { createHash, randomUUID } = require('node:crypto');
const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const {
    hashPassword,
    indexId,
    validateName,
    validatePassword,
    validateUsername,
    verifyPassword,
} = require('./auth-utils');

admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();
const REGION = 'us-central1';
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const DUMMY_PASSWORD_HASH = `scrypt$16384$${'0'.repeat(32)}$${'0'.repeat(128)}`;

function fail(code, message) {
    throw new HttpsError(code, message);
}

function validatePayload(data) {
    if (!data || typeof data !== 'object') fail('invalid-argument', 'Data akun tidak valid.');
}

function loginAttemptId(username, ip) {
    return createHash('sha256').update(`${usernameKeyForLimit(username)}:${ip}`).digest('hex');
}

function usernameKeyForLimit(username) {
    return String(username || '').trim().toLocaleLowerCase('en-US').slice(0, 80);
}

async function consumeLoginAttempt(username, ip) {
    const ref = db.collection('_loginAttempts').doc(loginAttemptId(username, ip));
    const now = Date.now();
    return db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        const data = snapshot.exists ? snapshot.data() : {};
        const startedAt = Number(data.startedAt || 0);
        const count = startedAt > now - LOGIN_WINDOW_MS ? Number(data.count || 0) : 0;
        if (count >= MAX_LOGIN_ATTEMPTS) return false;
        transaction.set(ref, { startedAt: count ? startedAt : now, count: count + 1 });
        return true;
    });
}

async function requireAdmin(request) {
    if (!request.auth || request.auth.token.appUser !== true) fail('unauthenticated', 'Silakan masuk terlebih dahulu.');
    const userSnapshot = await db.collection('users').doc(request.auth.uid).get();
    if (!userSnapshot.exists || userSnapshot.get('role') !== 'admin' ||
        userSnapshot.get('disabled') === true ||
        request.auth.token.sessionVersion !== userSnapshot.get('sessionVersion')) {
        fail('permission-denied', 'Hanya admin yang dapat mengelola akun.');
    }
}

exports.authenticateWithUsername = onCall({ region: REGION }, async request => {
    validatePayload(request.data);
    const username = typeof request.data.username === 'string' ? request.data.username.trim() : '';
    const password = typeof request.data.password === 'string' ? request.data.password : '';
    if (!username || !password || username.length > 80 || password.length > 128) {
        fail('unauthenticated', 'Username atau kata sandi tidak valid.');
    }

    const ip = String(request.rawRequest.ip || 'unknown');
    if (!await consumeLoginAttempt(username, ip)) {
        fail('resource-exhausted', 'Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.');
    }

    const indexRef = db.collection('usernameIndex').doc(indexId(username));
    const indexSnapshot = await indexRef.get();
    const userSnapshot = indexSnapshot.exists
        ? await db.collection('users').doc(indexSnapshot.get('uid')).get()
        : null;
    const user = userSnapshot && userSnapshot.exists ? userSnapshot.data() : null;
    const passwordMatches = await verifyPassword(password, user ? user.passwordHash : DUMMY_PASSWORD_HASH);
    if (!user || !passwordMatches || user.username !== username || user.disabled === true) {
        fail('unauthenticated', 'Username atau kata sandi salah.');
    }

    const customToken = await auth.createCustomToken(userSnapshot.id, {
        appUser: true,
        username: user.username,
        name: user.name,
        role: user.role,
        sessionVersion: user.sessionVersion,
    });
    return {
        customToken,
        user: { id: userSnapshot.id, username: user.username, name: user.name, role: user.role },
    };
});

exports.listUsers = onCall({ region: REGION }, async request => {
    await requireAdmin(request);
    const snapshot = await db.collection('users').get();
    return {
        users: snapshot.docs.map(doc => ({
            id: doc.id,
            username: doc.get('username'),
            name: doc.get('name'),
            role: doc.get('role'),
            disabled: doc.get('disabled') === true,
        })),
    };
});

exports.saveUser = onCall({ region: REGION }, async request => {
    await requireAdmin(request);
    validatePayload(request.data);

    const id = typeof request.data.id === 'string' ? request.data.id : '';
    const username = validateUsername(request.data.username);
    const name = validateName(request.data.name);
    const role = request.data.role;
    if (!['admin', 'user'].includes(role)) fail('invalid-argument', 'Peran akun tidak valid.');
    const password = request.data.password || '';
    if (!id && !password) fail('invalid-argument', 'Kata sandi wajib diisi untuk akun baru.');
    if (password) validatePassword(password);
    if (id && id === request.auth.uid && role !== 'admin') {
        fail('failed-precondition', 'Admin tidak dapat menurunkan peran akunnya sendiri.');
    }

    const newId = id || randomUUID();
    const userRef = db.collection('users').doc(newId);
    const newIndexRef = db.collection('usernameIndex').doc(indexId(username));
    const newPasswordHash = password ? await hashPassword(password) : null;

    await db.runTransaction(async transaction => {
        const [existingUser, newIndex] = await Promise.all([
            transaction.get(userRef),
            transaction.get(newIndexRef),
        ]);
        if (id && !existingUser.exists) fail('not-found', 'Akun tidak ditemukan.');
        if (newIndex.exists && newIndex.get('uid') !== newId) {
            fail('already-exists', 'Username sudah digunakan.');
        }

        const oldUsername = existingUser.exists ? existingUser.get('username') : null;
        if (oldUsername && indexId(oldUsername) !== indexId(username)) {
            transaction.delete(db.collection('usernameIndex').doc(indexId(oldUsername)));
        }
        transaction.set(newIndexRef, { uid: newId });
        const previousVersion = existingUser.exists ? (existingUser.get('sessionVersion') || 1) : 1;
        const sessionVersion = existingUser.exists && (newPasswordHash || role !== existingUser.get('role'))
            ? previousVersion + 1 : previousVersion;
        transaction.set(userRef, {
            username,
            name,
            role,
            disabled: false,
            sessionVersion,
            ...(newPasswordHash ? { passwordHash: newPasswordHash } : {}),
            ...(!existingUser.exists ? { createdAt: admin.firestore.FieldValue.serverTimestamp() } : {}),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
    });
    return { id: newId };
});

exports.deleteUser = onCall({ region: REGION }, async request => {
    await requireAdmin(request);
    validatePayload(request.data);
    const id = typeof request.data.id === 'string' ? request.data.id : '';
    if (!id || id === request.auth.uid) fail('failed-precondition', 'Tidak dapat menghapus akun sendiri.');

    const userRef = db.collection('users').doc(id);
    await db.runTransaction(async transaction => {
        const target = await transaction.get(userRef);
        if (!target.exists) fail('not-found', 'Akun tidak ditemukan.');
        if (target.get('role') === 'admin') {
            const admins = await transaction.get(db.collection('users').where('role', '==', 'admin'));
            if (admins.size <= 1) fail('failed-precondition', 'Tidak dapat menghapus satu-satunya admin.');
        }
        transaction.delete(db.collection('usernameIndex').doc(indexId(target.get('username'))));
        transaction.delete(userRef);
    });

    try {
        await auth.deleteUser(id);
    } catch (error) {
        if (error.code !== 'auth/user-not-found') throw error;
    }
    return { success: true };
});
