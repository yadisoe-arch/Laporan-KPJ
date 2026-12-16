const admin = require('firebase-admin');
const readline = require('node:readline');
const {
    hashPassword,
    indexId,
    validateName,
    validatePassword,
    validateUsername,
} = require('../auth-utils');

function prompt(label) {
    const interface_ = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise(resolve => interface_.question(label, answer => {
        interface_.close();
        resolve(answer);
    }));
}

function promptHidden(label) {
    if (!process.stdin.isTTY) throw new Error('Jalankan skrip ini di terminal interaktif agar kata sandi tidak tampil.');
    process.stdout.write(label);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    return new Promise((resolve, reject) => {
        let value = '';
        const onData = chunk => {
            const character = chunk.toString();
            if (character === '\u0003') {
                process.stdin.setRawMode(false);
                process.stdin.pause();
                reject(new Error('Dibatalkan.'));
            } else if (character === '\r' || character === '\n') {
                process.stdin.setRawMode(false);
                process.stdin.pause();
                process.stdin.removeListener('data', onData);
                process.stdout.write('\n');
                resolve(value);
            } else if (character === '\u007f' || character === '\b') {
                value = value.slice(0, -1);
            } else {
                value += character;
            }
        };
        process.stdin.on('data', onData);
    });
}

async function main() {
    const projectId = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID;
    if (!projectId) throw new Error('Atur GCLOUD_PROJECT atau FIREBASE_PROJECT_ID ke Firebase project ID.');
    admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId });
    const db = admin.firestore();

    const username = validateUsername((await prompt('Username admin: ')).trim());
    const name = validateName((await prompt('Nama lengkap admin: ')).trim());
    const password = validatePassword(await promptHidden('Kata sandi admin (min. 12 karakter): '));
    if (password !== await promptHidden('Ulangi kata sandi admin: ')) {
        throw new Error('Kata sandi tidak cocok.');
    }
    const passwordHash = await hashPassword(password);
    const userRef = db.collection('users').doc();
    const indexRef = db.collection('usernameIndex').doc(indexId(username));

    await db.runTransaction(async transaction => {
        const [existingIndex, admins] = await Promise.all([
            transaction.get(indexRef),
            transaction.get(db.collection('users').where('role', '==', 'admin')),
        ]);
        if (existingIndex.exists) throw new Error('Username sudah digunakan.');
        if (!admins.empty) throw new Error('Admin sudah tersedia. Gunakan menu manajemen akun di aplikasi.');
        transaction.set(userRef, {
            username,
            name,
            role: 'admin',
            disabled: false,
            sessionVersion: 1,
            passwordHash,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        transaction.set(indexRef, { uid: userRef.id });
    });
    console.log(`Admin "${username}" berhasil dibuat.`);
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
