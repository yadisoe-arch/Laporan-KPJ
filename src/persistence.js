export const SCHEMA_VERSION = 1;
export const DRAFT_KEY = 'mod_rsai_draft_v1';
export const BACKUP_KEY = 'mod_rsai_draft_backup_v1';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const numericFields = [
    'rencanaBedah', 'rencanaCathlab', 'rencanaAll', 'igdKunjungan', 'igdDariIgd',
    'igdDariNeo', 'igdDariPoli', 'pulangSebelumnya', 'pulangSekarang',
    'wlLaki', 'wlPerempuan', 'wlAnak', 'wlHcu', 'wlIso', 'wlObs',
];

export function validateVersion(record) {
    if (!isObject(record)) throw new Error('Data bukan objek yang valid.');
    if (record.schemaVersion !== undefined &&
        (!Number.isInteger(record.schemaVersion) || record.schemaVersion < 1 || record.schemaVersion > SCHEMA_VERSION)) {
        throw new Error('Versi data tidak didukung. Perbarui aplikasi sebelum membuka data ini.');
    }
}

export function validateDraft(record, { strict = false } = {}) {
    validateVersion(record);
    if (!isObject(record.u) || !isObject(record.txt) || !Array.isArray(record.units) || !isObject(record.spc)) {
        throw new Error('Draft tidak lengkap atau rusak.');
    }
    if ((record.spc.rg !== undefined && !isObject(record.spc.rg)) ||
        (record.spc.raudhah_details !== undefined && !isObject(record.spc.raudhah_details))) {
        throw new Error('Data khusus draft tidak valid.');
    }
    if (!record.units.every(unit => isObject(unit) && typeof unit.id === 'string' &&
        typeof unit.name === 'string' && Array.isArray(unit.beds) &&
        unit.beds.every(bed => isObject(bed) && typeof bed.class === 'string' &&
            typeof bed.cap === 'number' && Number.isFinite(bed.cap) &&
            typeof bed.occ === 'number' && Number.isFinite(bed.occ)))) {
        throw new Error('Data kapasitas atau keterisian ruangan tidak valid.');
    }
    if (Object.values(record.txt).some(value => typeof value !== 'string')) {
        throw new Error('Data narasi tidak valid.');
    }
    if (strict) {
        const date = record.u.tanggal;
        const parsed = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
        if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ||
            !['PAGI', 'SIANG', 'MALAM'].includes(record.u.shift)) {
            throw new Error('Tanggal atau shift laporan tidak valid.');
        }
        for (const field of numericFields) {
            const value = record.u[field];
            if (value === '' || value === null || value === undefined || !Number.isInteger(Number(value)) || Number(value) < 0) {
                throw new Error(`Nilai ${field} harus berupa bilangan bulat 0 atau lebih.`);
            }
        }
        for (const unit of record.units) {
            for (const bed of unit.beds) {
                if (!Number.isInteger(bed.cap) || !Number.isInteger(bed.occ) || bed.cap < 0 || bed.occ < 0 || bed.occ > bed.cap) {
                    throw new Error(`Keterisian ${unit.name} (${bed.class}) harus antara 0 dan kapasitasnya.`);
                }
            }
            if (unit.id === 'ns2' || unit.id === 'ns3') {
                const primary = unit.beds.reduce((largest, bed) => !largest || bed.cap > largest.cap ? bed : largest, null);
                if (primary && primary.occ + Number(record.spc[`${unit.id}_kon`] || 0) > primary.cap) {
                    throw new Error(`Jumlah pasien ${unit.name} melebihi kapasitas kelas utama.`);
                }
            }
        }
        const checkSpecialNumbers = (value, path) => {
            if (typeof value === 'number' && (!Number.isInteger(value) || value < 0)) {
                throw new Error(`Nilai ${path} harus berupa bilangan bulat 0 atau lebih.`);
            }
            if (isObject(value)) {
                Object.entries(value).forEach(([key, child]) => checkSpecialNumbers(child, `${path}.${key}`));
            }
        };
        checkSpecialNumbers(record.spc, 'data khusus');
        if (typeof record.spc.hd_cap === 'number' &&
            (Number(record.spc.hd_icu || 0) + Number(record.spc.hd_non_icu || 0)) > record.spc.hd_cap) {
            throw new Error('Jumlah pasien HD melebihi kapasitas bed HD.');
        }
    }
    return record;
}

export function validateArchive(record) {
    validateVersion(record);
    if (typeof record.tanggal !== 'string' || typeof record.shift !== 'string') {
        throw new Error('Tanggal atau shift arsip tidak valid.');
    }
    if (record.raw_state) {
        const state = record.raw_state;
        validateDraft({
            u: state.u,
            txt: state.txt,
            units: state.units,
            spc: state.spc_values,
        }, { strict: true });
    }
    return record;
}

export function readLocalDraft(storage, defaults) {
    const saved = storage.getItem(DRAFT_KEY);
    if (saved !== null) return validateDraft(JSON.parse(saved));
    const read = (key, fallback) => {
        const value = storage.getItem(key);
        return value === null ? fallback : JSON.parse(value);
    };
    return validateDraft({
        schemaVersion: SCHEMA_VERSION,
        u: read('mod_rsai_v16_u', defaults.u),
        txt: read('mod_rsai_v16_txt', defaults.txt),
        units: read('mod_rsai_v16_units', defaults.units),
        spc: { ...defaults.spc, ...read('mod_rsai_v16_spc', {}) },
    });
}

export function writeLocalDraft(storage, draft, key = DRAFT_KEY) {
    validateDraft(draft);
    storage.setItem(key, JSON.stringify({ ...draft, schemaVersion: SCHEMA_VERSION }));
}

export function revisionOf(snapshot) {
    if (!snapshot.exists) return null;
    const data = snapshot.data();
    return data.revision ? `revision:${data.revision}` : `legacy:${JSON.stringify(data)}`;
}

export async function saveDraftTransaction(db, ref, expectedRevision, draft) {
    if (expectedRevision === undefined) {
        throw new Error('Tarik draft cloud terlebih dahulu untuk memastikan tidak ada perubahan yang tertimpa.');
    }
    validateDraft(draft, { strict: true });
    const revision = crypto.randomUUID();
    await db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        if (revisionOf(snapshot) !== expectedRevision) {
            throw new Error('Draft cloud telah berubah. Tarik kembali draft sebelum menyimpan.');
        }
        transaction.set(ref, { ...draft, schemaVersion: SCHEMA_VERSION, revision });
    });
    return `revision:${revision}`;
}
