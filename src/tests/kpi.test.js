import test from 'node:test';
import assert from 'node:assert/strict';
import { calcBor, parseYMD, normalizeArchiveDoc } from '../calculations.js';
import { filterKpiData, calculateKpiSummary } from '../kpi.js';

const units = [{ id: 'a', name: 'Ruangan A', cat: 'ranap', beds: [{ class: 'Kelas 1', cap: 10, occ: 0 }] }];
const archive = (tanggal, shift, occ, visits) => ({
    tanggal, shift, inap_terisi: occ, inap_kapasitas: 10,
    igd_kunjungan: visits, dirawat_total: 2,
    rooms_metrics: { a: { name: 'Ruangan A', cat: 'ranap', occ, cap: 10, bor: occ * 10 } },
    class_metrics: { kelas_1: { occ, cap: 10, bor: occ * 10 } },
});
const data = [
    archive('2026-01-02', 'PAGI', 4, 10),
    archive('2026-01-03', 'SIANG', 8, 20),
    archive('2026-04-04', 'PAGI', 6, 8),
    archive('2025-01-03', 'PAGI', 9, 5),
];
const options = { kpiYear: 2026, kpiPeriodMode: 'bulanan', kpiMonth: 1, kpiQuarter: 1, kpiSemester: 1, kpiShiftFilter: 'ALL', totalCap: 10 };

test('BOR handles normal, rounding and zero capacity', () => {
    assert.equal(calcBor(4, 10), '40');
    assert.equal(calcBor(1, 3), '33.33');
    assert.equal(calcBor(1, 0), '0');
});

test('rejects invalid dates and preserves an explicitly zero capacity', () => {
    assert.equal(parseYMD('2026-02-30'), null);
    assert.equal(parseYMD('2026-01-01junk'), null);
    assert.equal(normalizeArchiveDoc({ tanggal: '2026-01-01', inap_kapasitas: 0 }, units, {})._inapKapasitas, 0);
});

test('KPI filters periods and shift and summarizes selected reports', () => {
    const selected = filterKpiData(data, units, {}, options);
    const summary = calculateKpiSummary(selected, units, options);
    assert.equal(selected.length, 2);
    assert.equal(summary.avgBor, 60);
    assert.equal(summary.totalIgd, 30);
    assert.equal(summary.roomStats[0].avgBor, 60);
    assert.equal(summary.timeSeries[1].bor, 40);
    assert.equal(filterKpiData(data, units, {}, { ...options, kpiShiftFilter: 'PAGI' }).length, 1);
    assert.equal(filterKpiData(data, units, {}, { ...options, kpiPeriodMode: 'triwulan', kpiQuarter: 2 }).length, 1);
    assert.equal(filterKpiData(data, units, {}, { ...options, kpiPeriodMode: 'semester', kpiSemester: 1 }).length, 3);
    assert.equal(filterKpiData(data, units, {}, { ...options, kpiPeriodMode: 'tahunan' }).length, 3);
});
