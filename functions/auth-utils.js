const {
    randomBytes,
    scrypt: scryptCallback,
    timingSafeEqual,
} = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(scryptCallback);

function validateUsername(value) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9._-]{3,32}$/.test(value)) {
        throw new Error('Username harus 3-32 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.');
    }
    return value;
}

function validateName(value) {
    if (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > 80) {
        throw new Error('Nama harus 2-80 karakter.');
    }
    return value.trim();
}

function validatePassword(value) {
    if (typeof value !== 'string' || value.length < 12 || value.length > 128) {
        throw new Error('Kata sandi harus 12-128 karakter.');
    }
    return value;
}

function usernameKey(username) {
    return username.toLocaleLowerCase('en-US');
}

function indexId(username) {
    return require('node:crypto')
        .createHash('sha256')
        .update(usernameKey(username))
        .digest('hex');
}

async function hashPassword(password) {
    const salt = randomBytes(16);
    const derivedKey = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
    return `scrypt$16384$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, encodedHash) {
    const [algorithm, cost, saltHex, hashHex] = String(encodedHash || '').split('$');
    if (algorithm !== 'scrypt' || cost !== '16384' || !/^[a-f0-9]{32}$/.test(saltHex || '') || !/^[a-f0-9]{128}$/.test(hashHex || '')) {
        return false;
    }
    const expected = Buffer.from(hashHex, 'hex');
    const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1 });
    return timingSafeEqual(actual, expected);
}

module.exports = {
    hashPassword,
    indexId,
    validateName,
    validatePassword,
    validateUsername,
    verifyPassword,
};
