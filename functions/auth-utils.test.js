const test = require('node:test');
const assert = require('node:assert/strict');
const {
    hashPassword,
    indexId,
    validateName,
    validatePassword,
    validateUsername,
    verifyPassword,
} = require('./auth-utils');

test('password hashes verify without storing the original password', async () => {
    const password = 'correct horse battery staple';
    const hash = await hashPassword(password);

    assert.match(hash, /^scrypt\$16384\$/);
    assert.notEqual(hash, password);
    assert.equal(await verifyPassword(password, hash), true);
    assert.equal(await verifyPassword('wrong password', hash), false);
    assert.equal(await verifyPassword(password, 'invalid'), false);
});

test('account fields enforce safe input bounds', () => {
    assert.equal(validateUsername('ward.user_1'), 'ward.user_1');
    assert.equal(validateName('Ward User'), 'Ward User');
    assert.equal(validatePassword('a sufficiently long password'), 'a sufficiently long password');
    assert.throws(() => validateUsername('ab'));
    assert.throws(() => validateUsername('not valid'));
    assert.throws(() => validateName(' '));
    assert.throws(() => validatePassword('short'));
});

test('username index IDs are case-insensitive', () => {
    assert.equal(indexId('WardUser'), indexId('warduser'));
});
