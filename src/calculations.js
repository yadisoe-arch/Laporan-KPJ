export const MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agt", "Sep", "Okt", "Nov", "Des"];

// --- CALCULATION LOGIC & FORMATTERS ---
export const calcBor = (isi, cap) => (!cap || cap === 0) ? '0' : parseFloat(((isi / cap) * 100).toFixed(2)).toString();
export const getBorColor = (borValue) => { let val = parseFloat(borValue); if (val === 0 || isNaN(val)) return 'text-black'; if (val >= 80) return 'text-red-600'; return 'text-green-600'; };
export const getBorBgColor = (borValue) => { let val = parseFloat(borValue); if (val === 0 || isNaN(val)) return 'bg-gray-400'; if (val >= 80) return 'bg-red-500'; return 'bg-green-500'; };
export const formatTanggalWA = (tgl) => {
    if(!tgl) return "";
    const parts = String(tgl).split('-');
    if(parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        if (!isNaN(y) && m >= 0 && m < 12 && !isNaN(d)) {
            return `${d} ${MONTH_NAMES[m]} ${y}`;
        }
    }
    const dObj = new Date(tgl);
    if(isNaN(dObj)) return tgl;
    return `${dObj.getDate()} ${MONTH_NAMES[dObj.getMonth()]} ${dObj.getFullYear()}`;
};

export const parseYMD = (dateStr) => {
    if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(`${dateStr}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateStr) return null;
    return { year, month, day };
};

// Helper to normalize archive documents (supports both v17 rich archives & legacy v16 flat archives)
export const normalizeArchiveDoc = (doc, currentUnits, currentSpc) => {
    const parsedDate = parseYMD(doc.tanggal);
    const inapTerisi = Number(doc.inap_terisi || 0);
    const inapKapasitas = Number(doc.inap_kapasitas ?? 295);
    const borRs = parseFloat(doc.bor_rs ?? calcBor(inapTerisi, inapKapasitas)) || 0;
    const borRsPanggil = parseFloat(doc.bor_rs_panggil ?? borRs) || 0;

    // Parse rincian_dirawat if individual fields not present
    let dariIgd = Number(doc.igd_dari_igd ?? 0);
    let dariNeo = Number(doc.igd_dari_neo ?? 0);
    let dariPoli = Number(doc.igd_dari_poli ?? 0);
    if (doc.igd_dari_igd === undefined && doc.rincian_dirawat) {
        const mIgd = String(doc.rincian_dirawat).match(/IGD:\s*(\d+)/i);
        const mNeo = String(doc.rincian_dirawat).match(/Neo:\s*(\d+)/i);
        const mPoli = String(doc.rincian_dirawat).match(/Poli:\s*(\d+)/i);
        if (mIgd) dariIgd = parseInt(mIgd[1], 10);
        if (mNeo) dariNeo = parseInt(mNeo[1], 10);
        if (mPoli) dariPoli = parseInt(mPoli[1], 10);
    }

    // Room metrics extraction
    let roomsMetrics = doc.rooms_metrics || null;
    if (!roomsMetrics) {
        roomsMetrics = {};
        currentUnits.forEach(ut => {
            const fieldKey = `r_${ut.id}`;
            const rawStr = doc[fieldKey] || '';
            const match = String(rawStr).match(/Isi:\s*(\d+)\s*\/\s*(\d+)/i);
            let defaultCap = ut.beds.reduce((s, b) => s + b.cap, 0) + (ut.id === 'id' ? (parseInt(currentSpc.hd_cap) || 0) : 0);
            if (match) {
                const occ = parseInt(match[1], 10);
                const cap = parseInt(match[2], 10) || defaultCap;
                roomsMetrics[ut.id] = { name: ut.name, cat: ut.cat, occ, cap, bor: parseFloat(calcBor(occ, cap)) };
            } else {
                roomsMetrics[ut.id] = { name: ut.name, cat: ut.cat, occ: 0, cap: defaultCap, bor: 0 };
            }
        });
    }

    // Class metrics extraction
    let classMetrics = doc.class_metrics || null;
    if (!classMetrics) {
        const sumCapFor = (clsArr) => {
            let c = 0;
            currentUnits.forEach(ut => ut.beds.forEach(b => { if (clsArr.includes(b.class)) c += b.cap; }));
            return c;
        };
        const cVipAbc = sumCapFor(['VIP A', 'VIP B', 'VIP C']);
        const cVipUtama = sumCapFor(['VIP Utama']);
        const cKls1 = sumCapFor(['Kelas 1', '1 KRIS']);
        const cKls2 = sumCapFor(['Kelas 2', '2 KRIS']);
        const cKls3 = sumCapFor(['Kelas 3', '3 KRIS']);
        const cKris1 = sumCapFor(['1 KRIS']);
        const cKris2 = sumCapFor(['2 KRIS']);
        const cKris3 = sumCapFor(['3 KRIS']);
        const cNonKris1 = sumCapFor(['Kelas 1']);
        const cNonKris2 = sumCapFor(['Kelas 2']);
        const cNonKris3 = sumCapFor(['Kelas 3']);
        const cIcu = sumCapFor(['ICU']) + (parseInt(currentSpc.hd_cap) || 2);
        const cHcu = sumCapFor(['HCU Dewasa', 'HCU Isolasi']);
        const cIcuIso = sumCapFor(['ICU Isolasi']);
        const cNicu = sumCapFor(['NICU']);
        const cPicuAnak = sumCapFor(['PICU', 'HCU Anak']);
        const cNeo = sumCapFor(['Neonatal', 'Isolasi Neo']);

        const mk = (occ, cap) => ({ occ: Number(occ || 0), cap, bor: parseFloat(calcBor(Number(occ || 0), cap)) });
        classMetrics = {
            vip_abc: mk(doc.vip_abc_occ, cVipAbc),
            vip_utama: mk(doc.vip_utama_occ, cVipUtama),
            kelas_1: mk(doc.kelas1_occ, cKls1),
            kelas_2: mk(doc.kelas2_occ, cKls2),
            kelas_3: mk(doc.kelas3_occ, cKls3),
            kris_total: mk(doc.kris_total, cKris1 + cKris2 + cKris3),
            kris_1: mk(doc.kris1, cKris1),
            kris_2: mk(doc.kris2, cKris2),
            kris_3: mk(doc.kris3, cKris3),
            nonkris_total: mk(doc.nonkris_total, cNonKris1 + cNonKris2 + cNonKris3),
            nonkris_1: mk(doc.nonkris1, cNonKris1),
            nonkris_2: mk(doc.nonkris2, cNonKris2),
            nonkris_3: mk(doc.nonkris3, cNonKris3),
            icu_hd: mk(doc.icu_occ, cIcu),
            hcu: mk(doc.hcu_combined_occ, cHcu),
            icu_iso: mk(doc.icu_iso_occ, cIcuIso),
            nicu: mk(doc.nicu_occ, cNicu),
            picu_anak: mk((Number(doc.picu_occ || 0) + Number(doc.hcu_anak_occ || 0)), cPicuAnak),
            neonatal: roomsMetrics.neo ? { occ: roomsMetrics.neo.occ, cap: roomsMetrics.neo.cap, bor: roomsMetrics.neo.bor } : mk(0, cNeo)
        };
    }

    return {
        ...doc,
        _parsedDate: parsedDate,
        _inapTerisi: inapTerisi,
        _inapKapasitas: inapKapasitas,
        _borRs: borRs,
        _borRsPanggil: borRsPanggil,
        _igdKunjungan: Number(doc.igd_kunjungan || 0),
        _dirawatTotal: Number(doc.dirawat_total || (dariIgd + dariNeo + dariPoli)),
        _dariIgd: dariIgd,
        _dariNeo: dariNeo,
        _dariPoli: dariPoli,
        _pulangRanap: Number(doc.pulang_ranap || 0),
        _wlTotal: Number(doc.wl_total || 0),
        _wlLaki: Number(doc.wl_laki || 0),
        _wlPerempuan: Number(doc.wl_perempuan || 0),
        _wlAnak: Number(doc.wl_anak || 0),
        _wlHcu: Number(doc.wl_hcu || 0),
        _wlIso: Number(doc.wl_iso || 0),
        _wlObs: Number(doc.wl_obs || 0),
        _ventTotal: Number(doc.vent_total || 0),
        _roomsMetrics: roomsMetrics,
        _classMetrics: classMetrics
    };
};

