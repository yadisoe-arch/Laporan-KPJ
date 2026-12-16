import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { DRAFT_KEY, readLocalDraft, writeLocalDraft, validateDraft, validateArchive, saveDraftTransaction } from '../persistence.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const draft = () => ({
    u: {
        tanggal: '2026-12-15', shift: 'SIANG',
        rencanaBedah: 0, rencanaCathlab: 0, rencanaAll: 0,
        igdKunjungan: 0, igdDariIgd: 0, igdDariNeo: 0, igdDariPoli: 0,
        pulangSebelumnya: 0, pulangSekarang: 0, wlLaki: 0, wlPerempuan: 0,
        wlAnak: 0, wlHcu: 0, wlIso: 0, wlObs: 0,
    },
    txt: { pelayanan: 'Tidak ada' },
    units: [{ id: 'a', name: 'Ruangan A', beds: [{ class: 'Kelas 1', cap: 10, occ: 5 }] }],
    spc: {},
});

function storage(initial = {}) {
    const data = new Map(Object.entries(initial));
    return {
        getItem: key => data.has(key) ? data.get(key) : null,
        setItem: (key, value) => data.set(key, value),
    };
}

test('migrates legacy local data without deleting old data and saves versioned draft', () => {
    const original = draft();
    const local = storage({
        mod_rsai_v16_u: JSON.stringify(original.u),
        mod_rsai_v16_txt: JSON.stringify(original.txt),
        mod_rsai_v16_units: JSON.stringify(original.units),
    });
    const restored = readLocalDraft(local, original);
    writeLocalDraft(local, restored);
    assert.equal(JSON.parse(local.getItem(DRAFT_KEY)).schemaVersion, 1);
    assert.ok(local.getItem('mod_rsai_v16_u'));
    assert.deepEqual(readLocalDraft(local, original).units, original.units);
});

test('rejects future schema, damaged draft and over-capacity before saving', () => {
    assert.throws(() => validateDraft({ ...draft(), schemaVersion: 2 }), /versi/i);
    assert.throws(() => validateDraft({ ...draft(), units: null }), /draft/i);
    const invalid = draft();
    invalid.units[0].beds[0].occ = 11;
    assert.throws(() => validateDraft(invalid, { strict: true }), /keterisian/i);
    assert.throws(() => validateArchive({ tanggal: '2026-12-15', shift: 'PAGI', schemaVersion: 99 }), /versi/i);
});

test('cloud transaction refuses stale revision and never writes', async () => {
    let written = false;
    const db = { runTransaction: callback => callback({
        get: async () => ({ exists: true, data: () => ({ revision: 'newer' }) }),
        set: () => { written = true; },
    }) };
    await assert.rejects(saveDraftTransaction(db, {}, 'revision:older', draft()), /berubah/);
    assert.equal(written, false);
});

test('cloud transaction creates and advances revision only when expected revision matches', async () => {
    let written;
    const db = { runTransaction: callback => callback({
        get: async () => ({ exists: false }),
        set: (_ref, value) => { written = value; },
    }) };
    const revision = await saveDraftTransaction(db, {}, null, draft());
    assert.equal(revision, `revision:${written.revision}`);
    assert.equal(written.schemaVersion, 1);
});
