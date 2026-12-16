import { MONTH_NAMES, MONTH_SHORT, normalizeArchiveDoc } from './calculations.js';

export function filterKpiData(activeArchivePool, units, spc, { kpiYear, kpiPeriodMode, kpiMonth, kpiQuarter, kpiSemester, kpiShiftFilter }) {
        return activeArchivePool
            .map(d => normalizeArchiveDoc(d, units, spc))
            .filter(d => {
                if (!d._parsedDate) return false;
                if (d._parsedDate.year !== parseInt(kpiYear, 10)) return false;
                if (kpiShiftFilter !== 'ALL' && d.shift !== kpiShiftFilter) return false;

                const m = d._parsedDate.month;
                if (kpiPeriodMode === 'bulanan') return m === parseInt(kpiMonth, 10);
                if (kpiPeriodMode === 'triwulan') {
                    const q = parseInt(kpiQuarter, 10);
                    return m >= (q - 1) * 3 + 1 && m <= q * 3;
                }
                if (kpiPeriodMode === 'semester') {
                    const s = parseInt(kpiSemester, 10);
                    return s === 1 ? (m >= 1 && m <= 6) : (m >= 7 && m <= 12);
                }
                return true; // 'tahunan'
            });
}

export function calculateKpiSummary(kpiNormalizedData, units, { kpiPeriodMode, kpiYear, kpiMonth, kpiQuarter, kpiSemester, totalCap }) {
        const count = kpiNormalizedData.length;
        if (count === 0) {
            return {
                count: 0, avgBor: 0, avgBorPanggil: 0, minBor: 0, maxBor: 0,
                avgOcc: 0, avgCap: totalCap,
                totalIgd: 0, avgIgd: 0, totalDirawat: 0, avgDirawat: 0, admissionRate: 0,
                totalDariIgd: 0, totalDariNeo: 0, totalDariPoli: 0,
                avgWl: 0, maxWl: 0, avgWlLaki: 0, avgWlPerempuan: 0, avgWlAnak: 0, avgWlHcu: 0, avgWlIso: 0, avgWlObs: 0,
                totalPulang: 0, avgPulang: 0, avgVent: 0,
                timeSeries: [], roomStats: [], classStats: []
            };
        }

        let sumBor = 0, sumBorPanggil = 0, minBor = 999, maxBor = 0;
        let sumOcc = 0, sumCap = 0;
        let totalIgd = 0, totalDirawat = 0, totalDariIgd = 0, totalDariNeo = 0, totalDariPoli = 0;
        let sumWl = 0, maxWl = 0, sumWlL = 0, sumWlP = 0, sumWlA = 0, sumWlH = 0, sumWlI = 0, sumWlObs = 0;
        let totalPulang = 0, sumVent = 0;

        kpiNormalizedData.forEach(d => {
            sumBor += d._borRs;
            sumBorPanggil += d._borRsPanggil;
            if (d._borRs < minBor) minBor = d._borRs;
            if (d._borRs > maxBor) maxBor = d._borRs;
            sumOcc += d._inapTerisi;
            sumCap += d._inapKapasitas;

            totalIgd += d._igdKunjungan;
            totalDirawat += d._dirawatTotal;
            totalDariIgd += d._dariIgd;
            totalDariNeo += d._dariNeo;
            totalDariPoli += d._dariPoli;

            sumWl += d._wlTotal;
            if (d._wlTotal > maxWl) maxWl = d._wlTotal;
            sumWlL += d._wlLaki;
            sumWlP += d._wlPerempuan;
            sumWlA += d._wlAnak;
            sumWlH += d._wlHcu;
            sumWlI += d._wlIso;
            sumWlObs += d._wlObs;

            totalPulang += d._pulangRanap;
            sumVent += d._ventTotal;
        });

        // Time-series buckets based on kpiPeriodMode
        let timeSeries = [];
        if (kpiPeriodMode === 'bulanan') {
            const daysInMonth = new Date(parseInt(kpiYear, 10), parseInt(kpiMonth, 10), 0).getDate();
            for (let day = 1; day <= daysInMonth; day++) {
                const dayDocs = kpiNormalizedData.filter(d => d._parsedDate.day === day);
                const n = dayDocs.length;
                timeSeries.push({
                    key: `d_${day}`,
                    label: String(day).padStart(2, '0'),
                    fullLabel: `${day} ${MONTH_NAMES[kpiMonth - 1]} ${kpiYear}`,
                    count: n,
                    bor: n > 0 ? parseFloat((dayDocs.reduce((s, x) => s + x._borRs, 0) / n).toFixed(2)) : 0,
                    borPanggil: n > 0 ? parseFloat((dayDocs.reduce((s, x) => s + x._borRsPanggil, 0) / n).toFixed(2)) : 0,
                    avgOcc: n > 0 ? Math.round(dayDocs.reduce((s, x) => s + x._inapTerisi, 0) / n) : 0,
                    igdVisit: n > 0 ? Math.round(dayDocs.reduce((s, x) => s + x._igdKunjungan, 0) / n) : 0,
                    igdDirawat: n > 0 ? Math.round(dayDocs.reduce((s, x) => s + x._dirawatTotal, 0) / n) : 0
                });
            }
        } else {
            let targetMonths = [];
            if (kpiPeriodMode === 'triwulan') {
                const q = parseInt(kpiQuarter, 10);
                targetMonths = [(q - 1) * 3 + 1, (q - 1) * 3 + 2, q * 3];
            } else if (kpiPeriodMode === 'semester') {
                targetMonths = parseInt(kpiSemester, 10) === 1 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12];
            } else {
                targetMonths = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
            }
            timeSeries = targetMonths.map(m => {
                const mDocs = kpiNormalizedData.filter(d => d._parsedDate.month === m);
                const n = mDocs.length;
                return {
                    key: `m_${m}`,
                    label: MONTH_SHORT[m - 1],
                    fullLabel: `${MONTH_NAMES[m - 1]} ${kpiYear}`,
                    count: n,
                    bor: n > 0 ? parseFloat((mDocs.reduce((s, x) => s + x._borRs, 0) / n).toFixed(2)) : 0,
                    borPanggil: n > 0 ? parseFloat((mDocs.reduce((s, x) => s + x._borRsPanggil, 0) / n).toFixed(2)) : 0,
                    avgOcc: n > 0 ? Math.round(mDocs.reduce((s, x) => s + x._inapTerisi, 0) / n) : 0,
                    igdVisit: mDocs.reduce((s, x) => s + x._igdKunjungan, 0),
                    igdDirawat: mDocs.reduce((s, x) => s + x._dirawatTotal, 0)
                };
            });
        }

        // Per-Room Aggregations
        const roomStats = units.map(ut => {
            let rOccSum = 0, rCapSum = 0, rBorSum = 0, rMin = 999, rMax = 0, rValid = 0;
            kpiNormalizedData.forEach(d => {
                const rm = d._roomsMetrics?.[ut.id];
                if (rm) {
                    rOccSum += rm.occ;
                    rCapSum += rm.cap;
                    rBorSum += rm.bor;
                    if (rm.bor < rMin) rMin = rm.bor;
                    if (rm.bor > rMax) rMax = rm.bor;
                    rValid++;
                }
            });
            const avgOccR = rValid > 0 ? parseFloat((rOccSum / rValid).toFixed(1)) : 0;
            const avgCapR = rValid > 0 ? Math.round(rCapSum / rValid) : ut.beds.reduce((s, b) => s + b.cap, 0);
            const avgBorR = rValid > 0 ? parseFloat((rBorSum / rValid).toFixed(2)) : 0;
            return {
                id: ut.id,
                name: ut.name,
                cat: ut.cat,
                avgOcc: avgOccR,
                cap: avgCapR,
                avgBor: avgBorR,
                minBor: rValid > 0 ? rMin : 0,
                maxBor: rValid > 0 ? rMax : 0
            };
        });

        // Per-Class Aggregations
        const classDefs = [
            { key: 'vip_abc', label: 'VIP A, B, C (Raudhah)', group: 'utama' },
            { key: 'vip_utama', label: 'VIP Utama', group: 'utama' },
            { key: 'kelas_1', label: 'Kelas 1 (Total Gabungan)', group: 'utama' },
            { key: 'kelas_2', label: 'Kelas 2 (Total Gabungan)', group: 'utama' },
            { key: 'kelas_3', label: 'Kelas 3 (Total Gabungan)', group: 'utama' },
            { key: 'kris_total', label: 'KRIS Total (1, 2, 3)', group: 'kris' },
            { key: 'kris_1', label: 'KRIS Kelas 1', group: 'kris' },
            { key: 'kris_2', label: 'KRIS Kelas 2', group: 'kris' },
            { key: 'kris_3', label: 'KRIS Kelas 3', group: 'kris' },
            { key: 'nonkris_total', label: 'Non-KRIS Total (1, 2, 3)', group: 'kris' },
            { key: 'icu_hd', label: 'ICU + Bed HD', group: 'intensif' },
            { key: 'hcu', label: 'HCU (Dewasa & Isolasi)', group: 'intensif' },
            { key: 'icu_iso', label: 'ICU Isolasi', group: 'intensif' },
            { key: 'nicu', label: 'NICU', group: 'intensif' },
            { key: 'picu_anak', label: 'PICU & HCU Anak', group: 'intensif' },
            { key: 'neonatal', label: 'Neonatal & Iso Neo', group: 'intensif' }
        ];

        const classStats = classDefs.map(cd => {
            let cOccSum = 0, cCapSum = 0, cBorSum = 0, cMax = 0, cValid = 0;
            kpiNormalizedData.forEach(d => {
                const cm = d._classMetrics?.[cd.key];
                if (cm && cm.cap > 0) {
                    cOccSum += cm.occ;
                    cCapSum += cm.cap;
                    cBorSum += cm.bor;
                    if (cm.bor > cMax) cMax = cm.bor;
                    cValid++;
                }
            });
            return {
                ...cd,
                avgOcc: cValid > 0 ? parseFloat((cOccSum / cValid).toFixed(1)) : 0,
                cap: cValid > 0 ? Math.round(cCapSum / cValid) : 0,
                avgBor: cValid > 0 ? parseFloat((cBorSum / cValid).toFixed(2)) : 0,
                maxBor: cValid > 0 ? cMax : 0
            };
        }).filter(c => c.cap > 0);

        return {
            count,
            avgBor: parseFloat((sumBor / count).toFixed(2)),
            avgBorPanggil: parseFloat((sumBorPanggil / count).toFixed(2)),
            minBor: minBor === 999 ? 0 : minBor,
            maxBor,
            avgOcc: parseFloat((sumOcc / count).toFixed(1)),
            avgCap: Math.round(sumCap / count),
            totalIgd,
            avgIgd: parseFloat((totalIgd / count).toFixed(1)),
            totalDirawat,
            avgDirawat: parseFloat((totalDirawat / count).toFixed(1)),
            admissionRate: totalIgd > 0 ? parseFloat(((totalDirawat / totalIgd) * 100).toFixed(1)) : 0,
            totalDariIgd,
            totalDariNeo,
            totalDariPoli,
            avgWl: parseFloat((sumWl / count).toFixed(1)),
            maxWl,
            avgWlLaki: parseFloat((sumWlL / count).toFixed(1)),
            avgWlPerempuan: parseFloat((sumWlP / count).toFixed(1)),
            avgWlAnak: parseFloat((sumWlA / count).toFixed(1)),
            avgWlHcu: parseFloat((sumWlH / count).toFixed(1)),
            avgWlIso: parseFloat((sumWlI / count).toFixed(1)),
            avgWlObs: parseFloat((sumWlObs / count).toFixed(1)),
            totalPulang,
            avgPulang: parseFloat((totalPulang / count).toFixed(1)),
            avgVent: parseFloat((sumVent / count).toFixed(1)),
            timeSeries,
            roomStats,
            classStats
        };
}
