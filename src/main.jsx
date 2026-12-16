import React, { useState, useEffect, useMemo, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import firebase from 'firebase/compat/app';
import { getStoredFirebaseConfig, getFirebaseApp, saveFirebaseConfig, getFbDb } from './firebase.js';
import { MONTH_NAMES, MONTH_SHORT, calcBor, getBorColor, getBorBgColor, formatTanggalWA, parseYMD, normalizeArchiveDoc } from './calculations.js';
import { InputRow, InputWlRow, SectionCard, ProgressBar, DialogOverlay } from './components.jsx';
import { filterKpiData, calculateKpiSummary } from './kpi.js';
import { BACKUP_KEY, SCHEMA_VERSION, readLocalDraft, writeLocalDraft, validateDraft, validateArchive, revisionOf, saveDraftTransaction } from './persistence.js';
import '@fortawesome/fontawesome-free/css/all.min.css';
import './style.css';


const todayStr = new Date(new Date().getTime() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];

const defaultUmum = {
    shift: 'SIANG', tanggal: todayStr, kpj: '',
    rencanaBedah: 0, rencanaCathlab: 0, rencanaAll: 0,
    igdKunjungan: 0, igdDariIgd: 0, igdDariNeo: 0, igdDariPoli: 0,
    pulangSebelumnya: 0, pulangSekarang: 0,
    wlLaki: 0, wlLakiKet: '', wlPerempuan: 0, wlPerempuanKet: '', wlAnak: 0, wlAnakKet: '', 
    wlHcu: 0, wlHcuKet: '', wlIso: 0, wlObs: 0
};

const defaultTxt = {
    resusitasi: "- - tidak ada", wlNotes: "- - tidak ada", 
    rujukIgd1: "- - tidak ada", rujukIgd2: "- - tidak ada", rujukIgd3: "- - tidak ada",
    rujukRanap: "- - tidak ada", hdIgd: "- - tidak ada", hdRanap: "- - tidak ada", hdIcu: "- - tidak ada",
    obsRanap: "- - tidak ada", meninggal: "- - tidak ada",
    lblKet1: '#Dines PAGI#', ketenagaanPagi: "- - tidak ada permintaan",
    lblKet2: '#Dines SIANG#', ketenagaanSiang: "- - tidak ada permintaan",
    lblKet3: '#Dines MALAM#', ketenagaanMalam: "- - tidak ada permintaan",
    pelayanan: "- - tidak ada"
};

const availableClasses = [
    "VIP A", "VIP B", "VIP C", "VIP Utama", "Kelas 1", "1 KRIS", "Kelas 2", "2 KRIS", "Kelas 3", "3 KRIS", 
    "Isolasi", "Isolasi Neo", "Neonatal", "NICU", "PICU", "HCU Anak", "ICU", "ICCU", "HCCU", "HCU Dewasa", "HCU Isolasi", "ICU Isolasi"
];

const defaultUnits = [
    { id: 'ns1', name: "NS 1", cat: 'ranap', beds: [{ class: "Kelas 3", cap: 3, occ: 0 }] },
    { id: 'd5', name: "Darussalam 5 (D5)", cat: 'ranap', beds: [
        { class: "VIP Utama", cap: 5, occ: 0 }, { class: "1 KRIS", cap: 12, occ: 0 },
        { class: "Kelas 2", cap: 9, occ: 0 }, { class: "Kelas 3", cap: 4, occ: 0 }, { class: "Isolasi", cap: 1, occ: 0 }
    ]},
    { id: 'd4', name: "Darussalam 4 (D4)", cat: 'ranap', beds: [
        { class: "VIP Utama", cap: 5, occ: 0 }, { class: "1 KRIS", cap: 4, occ: 0 },
        { class: "Kelas 3", cap: 25, occ: 0 }, { class: "Isolasi", cap: 1, occ: 0 }
    ]},
    { id: 'd3', name: "Darussalam 3 (D3)", cat: 'ranap', beds: [
        { class: "VIP Utama", cap: 4, occ: 0 }, { class: "Kelas 3", cap: 25, occ: 0 }, { class: "Isolasi", cap: 1, occ: 0 }
    ]},
    { id: 'd3a', name: "Darussalam 3A (D3A)", cat: 'ranap', beds: [
        { class: "1 KRIS", cap: 3, occ: 0 }, { class: "2 KRIS", cap: 4, occ: 0 }, { class: "Kelas 3", cap: 26, occ: 0 }
    ]},
    { id: 'r1', name: "Raudhah 1", cat: 'ranap', beds: [
        { class: "VIP A", cap: 1, occ: 0 }, { class: "VIP B", cap: 2, occ: 0 }, { class: "VIP C", cap: 2, occ: 0 }
    ]},
    { id: 'r2', name: "Raudhah 2", cat: 'ranap', beds: [
        { class: "VIP A", cap: 1, occ: 0 }, { class: "VIP B", cap: 4, occ: 0 }, { class: "VIP C", cap: 7, occ: 0 }
    ]},
    { id: 'ns2', name: "Ruangan NS 2", cat: 'ranap', beds: [{ class: "Kelas 1", cap: 28, occ: 0 }] },
    { id: 'ns3', name: "Ruangan NS 3", cat: 'ranap', beds: [{ class: "Kelas 1", cap: 28, occ: 0 }] },
    { id: 'ns4', name: "NS 4", cat: 'ranap', beds: [{ class: "Kelas 3", cap: 12, occ: 0 }] },
    { id: 'keb', name: "Kebidanan / D2", cat: 'ranap', beds: [
        { class: "VIP Utama", cap: 3, occ: 0 }, { class: "1 KRIS", cap: 6, occ: 0 },
        { class: "Kelas 2", cap: 2, occ: 0 }, { class: "Kelas 3", cap: 3, occ: 0 }
    ]},
    { id: 'neo', name: "Neonatal", cat: 'khusus', beds: [
        { class: "Neonatal", cap: 7, occ: 0 }, { class: "Isolasi Neo", cap: 2, occ: 0 }
    ]},
    { id: 'ia', name: "Intensif Anak Bayi", cat: 'khusus', beds: [
        { class: "NICU", cap: 7, occ: 0 }, { class: "PICU", cap: 7, occ: 0 }, { class: "HCU Anak", cap: 2, occ: 0 }
    ]},
    { id: 'id', name: "Intensif Dewasa (ICU & HD)", cat: 'khusus', beds: [{ class: "ICU", cap: 16, occ: 0 }]},
    { id: 'iccu', name: "ICCU + HCCU", cat: 'khusus', beds: [{ class: "HCCU", cap: 5, occ: 0 }, { class: "ICCU", cap: 1, occ: 0 }]},
    { id: 'hcu', name: "HCU + ICU ISO", cat: 'khusus', beds: [
        { class: "ICU Isolasi", cap: 1, occ: 0 }, { class: "HCU Isolasi", cap: 1, occ: 0 }, { class: "HCU Dewasa", cap: 11, occ: 0 }
    ]}
];

const defaultSpecial = {
    rg: { r1: 0, r2: 0, keb: 0 },
    raudhah_details: {
        r1: { "VIP A": { umum: 0, kon: 0, bpjs: 0 }, "VIP B": { umum: 0, kon: 0, bpjs: 0 }, "VIP C": { umum: 0, kon: 0, bpjs: 0 } },
        r2: { "VIP A": { umum: 0, kon: 0, bpjs: 0 }, "VIP B": { umum: 0, kon: 0, bpjs: 0 }, "VIP C": { umum: 0, kon: 0, bpjs: 0 } }
    },
    ns2_kon: 0, ns3_kon: 0,
    nicu_wl: 0, nicu_vent: 0, picu_wl: 0, picu_vent: 0, hcu_anak_wl: 0,
    icu_wl: 0, vent_lt2: 0, vent_lt3: 0, hd_icu: 0, hd_non_icu: 0, hd_cap: 2,
    hccu_wl: 0, iccu_wl: 0, iccu_vent: 0, angio: 0, icu_iso_vent: 0, sheetUrl: "",
    storageMode: 'local', fb_apiKey: '', fb_projectId: '',
    hospitalShortName: 'RSAI', hospitalFullName: 'Rumah Sakit Al-Islam',
    hospitalLogoUrl: '', hospitalLogoUpload: ''
};

const getLogoSrc = (value) => {
    const logo = String(value || '').trim();
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(logo)) return logo;
    if (!/^https?:\/\//i.test(logo)) return '';
    const driveFile = logo.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
    const driveQuery = logo.match(/[?&]id=([\w-]+)/i);
    const driveId = driveFile?.[1] || (logo.includes('drive.google.com') ? driveQuery?.[1] : '');
    return driveId ? `https://drive.google.com/uc?export=view&id=${driveId}` : logo;
};

const LoginScreen = ({ onLogin }) => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPwd, setShowPwd] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [firebaseConfig, setFirebaseConfig] = useState(() => getStoredFirebaseConfig() || { apiKey: '', projectId: '' });
    const [branding] = useState(() => {
        try {
            return { ...defaultSpecial, ...JSON.parse(localStorage.getItem('mod_rsai_v16_spc') || '{}') };
        } catch(e) {
            return defaultSpecial;
        }
    });

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            if (!firebaseConfig.apiKey.trim() || !firebaseConfig.projectId.trim()) {
                throw new Error('Isi Firebase API Key dan Project ID terlebih dahulu.');
            }
            saveFirebaseConfig(firebaseConfig.apiKey, firebaseConfig.projectId);
            const app = getFirebaseApp({
                apiKey: firebaseConfig.apiKey.trim(),
                projectId: firebaseConfig.projectId.trim()
            });
            await app.auth().setPersistence(firebase.auth.Auth.Persistence.SESSION);
            const response = await app.functions('us-central1')
                .httpsCallable('authenticateWithUsername')({ username, password });
            await app.auth().signInWithCustomToken(response.data.customToken);
            onLogin(response.data.user);
        } catch (loginError) {
            console.error('Login gagal.', loginError);
            setError(loginError.code === 'functions/resource-exhausted'
                ? loginError.message
                : (loginError.code === 'functions/unauthenticated'
                    ? 'Username atau kata sandi salah.'
                    : (loginError.message || 'Login gagal. Periksa konfigurasi dan koneksi Firebase.')));
        } finally {
            setIsLoading(false);
        }
    };

    const currentDate = new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    return (
        <div className="min-h-screen bg-gradient-to-br from-green-800 via-green-600 to-blue-900 flex items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-white opacity-10 rounded-full blur-3xl"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-blue-400 opacity-20 rounded-full blur-3xl"></div>
            
            <div className="glass-card w-full max-w-md p-8 rounded-2xl shadow-2xl animate-fade-up z-10">
                <div className="text-center mb-8">
                    <div className="relative bg-white w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-inner border-4 border-white overflow-hidden">
                        <i className="fa-solid fa-notes-medical text-4xl text-green-600"></i>
                        {getLogoSrc(branding.hospitalLogoUrl || branding.hospitalLogoUpload) && <img src={getLogoSrc(branding.hospitalLogoUrl || branding.hospitalLogoUpload)} alt="Logo rumah sakit" className="absolute inset-0 w-full h-full object-contain bg-white" onError={e => { e.currentTarget.style.display = 'none'; }} />}
                    </div>
                    <h1 className="text-2xl font-extrabold text-gray-800 tracking-tight">Sistem Laporan MOD {branding.hospitalShortName || 'RSAI'}</h1>
                    <p className="text-sm text-gray-600 mt-1 font-semibold">{branding.hospitalFullName || 'Rumah Sakit Al-Islam'}</p>
                    <p className="text-sm text-gray-500 mt-1 font-medium">{currentDate}</p>
                </div>

                {error && (
                    <div role="alert" className="bg-red-50 border-l-4 border-red-500 p-3 mb-6 rounded text-red-700 text-sm font-semibold flex items-center gap-2">
                        <i className="fa-solid fa-circle-exclamation"></i> {error}
                    </div>
                )}

                <details className="mb-5 rounded-lg border border-gray-200 bg-gray-50 p-3" open={!firebaseConfig.apiKey || !firebaseConfig.projectId}>
                    <summary className="cursor-pointer text-xs font-bold text-gray-700">Konfigurasi Firebase</summary>
                    <p className="mt-2 text-[11px] text-gray-600">API Key Firebase adalah konfigurasi aplikasi publik, bukan kata sandi. Nilai ini disimpan hanya di browser ini.</p>
                    <label htmlFor="firebase-api-key" className="mt-3 block text-xs font-semibold text-gray-700">Firebase API Key</label>
                    <input id="firebase-api-key" type="text" autoComplete="off" value={firebaseConfig.apiKey} onChange={e => setFirebaseConfig(prev => ({ ...prev, apiKey: e.target.value }))} className="mt-1 w-full rounded border border-gray-300 p-2 text-xs font-mono" />
                    <label htmlFor="firebase-project-id" className="mt-2 block text-xs font-semibold text-gray-700">Firebase Project ID</label>
                    <input id="firebase-project-id" type="text" autoComplete="off" value={firebaseConfig.projectId} onChange={e => setFirebaseConfig(prev => ({ ...prev, projectId: e.target.value }))} className="mt-1 w-full rounded border border-gray-300 p-2 text-xs font-mono" />
                </details>

                <form onSubmit={handleLogin} className="space-y-5">
                    <div>
                        <label htmlFor="login-username" className="block text-sm font-bold text-gray-700 mb-1">Username (Case-Sensitive)</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><i className="fa-solid fa-user text-gray-400"></i></div>
                            <input id="login-username" autoComplete="username" type="text" required value={username} onChange={e => setUsername(e.target.value)} className="w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors bg-white/70 backdrop-blur-sm font-semibold text-gray-800" placeholder="Masukkan username..."/>
                        </div>
                    </div>
                    <div>
                        <label htmlFor="login-password" className="block text-sm font-bold text-gray-700 mb-1">Password (Case-Sensitive)</label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><i className="fa-solid fa-lock text-gray-400"></i></div>
                            <input id="login-password" autoComplete="current-password" type={showPwd ? "text" : "password"} required value={password} onChange={e => setPassword(e.target.value)} className="w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500 transition-colors bg-white/70 backdrop-blur-sm font-semibold text-gray-800" placeholder="••••••••"/>
                            <button type="button" aria-label={showPwd ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-pressed={showPwd} onClick={() => setShowPwd(!showPwd)} className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-green-600 transition-colors"><i className={`fa-solid ${showPwd ? 'fa-eye-slash' : 'fa-eye'}`}></i></button>
                        </div>
                    </div>
                    <button type="submit" disabled={isLoading} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3.5 rounded-lg shadow-lg transition-all btn-pulse flex justify-center items-center gap-2 mt-2">
                        {isLoading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-right-to-bracket"></i>}
                        {isLoading ? 'Memeriksa Kredensial...' : 'Masuk Aplikasi'}
                    </button>
                </form>
                <div className="mt-8 text-center text-xs text-gray-500 font-medium border-t pt-4">&copy; 2026 RSAI MOD Reporting System v17</div>
            </div>
        </div>
    );
};

function App({ currentUser, onLogout }) {
    const [initialDraft] = useState(() => {
        try {
            return { data: readLocalDraft(localStorage, { u: defaultUmum, txt: defaultTxt, units: defaultUnits, spc: defaultSpecial }) };
        } catch (error) {
            return { error: error.message };
        }
    });
    const [activeTab, setActiveTab] = useState('umum'); 
    const [u, setU] = useState(() => ({ ...(initialDraft.data?.u || defaultUmum), kpj: currentUser.name }));
    const [txt, setTxt] = useState(() => initialDraft.data?.txt || defaultTxt);
    const [units, setUnits] = useState(() => initialDraft.data?.units || defaultUnits);
    const [spc, setSpc] = useState(() => ({
        ...defaultSpecial,
        ...initialDraft.data?.spc,
        fb_apiKey: getStoredFirebaseConfig()?.apiKey || '',
        fb_projectId: getStoredFirebaseConfig()?.projectId || '',
    }));
    const [storageError, setStorageError] = useState(() => initialDraft.error
        ? `Draft lokal tidak dapat dibaca dan tidak akan ditimpa. Perubahan baru tidak akan tersimpan di browser ini: ${initialDraft.error}` : '');
    const cloudRevision = useRef(undefined);
    
    const [showRincian, setShowRincian] = useState(true); 
    const [isSyncing, setIsSyncing] = useState(false);
    const [users, setUsers] = useState([]);
    const [isLoadingUsers, setIsLoadingUsers] = useState(false);
    const [showToast, setShowToast] = useState(false);
    
    // Custom Modals (Replacing all browser alert/confirm/prompt)
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', confirmLabel: 'Ya, Lanjutkan', confirmColor: 'bg-red-600 hover:bg-red-700', onConfirm: null });
    const [infoModal, setInfoModal] = useState({ isOpen: false, title: '', message: '', type: 'info' });
    const [archiveViewModal, setArchiveViewModal] = useState({ isOpen: false, doc: null });

    const [showResetModal, setShowResetModal] = useState(false);
    const [resetOpts, setResetOpts] = useState({ igd: true, ranap: true, intensif: true, narasi: true });
    const [editModal, setEditModal] = useState({ isOpen: false, unitIndex: -1, tempBeds: {} });
    const [userForm, setUserForm] = useState({ isOpen: false, mode: 'add', id: '', name: '', username: '', password: '', role: 'user' });
    const [isFullscreenPreview, setIsFullscreenPreview] = useState(false);
    const [showWaPreview, setShowWaPreview] = useState(false);
    const [isPelayananExpanded, setIsPelayananExpanded] = useState(false);

    // Cloud Archives & KPI States
    const [initialArchives] = useState(() => {
        try {
            const saved = localStorage.getItem('mod_rsai_local_archives');
            const data = saved ? JSON.parse(saved) : [];
            if (!Array.isArray(data)) throw new Error('Daftar arsip bukan array.');
            data.forEach(validateArchive);
            return { data };
        } catch (error) { return { error: error.message }; }
    });
    const [localArchives, setLocalArchives] = useState(() => initialArchives.data || []);
    const [remoteArchives, setRemoteArchives] = useState([]);
    const cloudArchives = spc.storageMode === 'firebase' ? remoteArchives : localArchives;
    const setCloudArchives = spc.storageMode === 'firebase' ? setRemoteArchives : setLocalArchives;
    const [demoArchives, setDemoArchives] = useState([]);
    const [isFetchingArchives, setIsFetchingArchives] = useState(false);
    const [archiveFetchError, setArchiveFetchError] = useState('');
    const [lastArchiveSync, setLastArchiveSync] = useState('');

    // Archive Filter States
    const [arcFilterYear, setArcFilterYear] = useState('ALL');
    const [arcFilterMonth, setArcFilterMonth] = useState('ALL');
    const [arcFilterShift, setArcFilterShift] = useState('ALL');
    const [arcSearchQuery, setArcSearchQuery] = useState('');

    // KPI Dashboard Filter States
    const currentYearNum = parseInt(todayStr.split('-')[0], 10) || 2026;
    const currentMonthNum = parseInt(todayStr.split('-')[1], 10) || 12;
    const [kpiPeriodMode, setKpiPeriodMode] = useState('bulanan'); // 'bulanan' | 'triwulan' | 'semester' | 'tahunan'
    const [kpiYear, setKpiYear] = useState(currentYearNum);
    const [kpiMonth, setKpiMonth] = useState(currentMonthNum);
    const [kpiQuarter, setKpiQuarter] = useState(Math.ceil(currentMonthNum / 3)); // 1..4
    const [kpiSemester, setKpiSemester] = useState(currentMonthNum <= 6 ? 1 : 2); // 1..2
    const [kpiShiftFilter, setKpiShiftFilter] = useState('ALL'); // 'ALL' | 'PAGI' | 'SIANG' | 'MALAM'
    const [kpiSubSection, setKpiSubSection] = useState('all'); // 'all' | 'waktu' | 'ruangan' | 'kelas' | 'igd'
    const [kpiRoomCatFilter, setKpiRoomCatFilter] = useState('ALL'); // 'ALL' | 'ranap' | 'khusus'
    const [kpiRoomSort, setKpiRoomSort] = useState('default'); // 'default' | 'bor_desc' | 'bor_asc'

    useEffect(() => {
        if (initialArchives.error) {
            setStorageError(`Arsip lokal tidak dapat dibaca dan tidak akan ditimpa: ${initialArchives.error}`);
            return;
        }
        try {
            localStorage.setItem('mod_rsai_local_archives', JSON.stringify(localArchives));
        } catch (error) {
            setStorageError(`Gagal menyimpan arsip lokal: ${error.message}. Jangan tutup halaman sebelum mencadangkan data.`);
        }
    }, [localArchives, initialArchives]);

    useEffect(() => {
        if (initialDraft.error) return;
        try {
            writeLocalDraft(localStorage, { u, txt, units, spc });
            localStorage.setItem('mod_rsai_v16_spc', JSON.stringify(spc));
        } catch (error) {
            setStorageError(`Gagal menyimpan draft lokal: ${error.message}. Jangan tutup halaman sebelum mencadangkan data.`);
        }
    }, [u, txt, units, spc, initialDraft]);

    const openInfoModal = (title, message, type = 'info') => {
        setInfoModal({ isOpen: true, title, message, type });
    };

    const refreshUsers = async () => {
        if (currentUser.role !== 'admin') return;
        setIsLoadingUsers(true);
        try {
            const { data } = await getFirebaseApp().functions('us-central1').httpsCallable('listUsers')();
            setUsers(data.users);
        } catch (error) {
            openInfoModal('Gagal Memuat Pengguna', error.message || 'Daftar pengguna tidak dapat dimuat.', 'error');
        } finally {
            setIsLoadingUsers(false);
        }
    };

    useEffect(() => {
        if (currentUser.role === 'admin') refreshUsers();
    }, [currentUser.role]);

    const hU = (f, v) => setU(p => ({ ...p, [f]: v }));
    const hTxt = (f, v) => setTxt(p => ({ ...p, [f]: v }));
    
    const handleSpcChange = (field, unitId, val) => {
        setSpc(prev => {
            if (field === 'sheetUrl') return { ...prev, sheetUrl: val };
            if (['storageMode', 'fb_apiKey', 'fb_projectId', 'hospitalShortName', 'hospitalFullName', 'hospitalLogoUrl', 'hospitalLogoUpload'].includes(field)) return { ...prev, [field]: val };
            const num = val === '' ? 0 : parseInt(val);
            if (unitId) return { ...prev, [field]: { ...prev[field], [unitId]: num } };
            return { ...prev, [field]: num };
        });
    };

    const handleLogoUpload = (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        if (!['image/png', 'image/jpeg'].includes(file.type)) {
            openInfoModal('Format Logo Tidak Didukung', 'Pilih file logo dengan format PNG atau JPG.', 'error');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            openInfoModal('Ukuran Logo Terlalu Besar', 'Ukuran file logo maksimal 2 MB agar dapat disimpan di browser.', 'error');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result !== 'string') {
                openInfoModal('Logo Gagal Dibaca', 'File logo tidak dapat dibaca. Silakan pilih file lain.', 'error');
                return;
            }
            setSpc(prev => ({ ...prev, hospitalLogoUpload: reader.result, hospitalLogoUrl: '' }));
            showNotification('Logo berhasil diperbarui.');
        };
        reader.onerror = () => openInfoModal('Logo Gagal Dibaca', 'Terjadi kesalahan saat membaca file logo.', 'error');
        reader.readAsDataURL(file);
    };

    const handleBedOccChange = (unitId, cls, val) => {
        setUnits(prev => prev.map(unit => {
            if (unit.id === unitId) {
                return { ...unit, beds: unit.beds.map(b => b.class === cls ? { ...b, occ: val === '' ? 0 : parseInt(val) } : b) };
            }
            return unit;
        }));
    };

    const handleRaudhahChange = (unitId, cls, key, val) => {
        let num = val === '' ? 0 : parseInt(val);
        setSpc(prev => {
            let newDet = JSON.parse(JSON.stringify(prev.raudhah_details)); 
            if (!newDet[unitId]) newDet[unitId] = {};
            if (!newDet[unitId][cls]) newDet[unitId][cls] = { umum: 0, kon: 0, bpjs: 0 };
            newDet[unitId][cls][key] = num;
            let totalOcc = newDet[unitId][cls].umum + newDet[unitId][cls].kon + newDet[unitId][cls].bpjs;
            setUnits(prevUnits => prevUnits.map(unit => {
                if (unit.id === unitId) {
                    return { ...unit, beds: unit.beds.map(b => b.class === cls ? { ...b, occ: totalOcc } : b) };
                }
                return unit;
            }));
            return { ...prev, raudhah_details: newDet };
        });
    };

    const showNotification = (msg = "Teks disalin ke Clipboard!") => {
        setShowToast(msg);
        setTimeout(() => setShowToast(false), 3200);
    };

    const executeReset = () => {
        if (resetOpts.igd) {
            setU(p => ({ ...p, igdKunjungan: 0, igdDariIgd: 0, igdDariNeo: 0, igdDariPoli: 0, pulangSebelumnya: 0, pulangSekarang: 0, wlLaki: 0, wlLakiKet: '', wlPerempuan: 0, wlPerempuanKet: '', wlAnak: 0, wlAnakKet: '', wlHcu: 0, wlHcuKet: '', wlIso: 0, wlObs: 0 }));
        }
        if (resetOpts.ranap || resetOpts.intensif) {
            setUnits(prev => prev.map(u => {
                if ((resetOpts.ranap && u.cat === 'ranap') || (resetOpts.intensif && u.cat === 'khusus')) {
                    return { ...u, beds: u.beds.map(b => ({ ...b, occ: 0 })) };
                }
                return u;
            }));
        }
        setSpc(prev => {
            let newSpc = { ...prev };
            if (resetOpts.ranap) {
                newSpc.rg = { r1: 0, r2: 0, keb: 0 };
                newSpc.raudhah_details = defaultSpecial.raudhah_details;
                newSpc.ns2_kon = 0; newSpc.ns3_kon = 0;
            }
            if (resetOpts.intensif) {
                newSpc.nicu_wl=0; newSpc.nicu_vent=0; newSpc.picu_wl=0; newSpc.picu_vent=0; newSpc.hcu_anak_wl=0;
                newSpc.icu_wl=0; newSpc.vent_lt2=0; newSpc.vent_lt3=0; newSpc.hd_icu=0; newSpc.hd_non_icu=0;
                newSpc.hccu_wl=0; newSpc.iccu_wl=0; newSpc.iccu_vent=0; newSpc.angio=0; newSpc.icu_iso_vent=0;
            }
            return newSpc;
        });
        if (resetOpts.narasi) {
            setTxt(p => ({ ...defaultTxt, lblKet1: p.lblKet1, lblKet2: p.lblKet2, lblKet3: p.lblKet3 }));
        }
        setShowResetModal(false);
        showNotification("Bagian terpilih berhasil dikosongkan.");
    };

    const openEditModal = (idx) => {
        let unit = units[idx]; let temp = {};
        availableClasses.forEach(cls => { let existing = unit.beds.find(b => b.class === cls); temp[cls] = existing ? existing.cap : 0; });
        setEditModal({ isOpen: true, unitIndex: idx, tempBeds: temp });
    };
    const closeEditModal = () => setEditModal({ isOpen: false, unitIndex: -1, tempBeds: {} });
    const saveEditModal = () => {
        setUnits(prev => {
            let newUnits = [...prev]; let unit = newUnits[editModal.unitIndex]; let newBeds = [];
            for (let cls of availableClasses) {
                let cap = parseInt(editModal.tempBeds[cls]) || 0;
                if (cap > 0) {
                    let existing = unit.beds.find(b => b.class === cls);
                    let occ = existing ? existing.occ : 0;
                    if (occ > cap) occ = cap;
                    newBeds.push({ class: cls, cap: cap, occ: occ });
                }
            }
            unit.beds = newBeds; return newUnits;
        });
        closeEditModal();
    };

    const openUserForm = (user = null) => {
        if (user) {
            setUserForm({ isOpen: true, mode: 'edit', id: user.id, name: user.name, username: user.username, password: '', role: user.role });
        } else {
            setUserForm({ isOpen: true, mode: 'add', id: '', name: '', username: '', password: '', role: 'user' });
        }
    };
    const closeUserForm = () => setUserForm(prev => ({ ...prev, isOpen: false }));
    const saveUser = async (e) => {
        e.preventDefault();
        try {
            await getFirebaseApp().functions('us-central1').httpsCallable('saveUser')({
                id: userForm.id || undefined,
                name: userForm.name,
                username: userForm.username,
                password: userForm.password || undefined,
                role: userForm.role
            });
            await refreshUsers();
            showNotification(`Pengguna ${userForm.name} berhasil ${userForm.mode === 'add' ? 'ditambahkan' : 'diperbarui'}.`);
            closeUserForm();
        } catch (error) {
            openInfoModal('Gagal Menyimpan Pengguna', error.message || 'Perubahan akun tidak dapat disimpan.', 'error');
        }
    };
    const deleteUser = (id, name) => {
        setConfirmModal({
            isOpen: true,
            title: 'Hapus Pengguna',
            message: `Yakin ingin menghapus akun pengguna "${name}"?`,
            confirmLabel: 'Ya, Hapus',
            confirmColor: 'bg-red-600 hover:bg-red-700',
            onConfirm: async () => {
                try {
                    await getFirebaseApp().functions('us-central1').httpsCallable('deleteUser')({ id });
                    await refreshUsers();
                    showNotification(`Pengguna ${name} berhasil dihapus.`);
                    setConfirmModal(p => ({ ...p, isOpen: false }));
                } catch (error) {
                    openInfoModal('Gagal Menghapus Pengguna', error.message || 'Akun tidak dapat dihapus.', 'error');
                }
            }
        });
    };

    // Primary class helper for NS2 & NS3
    const getPrimaryClass = (unitId) => {
        const ut = units.find(x => x.id === unitId);
        if (!ut) return null;
        let pCls = null; let mCap = 0;
        ut.beds.forEach(b => { if (b.cap > mCap) { mCap = b.cap; pCls = b.class; } });
        return pCls;
    };

    const aggClass = (classesArr) => {
        let cap = 0, occ = 0;
        units.forEach(unit => {
            unit.beds.forEach(b => {
                if (classesArr.includes(b.class)) {
                    cap += b.cap;
                    let trueOcc = b.occ;
                    if (unit.id === 'ns2' && b.class === getPrimaryClass('ns2')) trueOcc += (parseInt(spc.ns2_kon) || 0);
                    if (unit.id === 'ns3' && b.class === getPrimaryClass('ns3')) trueOcc += (parseInt(spc.ns3_kon) || 0);
                    occ += trueOcc;
                }
            });
        });
        return { cap, occ, bor: calcBor(occ, cap) };
    };

    let totalCap = parseInt(spc.hd_cap) || 0; let totalOcc = 0;
    units.forEach(unit => { unit.beds.forEach(b => { totalCap += b.cap; totalOcc += b.occ; }); });
    totalOcc += (parseInt(spc.ns2_kon) || 0) + (parseInt(spc.ns3_kon) || 0);

    const gU = (id) => {
        let ut = units.find(x=>x.id===id); if(!ut) return {occ:0, cap:0, bor:0};
        let o=0, c=0; ut.beds.forEach(b=>{o+=b.occ; c+=b.cap;});
        if (id === 'ns2') o += (parseInt(spc.ns2_kon) || 0);
        if (id === 'ns3') o += (parseInt(spc.ns3_kon) || 0);
        return {occ:o, cap:c, bor: calcBor(o,c)};
    };

    const rencanaTotal = (parseInt(u.rencanaBedah)||0) + (parseInt(u.rencanaCathlab)||0) + (parseInt(u.rencanaAll)||0);
    const borRs = calcBor(totalOcc, totalCap);
    const borPemanggilan = calcBor(totalOcc + rencanaTotal, totalCap);
    const igdDirawatTotal = (parseInt(u.igdDariIgd)||0) + (parseInt(u.igdDariNeo)||0) + (parseInt(u.igdDariPoli)||0);
    const pasienPulangKalkulasi = (parseInt(u.pulangSekarang)||0) - (parseInt(u.pulangSebelumnya)||0);
    const totalWlExcludeObs = (parseInt(u.wlLaki)||0) + (parseInt(u.wlPerempuan)||0) + (parseInt(u.wlAnak)||0) + (parseInt(u.wlHcu)||0) + (parseInt(u.wlIso)||0);

    let rgR1 = parseInt(spc.rg.r1) || 0; let rgR2 = parseInt(spc.rg.r2) || 0; let rgKeb = parseInt(spc.rg.keb) || 0;
    let rgTotal = rgR1 + rgR2 + rgKeb;
    let rgDetails = [];
    if(rgKeb > 0) rgDetails.push(`Darussalam 2=${rgKeb}`); if(rgR1 > 0) rgDetails.push(`Raudhah 1=${rgR1}`); if(rgR2 > 0) rgDetails.push(`Raudhah 2=${rgR2}`);
    let rgText = rgTotal > 0 ? `${rgTotal} (${rgDetails.join('; ')})` : `${rgTotal} (tidak ada)`;

    let hcuDewasaAgg = aggClass(['HCU Dewasa']); let hcuIsoAgg = aggClass(['HCU Isolasi']); 
    let hcuCombined = aggClass(['HCU Dewasa', 'HCU Isolasi']); let icuIsoAgg = aggClass(['ICU Isolasi']);
    let icuAgg = aggClass(['ICU']); let picuAgg = aggClass(['PICU']); let hcuAnakAgg = aggClass(['HCU Anak']);
    let nicuAgg = aggClass(['NICU']); let hdNonIcu = parseInt(spc.hd_non_icu)||0; let hdIcu = parseInt(spc.hd_icu)||0;
    let icuTotalOcc = icuAgg.occ + hdNonIcu; let icuTotalCap = icuAgg.cap + (parseInt(spc.hd_cap)||0);
    let picuHcuAnakOcc = picuAgg.occ + hcuAnakAgg.occ; let picuHcuAnakCap = picuAgg.cap + hcuAnakAgg.cap;
    let vipAbcAgg = aggClass(['VIP A', 'VIP B', 'VIP C']); let vipUtamaAgg = aggClass(['VIP Utama']);
    let kls1Combined = aggClass(['Kelas 1', '1 KRIS']); let kls2Combined = aggClass(['Kelas 2', '2 KRIS']); let kls3Combined = aggClass(['Kelas 3', '3 KRIS']);
    let kris1 = aggClass(['1 KRIS']); let kris2 = aggClass(['2 KRIS']); let kris3 = aggClass(['3 KRIS']);
    let krisTotal = { occ: kris1.occ + kris2.occ + kris3.occ, cap: kris1.cap + kris2.cap + kris3.cap };
    let nonKris1 = aggClass(['Kelas 1']); let nonKris2 = aggClass(['Kelas 2']); let nonKris3 = aggClass(['Kelas 3']);
    let nonKrisTotal = { occ: nonKris1.occ + nonKris2.occ + nonKris3.occ, cap: nonKris1.cap + nonKris2.cap + nonKris3.cap };

    const gB = (uid, cls) => { let ut = units.find(x=>x.id===uid); if(!ut) return {occ:0, cap:0}; let bd = ut.beds.find(x=>x.class===cls); return bd ? {occ:bd.occ, cap:bd.cap} : {occ:0, cap:0}; };
    const rDet = (uid, cls) => spc.raudhah_details[uid]?.[cls] || {umum:0, kon:0, bpjs:0};
    const kOptions = ['#Dines PAGI#', '#Dines SIANG#', '#Dines MALAM#', '#NOTE#', '#kosong#'];
    
    const formatClassNameWA = (clsName) => {
        if (clsName === '1 KRIS') return 'KRIS 1';
        if (clsName === '2 KRIS') return 'KRIS 2';
        if (clsName === '3 KRIS') return 'KRIS 3';
        if (clsName.startsWith('Kelas ')) return clsName.replace('Kelas ', 'Kls ');
        if (clsName === 'Isolasi Neo') return 'Iso Neo';
        return clsName;
    };

    const renderUnitClassLines = (unitId) => {
        const ut = units.find(x => x.id === unitId);
        if (!ut) return '';
        let lines = [];
        ut.beds.forEach(bed => {
            if (bed.cap > 0) {
                const formattedLabel = formatClassNameWA(bed.class);
                lines.push(`${formattedLabel} = Terisi = ${bed.occ} / ${bed.cap}`);
            }
        });

        if (unitId === 'r1' || unitId === 'r2') {
            lines = [];
            ut.beds.forEach(bed => {
                if (bed.cap > 0) {
                    const formattedLabel = formatClassNameWA(bed.class);
                    lines.push(`${formattedLabel} = ${bed.occ} / ${bed.cap}`);
                    const det = rDet(unitId, bed.class);
                    lines.push(`Umum = ${det.umum} ; Kontraktor = ${det.kon} ; BPJS= ${det.bpjs}.`);
                }
            });
        }

        if (unitId === 'ns2' || unitId === 'ns3') {
            if (lines.length > 0) {
                lines.push(`Kontraktor/Umum = ${spc[`${unitId}_kon`] || 0}`);
            }
        }

        if (unitId === 'keb') {
            lines.push(`RG = ${spc.rg.keb || 0}`);
        }

        return lines.join('\n');
    };

    const getAvailabilityData = () => {
        const mapKategori = [
            { id: 'nonkris', label: 'Kelas Non-KRIS (VIP & Umum)', icon: 'fa-regular fa-hospital', classes: ['VIP Utama', 'VIP A', 'VIP B', 'VIP C', 'Kelas 1', 'Kelas 2', 'Kelas 3'] },
            { id: 'kris', label: 'Kelas KRIS', icon: 'fa-solid fa-shield-halved', classes: ['1 KRIS', '2 KRIS', '3 KRIS'] },
            { id: 'intensif', label: 'Unit Intensif Khusus', icon: 'fa-solid fa-heart-pulse', classes: ['ICU', 'ICCU', 'HCCU', 'HCU Dewasa', 'HCU Anak', 'PICU', 'NICU', 'Neonatal'] },
            { id: 'isolasi', label: 'Ruangan Isolasi', icon: 'fa-solid fa-virus-slash', classes: ['Isolasi', 'Isolasi Neo', 'ICU Isolasi', 'HCU Isolasi'] }
        ];
        return mapKategori.map(cat => {
            let classesData = cat.classes.map(clsName => {
                let totalAvail = 0; let capTotal = 0; let availableRooms = [];
                units.forEach(unit => {
                    let bedMatch = unit.beds.find(b => b.class === clsName);
                    if (bedMatch && bedMatch.cap > 0) {
                        capTotal += bedMatch.cap; let trueOcc = bedMatch.occ;
                        if (unit.id === 'ns2' && clsName === getPrimaryClass('ns2')) trueOcc += (parseInt(spc.ns2_kon) || 0);
                        if (unit.id === 'ns3' && clsName === getPrimaryClass('ns3')) trueOcc += (parseInt(spc.ns3_kon) || 0);
                        let avail = bedMatch.cap - trueOcc;
                        if (avail > 0) { totalAvail += avail; availableRooms.push({ name: unit.name, qty: avail }); }
                    }
                });
                return { className: clsName, totalAvail, capTotal, availableRooms };
            }).filter(cData => cData.capTotal > 0); 
            return { ...cat, classesData };
        });
    };

    const generateReport = () => {
        let rinLines = [];
        rinLines.push(`[RINCIAN TERPISAH]`);
        if (vipAbcAgg.cap > 0) rinLines.push(`VIP A B C = ${vipAbcAgg.occ} / ${vipAbcAgg.cap} = ${vipAbcAgg.bor} %`);
        if (vipUtamaAgg.cap > 0) rinLines.push(`VIP Utama = ${vipUtamaAgg.occ} / ${vipUtamaAgg.cap} = ${vipUtamaAgg.bor} %`);
        rinLines.push(``);
        rinLines.push(`KRIS (Total) = ${krisTotal.occ} / ${krisTotal.cap} = ${calcBor(krisTotal.occ, krisTotal.cap)} %`);
        if (kris1.cap > 0) rinLines.push(`KRIS 1 = ${kris1.occ} / ${kris1.cap}`);
        if (kris2.cap > 0) rinLines.push(`KRIS 2 = ${kris2.occ} / ${kris2.cap}`);
        if (kris3.cap > 0) rinLines.push(`KRIS 3 = ${kris3.occ} / ${kris3.cap}`);
        rinLines.push(``);
        rinLines.push(`Non KRIS (Total) = ${nonKrisTotal.occ} / ${nonKrisTotal.cap} = ${calcBor(nonKrisTotal.occ, nonKrisTotal.cap)} %`);
        if (nonKris1.cap > 0) rinLines.push(`Kelas 1 = ${nonKris1.occ} / ${nonKris1.cap}`);
        if (nonKris2.cap > 0) rinLines.push(`Kelas 2 = ${nonKris2.occ} / ${nonKris2.cap}`);
        if (nonKris3.cap > 0) rinLines.push(`Kelas 3 = ${nonKris3.occ} / ${nonKris3.cap}`);
        const rincianTerpisahTeks = showRincian ? `\n${rinLines.join('\n')}\n` : '';

        let txtKet1 = txt.lblKet1 === '#kosong#' ? '' : `${txt.lblKet1}\n${txt.ketenagaanPagi}\n\n`;
        let txtKet2 = txt.lblKet2 === '#kosong#' ? '' : `${txt.lblKet2}\n${txt.ketenagaanSiang}\n\n`;
        let txtKet3 = txt.lblKet3 === '#kosong#' ? '' : `${txt.lblKet3}\n${txt.ketenagaanMalam}\n\n`;
        let fullKetenagaan = `${txtKet1}${txtKet2}${txtKet3}`.trim();
        let displayKetenagaan = fullKetenagaan === '' ? '' : `# KETENAGAAN #\n${fullKetenagaan}\n\n==================================\n`;

        const icuOnlyOcc = icuAgg.occ;
        const icuHdTotalCap = icuTotalCap; 
        const icuOnlyBor = calcBor(icuOnlyOcc, icuHdTotalCap);

        let intLines = [];
        intLines.push(`[INTENSIF]`);
        if (hcuCombined.cap > 0) intLines.push(`HCU = ${hcuCombined.occ} / ${hcuCombined.cap} = ${hcuCombined.bor} %`);
        if (icuIsoAgg.cap > 0) intLines.push(`ICU ISO = ${icuIsoAgg.occ} / ${icuIsoAgg.cap} = ${icuIsoAgg.bor} %`);
        if (icuTotalCap > 0) {
            intLines.push(``);
            intLines.push(`ICU  = ${icuAgg.occ} / ${icuAgg.cap}  &  Bed HD = ${hdNonIcu + hdIcu} / ${spc.hd_cap}`);
            intLines.push(`Total ICU + HD = ${icuTotalOcc} / ${icuTotalCap} = ${calcBor(icuTotalOcc, icuTotalCap)} %`);
        }
        if (picuHcuAnakCap > 0) {
            intLines.push(``);
            intLines.push(`PICU = ${picuAgg.occ} / ${picuAgg.cap}  & HCU Anak = ${hcuAnakAgg.occ} / ${hcuAnakAgg.cap}`);
            intLines.push(`Total Anak = ${picuHcuAnakOcc} / ${picuHcuAnakCap} = ${calcBor(picuHcuAnakOcc, picuHcuAnakCap)} %`);
        }
        if (nicuAgg.cap > 0) {
            intLines.push(``);
            intLines.push(`NICU = ${nicuAgg.occ} / ${nicuAgg.cap} = ${nicuAgg.bor} %`);
        }
        const intensifSection = intLines.join('\n');

        let klsLines = [];
        klsLines.push(`[PER KELAS & KRIS]`);
        if (vipAbcAgg.cap > 0) klsLines.push(`VIP A B C = ${vipAbcAgg.occ} / ${vipAbcAgg.cap} = ${vipAbcAgg.bor} %`);
        if (vipUtamaAgg.cap > 0) klsLines.push(`VIP Utama = ${vipUtamaAgg.occ} / ${vipUtamaAgg.cap} = ${vipUtamaAgg.bor} %`);
        if (kls1Combined.cap > 0) klsLines.push(`Kls 1 = ${kls1Combined.occ} / ${kls1Combined.cap} = ${kls1Combined.bor} %`);
        if (kls2Combined.cap > 0) klsLines.push(`Kls 2 = ${kls2Combined.occ} / ${kls2Combined.cap} = ${kls2Combined.bor} %`);
        if (kls3Combined.cap > 0) klsLines.push(`Kls 3 = ${kls3Combined.occ} / ${kls3Combined.cap} = ${kls3Combined.bor} %`);
        const perKelasSection = klsLines.join('\n');

        let text = `Bismillahirrohmaanirrohiim...
Laporan Supervisi Dinas ${u.shift.toUpperCase()} / ${formatTanggalWA(u.tanggal)}.
(KPJ: ${u.kpj}).

A. Pelayanan.
Jumlah Pasien Rawat Inap = ${totalOcc} / ${totalCap}.
RG = ${rgText}

Utilisasi Ruangan RS: ${borRs} %.

NB: Rencana masuk : 
- - Pemanggilan Bedah = ${u.rencanaBedah} pasien.
- - Pemanggilan Cathlab = ${u.rencanaCathlab} pasien.
- - Pemanggilan pasien ALL = ${u.rencanaAll} pasien.

Utilisasi RS dengan pemanggilan: ${totalOcc + rencanaTotal} / ${totalCap} = ${borPemanggilan} %.

Utilisasi RS per kelas =
${intensifSection}

${perKelasSection}
${rincianTerpisahTeks}
==================================
# Kunjungan IGD #
= =  ${u.igdKunjungan} Pasien.

# Jumlah Dirawat Total =  ${igdDirawatTotal} Pasien #
*dari IGD = ${u.igdDariIgd} Pasien.
*dari Neonatal = ${u.igdDariNeo} Pasien.
*dari Poliklinik/ Pemanggilan = ${u.igdDariPoli} Pasien

# Jumlah Pasien Pulang dari Ranap #
=  ${pasienPulangKalkulasi}  pasien. 

# Resusitasi Dan Monitor IGD NS #
${txt.resusitasi}
==================================
# Waiting-List (WL) di IGD NS # 
- - Laki-laki                 : ${u.wlLaki}${u.wlLakiKet ? ` (${u.wlLakiKet})` : ''}
- - Perempuan               : ${u.wlPerempuan}${u.wlPerempuanKet ? ` (${u.wlPerempuanKet})` : ''}
- - Anak                         : ${u.wlAnak}${u.wlAnakKet ? ` (${u.wlAnakKet})` : ''}
- - HCU/ ICU/ HCCU  : ${u.wlHcu}${u.wlHcuKet ? ` (${u.wlHcuKet})` : ''}
- - Isolasi                      : ${u.wlIso}
- - Observasi IGD        : ${u.wlObs}
Notes : 
${txt.wlNotes}
==================================
# Pasien Di Rujuk/ Alih Rawat Dari IGD #
# kls 1 #
${txt.rujukIgd1}

# kls 2 : 
${txt.rujukIgd2}

# kls 3 : 
${txt.rujukIgd3}

# Pasien yang di rujuk / alih rawat dari ranap #
${txt.rujukRanap}
==================================
# Tindakan HD di ICU #
* Pasien IGD *
${txt.hdIgd}

* Pasien Ranap =
${txt.hdRanap}

* Pasien ICU =
${txt.hdIcu}
==================================
# PASIEN OBSERVASI di RANAP #
${txt.obsRanap}
==================================
# MENINGGAL DUNIA #
${txt.meninggal}
==================================
${displayKetenagaan}# PELAYANAN #
${txt.pelayanan}
==================================
B. UTILISASI RUANGAN RANAP
1. Utilisasi NS 1 = ${gU('ns1').occ} / ${gU('ns1').cap} = ${gU('ns1').bor} %
${renderUnitClassLines('ns1')}

2. Utilisasi D5 = ${gU('d5').occ} / ${gU('d5').cap} = ${gU('d5').bor} %
${renderUnitClassLines('d5')}

3. Utilisasi D4 = ${gU('d4').occ} / ${gU('d4').cap} = ${gU('d4').bor} %
${renderUnitClassLines('d4')}

4. Utilisasi D3 = ${gU('d3').occ} / ${gU('d3').cap} = ${gU('d3').bor} %
${renderUnitClassLines('d3')}

5. Utilisasi D3A = ${gU('d3a').occ} / ${gU('d3a').cap} = ${gU('d3a').bor} %
${renderUnitClassLines('d3a')}

6. Utilisasi Raudhah 1 & 2 = ${gU('r1').occ + gU('r2').occ} / ${gU('r1').cap + gU('r2').cap} = ${calcBor((gU('r1').occ + gU('r2').occ), (gU('r1').cap + gU('r2').cap))} %
#Raudhah 1 = ${gU('r1').occ} / ${gU('r1').cap}
Rg : ${spc.rg.r1 || 0}
${renderUnitClassLines('r1')}

#Raudhah 2 = ${gU('r2').occ} / ${gU('r2').cap}
Rg : ${spc.rg.r2 || 0}
${renderUnitClassLines('r2')}

7. Utilisasi Ruangan NS 2 = ${gU('ns2').occ} / ${gU('ns2').cap} = ${gU('ns2').bor} %
${renderUnitClassLines('ns2')}

8. Utilisasi NS 3 = ${gU('ns3').occ} / ${gU('ns3').cap} = ${gU('ns3').bor} %
${renderUnitClassLines('ns3')}

9. Utilisasi NS 4 = ${gU('ns4').occ} / ${gU('ns4').cap} = ${gU('ns4').bor} %
${renderUnitClassLines('ns4')}

10. Utilisasi Ruangan Kebidanan = ${gU('keb').occ} / ${gU('keb').cap} = ${gU('keb').bor} %
${renderUnitClassLines('keb')}

11. Neonatal = ${gU('neo').occ} / ${gU('neo').cap} = ${gU('neo').bor} %.
${gB('neo','Neonatal').cap > 0 ? `a. Neonatal Terisi = ${gB('neo','Neonatal').occ} / ${gB('neo','Neonatal').cap}` : ''}
${gB('neo','Isolasi Neo').cap > 0 ? `b. Iso Neo Terisi =  ${gB('neo','Isolasi Neo').occ} / ${gB('neo','Isolasi Neo').cap}` : ''}

12. Utilisasi Intensif Anak Bayi = ${gU('ia').occ} / ${gU('ia').cap} = ${gU('ia').bor} %
${gB('ia','NICU').cap > 0 ? `a. NICU = Terisi = ${gB('ia','NICU').occ} / ${gB('ia','NICU').cap} Wl: ${spc.nicu_wl || 0}\n    Terventilator = ${spc.nicu_vent || 0}` : ''}
${gB('ia','PICU').cap > 0 ? `b. PICU = Terisi = ${gB('ia','PICU').occ} / ${gB('ia','PICU').cap}, Wl: ${spc.picu_wl || 0}\n    Terventilator = ${spc.picu_vent || 0}` : ''}
${gB('ia','HCU Anak').cap > 0 ? `c. HCU Anak = Terisi = ${gB('ia','HCU Anak').occ} / ${gB('ia','HCU Anak').cap}, Wl: ${spc.hcu_anak_wl || 0}.` : ''}

13. Utilisasi Ruangan Intensif Dewasa = ${icuOnlyOcc} / ${icuHdTotalCap} = ${icuOnlyBor} %.
ICU = Terisi = ${icuOnlyOcc} / ${icuHdTotalCap}, Wl: ${spc.icu_wl || 0}
Terventilator : 
a. ICU lt.2 = ${spc.vent_lt2 || 0}
b. ICU lt.3 = ${spc.vent_lt3 || 0}

14. Utilisasi Ruangan ICCU+HCCU = ${gU('iccu').occ} / ${gU('iccu').cap} = ${gU('iccu').bor} %.
${gB('iccu','HCCU').cap > 0 ? `a. HCCU = Terisi = ${gB('iccu','HCCU').occ} / ${gB('iccu','HCCU').cap} Wl = ${spc.hccu_wl || 0}` : ''}
${gB('iccu','ICCU').cap > 0 ? `b. ICCU = Terisi = ${gB('iccu','ICCU').occ} / ${gB('iccu','ICCU').cap}, Wl: ${spc.iccu_wl || 0}\n    Terventilator = ${spc.iccu_vent || 0}` : ''}
Pasien Angiografi ODS = ${spc.angio || 0}

15. Utilisasi Ruangan HCU+ICU ISO = ${gU('hcu').occ} / ${gU('hcu').cap} = ${gU('hcu').bor} %.
${gB('hcu','ICU Isolasi').cap > 0 ? `a. ICU ISO  = Terisi = ${gB('hcu','ICU Isolasi').occ} / ${gB('hcu','ICU Isolasi').cap} = ${calcBor(gB('hcu','ICU Isolasi').occ, gB('hcu','ICU Isolasi').cap)} %.\n    Terventilator = ${spc.icu_iso_vent || 0}` : ''}
${gB('hcu','HCU Isolasi').cap > 0 ? `b. HCU ISO = Terisi = ${gB('hcu','HCU Isolasi').occ} / ${gB('hcu','HCU Isolasi').cap} = ${calcBor(gB('hcu','HCU Isolasi').occ, gB('hcu','HCU Isolasi').cap)} %` : ''}
${gB('hcu','HCU Dewasa').cap > 0 ? `c. HCU = Terisi = ${gB('hcu','HCU Dewasa').occ} / ${gB('hcu','HCU Dewasa').cap} = ${calcBor(gB('hcu','HCU Dewasa').occ, gB('hcu','HCU Dewasa').cap)} %` : ''}
`;
        return text.replace(/\n{3,}/g, '\n\n').trim();
    };

    const copyTextDirect = (str, msg = "Teks disalin ke Clipboard!") => {
        const el = document.createElement('textarea');
        el.value = str; document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el);
        showNotification(msg);
    };

    const copyToClipboard = () => {
        copyTextDirect(generateReport());
    };
    
    const getPayloadData = () => {
        const getRoomDetails = (uid) => {
            let ut = units.find(x=>x.id===uid); if(!ut) return ""; let occ = gU(uid).occ; let cap = gU(uid).cap;
            let detail = ut.beds.filter(b => b.cap > 0).map(b => `${b.class}: ${b.occ}/${b.cap}`).join(', ');
            if(uid === 'ns2' || uid === 'ns3') detail += `, Kon/Umum: ${spc[`${uid}_kon`]||0}`;
            if(uid === 'id') { occ = icuTotalOcc; cap = icuTotalCap; detail += `, Bed HD Non-ICU: ${hdNonIcu}, Bed HD ICU: ${hdIcu}`; }
            return `Isi: ${occ}/${cap} (${detail})`;
        };
        const totalVent = (parseInt(spc.nicu_vent)||0) + (parseInt(spc.picu_vent)||0) + (parseInt(spc.vent_lt2)||0) + (parseInt(spc.vent_lt3)||0) + (parseInt(spc.iccu_vent)||0) + (parseInt(spc.icu_iso_vent)||0);

        // Structured room metrics for fast KPI analytics
        const rooms_metrics = {};
        units.forEach(ut => {
            let occ = gU(ut.id).occ;
            let cap = gU(ut.id).cap;
            if (ut.id === 'id') { occ = icuTotalOcc; cap = icuTotalCap; }
            rooms_metrics[ut.id] = { name: ut.name, cat: ut.cat, occ, cap, bor: parseFloat(calcBor(occ, cap)) };
        });

        // Structured class metrics for fast KPI analytics
        const neoTotal = gU('neo');
        const class_metrics = {
            vip_abc: { occ: vipAbcAgg.occ, cap: vipAbcAgg.cap, bor: parseFloat(vipAbcAgg.bor) },
            vip_utama: { occ: vipUtamaAgg.occ, cap: vipUtamaAgg.cap, bor: parseFloat(vipUtamaAgg.bor) },
            kelas_1: { occ: kls1Combined.occ, cap: kls1Combined.cap, bor: parseFloat(kls1Combined.bor) },
            kelas_2: { occ: kls2Combined.occ, cap: kls2Combined.cap, bor: parseFloat(kls2Combined.bor) },
            kelas_3: { occ: kls3Combined.occ, cap: kls3Combined.cap, bor: parseFloat(kls3Combined.bor) },
            kris_total: { occ: krisTotal.occ, cap: krisTotal.cap, bor: parseFloat(calcBor(krisTotal.occ, krisTotal.cap)) },
            kris_1: { occ: kris1.occ, cap: kris1.cap, bor: parseFloat(kris1.bor) },
            kris_2: { occ: kris2.occ, cap: kris2.cap, bor: parseFloat(kris2.bor) },
            kris_3: { occ: kris3.occ, cap: kris3.cap, bor: parseFloat(kris3.bor) },
            nonkris_total: { occ: nonKrisTotal.occ, cap: nonKrisTotal.cap, bor: parseFloat(calcBor(nonKrisTotal.occ, nonKrisTotal.cap)) },
            nonkris_1: { occ: nonKris1.occ, cap: nonKris1.cap, bor: parseFloat(nonKris1.bor) },
            nonkris_2: { occ: nonKris2.occ, cap: nonKris2.cap, bor: parseFloat(nonKris2.bor) },
            nonkris_3: { occ: nonKris3.occ, cap: nonKris3.cap, bor: parseFloat(nonKris3.bor) },
            icu_hd: { occ: icuTotalOcc, cap: icuTotalCap, bor: parseFloat(calcBor(icuTotalOcc, icuTotalCap)) },
            hcu: { occ: hcuCombined.occ, cap: hcuCombined.cap, bor: parseFloat(hcuCombined.bor) },
            icu_iso: { occ: icuIsoAgg.occ, cap: icuIsoAgg.cap, bor: parseFloat(icuIsoAgg.bor) },
            nicu: { occ: nicuAgg.occ, cap: nicuAgg.cap, bor: parseFloat(nicuAgg.bor) },
            picu_anak: { occ: picuHcuAnakOcc, cap: picuHcuAnakCap, bor: parseFloat(calcBor(picuHcuAnakOcc, picuHcuAnakCap)) },
            neonatal: { occ: neoTotal.occ, cap: neoTotal.cap, bor: parseFloat(neoTotal.bor) }
        };

        // Clone spc without overwriting credentials on restore
        const { fb_apiKey, fb_projectId, storageMode, sheetUrl, ...spcReportValues } = spc;

        return {
            schemaVersion: SCHEMA_VERSION,
            tanggal: u.tanggal, shift: u.shift, kpj: u.kpj,
            inap_terisi: totalOcc, inap_terisi_panggil: totalOcc + rencanaTotal, inap_kapasitas: totalCap,
            bor_rs: borRs, bor_rs_panggil: borPemanggilan,
            igd_kunjungan: Number(u.igdKunjungan || 0), dirawat_total: igdDirawatTotal,
            igd_dari_igd: Number(u.igdDariIgd || 0), igd_dari_neo: Number(u.igdDariNeo || 0), igd_dari_poli: Number(u.igdDariPoli || 0),
            rincian_dirawat: `IGD: ${u.igdDariIgd}, Neo: ${u.igdDariNeo}, Poli: ${u.igdDariPoli}`,
            pulang_ranap: pasienPulangKalkulasi, wl_total: totalWlExcludeObs,
            wl_laki: Number(u.wlLaki || 0), wl_perempuan: Number(u.wlPerempuan || 0), wl_anak: Number(u.wlAnak || 0),
            wl_hcu: Number(u.wlHcu || 0), wl_iso: Number(u.wlIso || 0), wl_obs: Number(u.wlObs || 0),
            kelas3_occ: kls3Combined.occ, kelas2_occ: kls2Combined.occ, kelas1_occ: kls1Combined.occ, vip_utama_occ: vipUtamaAgg.occ, vip_abc_occ: vipAbcAgg.occ,
            icu_occ: icuTotalOcc, bed_hd_occ: hdNonIcu + hdIcu, hcu_dewasa_occ: hcuDewasaAgg.occ, hcu_iso_occ: hcuIsoAgg.occ, hcu_combined_occ: hcuCombined.occ, hcu_anak_occ: hcuAnakAgg.occ, picu_occ: picuAgg.occ, nicu_occ: nicuAgg.occ,
            kris_total: krisTotal.occ, kris3: kris3.occ, kris2: kris2.occ, kris1: kris1.occ, nonkris_total: nonKrisTotal.occ, nonkris3: nonKris3.occ, nonkris2: nonKris2.occ, nonkris1: nonKris1.occ,
            r_ns1: getRoomDetails('ns1'), r_d5: getRoomDetails('d5'), r_d4: getRoomDetails('d4'), r_d3: getRoomDetails('d3'), r_d3a: getRoomDetails('d3a'), r_r1: getRoomDetails('r1'), r_r2: getRoomDetails('r2'), r_ns2: getRoomDetails('ns2'), r_ns3: getRoomDetails('ns3'), r_ns4: getRoomDetails('ns4'), r_keb: getRoomDetails('keb'), r_neo: getRoomDetails('neo'), r_ia: getRoomDetails('ia'), r_id: getRoomDetails('id'), r_iccu: getRoomDetails('iccu'), r_hcu: getRoomDetails('hcu'),
            vent_total: totalVent, vent_nicu: spc.nicu_vent, vent_picu: spc.picu_vent, vent_icu_lt2: spc.vent_lt2, vent_icu_lt3: spc.vent_lt3, vent_iccu: spc.iccu_vent, vent_icu_iso: spc.icu_iso_vent,
            laporan_teks: generateReport(),
            rooms_metrics,
            class_metrics,
            raw_state: {
                u: JSON.parse(JSON.stringify(u)),
                txt: JSON.parse(JSON.stringify(txt)),
                units: JSON.parse(JSON.stringify(units)),
                spc_values: JSON.parse(JSON.stringify(spcReportValues))
            },
            timestamp: new Date().toISOString()
        };
    };
    
    // --- FIREBASE COMPAT SYNC & ARCHIVE RETRIEVAL LOGIC ---
    const isFirebaseReady = () => {
        return spc.storageMode === 'firebase' && Boolean(getStoredFirebaseConfig());
    };

    const fetchCloudArchives = async (silent = false) => {
        if (!isFirebaseReady()) {
            if (!silent) {
                setArchiveFetchError("API Key & Project ID Firebase belum diatur. Menampilkan arsip lokal perangkat.");
            }
            return;
        }
        setIsFetchingArchives(true);
        setArchiveFetchError('');
        try {
            const { db, appId } = await getFbDb();
            // Rule 2: Simple collection query without compound orderBy/where
            const snap = await db.collection('artifacts').doc(appId).collection('public').doc('data').collection('laporan_harian').get();
            const list = [];
            snap.forEach(doc => {
                const archive = { id: doc.id, ...doc.data() };
                validateArchive(archive);
                list.push(archive);
            });
            // Sort in JS memory by tanggal desc, then timestamp desc
            list.sort((a, b) => {
                const dComp = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
                if (dComp !== 0) return dComp;
                const shiftOrder = { MALAM: 3, SIANG: 2, PAGI: 1 };
                const sComp = (shiftOrder[b.shift] || 0) - (shiftOrder[a.shift] || 0);
                if (sComp !== 0) return sComp;
                return String(b.timestamp || '').localeCompare(String(a.timestamp || ''));
            });
            setCloudArchives(list);
            setLastArchiveSync(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            if (!silent) showNotification(`Berhasil menarik ${list.length} arsip laporan dari Cloud!`);
        } catch (e) {
            setArchiveFetchError("Gagal menarik arsip Cloud: " + e.message);
            if (!silent) openInfoModal("Gagal Tarik Arsip", "Terjadi kendala saat mengambil data dari Firebase: " + e.message, "error");
        }
        setIsFetchingArchives(false);
    };

    // Auto-fetch archives when entering 'arsip' or 'kpi' tab if Firebase is configured
    useEffect(() => {
        if ((activeTab === 'arsip' || activeTab === 'kpi') && isFirebaseReady() && cloudArchives.length === 0) {
            fetchCloudArchives(true);
        }
    }, [activeTab, spc.storageMode]);

    const saveDraftToCloud = async () => {
        if (!isFirebaseReady()) {
            openInfoModal("Konfigurasi Belum Lengkap", "API Key & Project ID Firebase belum diisi di tab Cloud Data.", "error");
            setActiveTab('cloud');
            return;
        }
        setIsSyncing(true);
        try {
            const { db, appId } = await getFbDb();
            const ref = db.collection('artifacts').doc(appId).collection('public').doc('data').collection('drafts').doc('latest_draft');
            if (cloudRevision.current === undefined) {
                const snapshot = await ref.get({ source: 'server' });
                if (snapshot.exists) throw new Error('Draft cloud sudah ada. Tarik draft sebelum menyimpan agar tidak menimpa perubahan orang lain.');
                cloudRevision.current = null;
            }
            const { fb_apiKey, fb_projectId, storageMode, sheetUrl, hospitalLogoUpload, ...reportSpc } = spc;
            cloudRevision.current = await saveDraftTransaction(db, ref, cloudRevision.current, {
                u, txt, units, spc: reportSpc, lastUpdated: new Date().toISOString(), updatedBy: currentUser.name
            });
            showNotification("Draft berhasil disimpan ke Cloud!");
        } catch(e) {
            openInfoModal("Gagal Simpan Draft", e.message, "error");
        }
        setIsSyncing(false);
    };

    const executeLoadDraftFromCloud = async () => {
        if (!isFirebaseReady()) {
            openInfoModal("Konfigurasi Belum Lengkap", "API Key & Project ID Firebase belum diisi di tab Cloud Data.", "error");
            setActiveTab('cloud');
            return;
        }
        setIsSyncing(true);
        try {
            const { db, appId } = await getFbDb();
            const snap = await db.collection('artifacts').doc(appId).collection('public').doc('data').collection('drafts').doc('latest_draft').get({ source: 'server' });
            if (snap.exists) {
                if (initialDraft.error) throw new Error('Draft lokal belum dapat dibaca; pemulihan dibatalkan agar data lama tetap aman.');
                const data = validateDraft(snap.data(), { strict: true });
                writeLocalDraft(localStorage, { u, txt, units, spc }, BACKUP_KEY);
                setU({ ...data.u, kpj: currentUser.name });
                setTxt(data.txt);
                setUnits(data.units);
                setSpc(prev => ({ ...defaultSpecial, ...data.spc, hospitalLogoUpload: prev.hospitalLogoUpload || '', fb_apiKey: prev.fb_apiKey, fb_projectId: prev.fb_projectId, storageMode: prev.storageMode, sheetUrl: prev.sheetUrl }));
                cloudRevision.current = revisionOf(snap);
                showNotification(`Draft dimuat! (Terakhir disimpan oleh: ${data.updatedBy || 'KPJ'})`);
            } else {
                cloudRevision.current = null;
                openInfoModal("Draft Kosong", "Belum ada draft tersimpan di Cloud.", "info");
            }
        } catch(e) {
            openInfoModal("Gagal Muat Draft", e.message, "error");
        }
        setIsSyncing(false);
    };

    const loadDraftFromCloud = () => {
        setConfirmModal({
            isOpen: true,
            title: 'Tarik Draft Cloud',
            message: 'Draft pada form akan diganti. Salinan draft saat ini akan disimpan di browser ini. Lanjutkan?',
            confirmLabel: 'Ya, Tarik Draft',
            confirmColor: 'bg-indigo-600 hover:bg-indigo-700',
            onConfirm: () => {
                setConfirmModal(p => ({ ...p, isOpen: false }));
                executeLoadDraftFromCloud();
            }
        });
    };

    const executeArchiveSave = async (overwriteDocId = null) => {
        setIsSyncing(true);
        try {
            validateDraft({ u, txt, units, spc }, { strict: true });
            const payload = getPayloadData();
            validateArchive(payload);
            if (spc.storageMode === 'firebase') {
                if (!isFirebaseReady()) throw new Error('Konfigurasi Firebase belum lengkap; arsip tidak disimpan.');
                const { db, appId } = await getFbDb();
                const colRef = db.collection('artifacts').doc(appId).collection('public').doc('data').collection('laporan_harian');
                if (overwriteDocId) {
                    await colRef.doc(overwriteDocId).set(payload);
                } else {
                    await colRef.add(payload);
                }
                await fetchCloudArchives(true);
                showNotification(overwriteDocId ? "Arsip laporan di Cloud berhasil diperbarui!" : "Laporan Harian berhasil diarsipkan ke Cloud!");
            } else {
                // Local archive fallback so feature works even without Firebase credentials
                const localId = overwriteDocId || ('loc_' + Date.now());
                if (initialArchives.error) throw new Error('Arsip lokal tidak dapat dibaca; penyimpanan dibatalkan agar data lama tidak tertimpa.');
                const updated = [{ id: localId, ...payload }, ...cloudArchives.filter(item => item.id !== localId)];
                updated.sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
                localStorage.setItem('mod_rsai_local_archives', JSON.stringify(updated));
                setCloudArchives(updated);
                showNotification("Laporan berhasil disimpan ke Arsip Lokal! (Hubungkan Firebase untuk Cloud)");
            }
        } catch (e) {
            openInfoModal("Gagal Arsip Laporan", e.message, "error");
        }
        setIsSyncing(false);
    };

    const syncToFirebase = async () => {
        // Check if an archive for the exact same tanggal + shift already exists
        const existingSame = cloudArchives.find(d => d.tanggal === u.tanggal && d.shift === u.shift);
        if (existingSame) {
            setConfirmModal({
                isOpen: true,
                title: 'Arsip Tanggal & Shift Sudah Ada',
                message: `Laporan untuk tanggal ${formatTanggalWA(u.tanggal)} shift ${u.shift} sudah pernah diarsipkan (KPJ: ${existingSame.kpj || '-'}). Apakah Anda ingin memperbarui/menimpa arsip tersebut?`,
                confirmLabel: 'Ya, Perbarui Arsip',
                confirmColor: 'bg-orange-600 hover:bg-orange-700',
                onConfirm: () => {
                    setConfirmModal(p => ({ ...p, isOpen: false }));
                    executeArchiveSave(existingSame.id);
                }
            });
        } else {
            await executeArchiveSave(null);
        }
    };

    const restoreArchiveToForm = (doc) => {
        setConfirmModal({
            isOpen: true,
            title: 'Tarik Data Arsip ke Form Utama',
            message: `Data pada form input saat ini akan diganti dengan data arsip tanggal ${formatTanggalWA(doc.tanggal)} (Shift ${doc.shift} - KPJ: ${doc.kpj || '-'}). Lanjutkan?`,
            confirmLabel: 'Ya, Tarik ke Form',
            confirmColor: 'bg-indigo-600 hover:bg-indigo-700',
            onConfirm: () => {
                try {
                    if (initialDraft.error) throw new Error('Draft lokal belum dapat dibaca; pemulihan dibatalkan agar data lama tetap aman.');
                    validateArchive(doc);
                    writeLocalDraft(localStorage, { u, txt, units, spc }, BACKUP_KEY);
                } catch (error) {
                    setConfirmModal(p => ({ ...p, isOpen: false }));
                    openInfoModal('Gagal Memulihkan Arsip', error.message, 'error');
                    return;
                }
                if (doc.raw_state) {
                    if (doc.raw_state.u) setU(doc.raw_state.u);
                    if (doc.raw_state.txt) setTxt(doc.raw_state.txt);
                    if (doc.raw_state.units) setUnits(doc.raw_state.units);
                    if (doc.raw_state.spc_values) {
                        setSpc(prev => ({
                            ...prev,
                            ...doc.raw_state.spc_values,
                            fb_apiKey: prev.fb_apiKey,
                            fb_projectId: prev.fb_projectId,
                            storageMode: prev.storageMode,
                            sheetUrl: prev.sheetUrl
                        }));
                    }
                } else {
                    // Legacy v16 archive reconstruction
                    const norm = normalizeArchiveDoc(doc, units, spc);
                    setU(prev => ({
                        ...prev,
                        tanggal: doc.tanggal || prev.tanggal,
                        shift: doc.shift || prev.shift,
                        kpj: doc.kpj || prev.kpj,
                        igdKunjungan: norm._igdKunjungan,
                        igdDariIgd: norm._dariIgd,
                        igdDariNeo: norm._dariNeo,
                        igdDariPoli: norm._dariPoli,
                        wlLaki: norm._wlLaki,
                        wlPerempuan: norm._wlPerempuan,
                        wlAnak: norm._wlAnak,
                        wlHcu: norm._wlHcu,
                        wlIso: norm._wlIso,
                        wlObs: norm._wlObs
                    }));
                    // Reconstruct unit bed occupancies from r_ns1 .. r_hcu strings
                    setUnits(prevUnits => prevUnits.map(ut => {
                        const rawStr = doc[`r_${ut.id}`] || '';
                        const updatedBeds = ut.beds.map(b => {
                            const escapedCls = b.class.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                            const rx = new RegExp(`${escapedCls}:\\s*(\\d+)\\/(\\d+)`, 'i');
                            const m = String(rawStr).match(rx);
                            return m ? { ...b, occ: parseInt(m[1], 10) } : { ...b, occ: 0 };
                        });
                        return { ...ut, beds: updatedBeds };
                    }));
                }
                setConfirmModal(p => ({ ...p, isOpen: false }));
                setActiveTab('ringkasan');
                showNotification(`Arsip ${formatTanggalWA(doc.tanggal)} (${doc.shift}) berhasil ditarik ke Form!`);
            }
        });
    };

    const restoreLocalBackup = () => {
        setConfirmModal({
            isOpen: true,
            title: 'Pulihkan Cadangan Lokal',
            message: 'Draft saat ini akan ditukar dengan cadangan terakhir di browser ini. Lanjutkan?',
            confirmLabel: 'Ya, Pulihkan',
            confirmColor: 'bg-indigo-600 hover:bg-indigo-700',
            onConfirm: () => {
                try {
                    if (initialDraft.error) throw new Error('Draft lokal belum dapat dibaca; perbaiki atau cadangkan data sebelum memulihkan.');
                    const saved = localStorage.getItem(BACKUP_KEY);
                    if (!saved) throw new Error('Belum ada cadangan draft di browser ini.');
                    const backup = validateDraft(JSON.parse(saved));
                    writeLocalDraft(localStorage, { u, txt, units, spc }, BACKUP_KEY);
                    setU(backup.u);
                    setTxt(backup.txt);
                    setUnits(backup.units);
                    setSpc(prev => ({ ...defaultSpecial, ...backup.spc, fb_apiKey: prev.fb_apiKey, fb_projectId: prev.fb_projectId, storageMode: prev.storageMode, sheetUrl: prev.sheetUrl }));
                    setConfirmModal(p => ({ ...p, isOpen: false }));
                    showNotification('Cadangan lokal berhasil dipulihkan.');
                } catch (error) {
                    setConfirmModal(p => ({ ...p, isOpen: false }));
                    openInfoModal('Gagal Memulihkan Cadangan', error.message, 'error');
                }
            }
        });
    };

    const deleteArchiveItem = (doc) => {
        setConfirmModal({
            isOpen: true,
            title: 'Hapus Data Arsip',
            message: `Yakin ingin menghapus arsip laporan tanggal ${formatTanggalWA(doc.tanggal)} (Shift ${doc.shift})? Tindakan ini tidak dapat dibatalkan.`,
            confirmLabel: 'Ya, Hapus Arsip',
            confirmColor: 'bg-red-600 hover:bg-red-700',
            onConfirm: async () => {
                setConfirmModal(p => ({ ...p, isOpen: false }));
                setIsFetchingArchives(true);
                try {
                    if (isFirebaseReady() && !String(doc.id).startsWith('loc_')) {
                        const { db, appId } = await getFbDb();
                        await db.collection('artifacts').doc(appId).collection('public').doc('data').collection('laporan_harian').doc(doc.id).delete();
                    }
                    setCloudArchives(prev => prev.filter(item => item.id !== doc.id));
                    showNotification("Arsip laporan berhasil dihapus.");
                } catch (e) {
                    openInfoModal("Gagal Hapus Arsip", e.message, "error");
                }
                setIsFetchingArchives(false);
            }
        });
    };

    const syncToSheet = async () => {
        if (!spc.sheetUrl || spc.sheetUrl.trim() === "") {
            openInfoModal("URL Google Sheet Kosong", "URL Web App Google Sheet belum disetting! Silakan masuk ke Tab 'Master' dan masukkan URL Apps Script Anda.", "error");
            return;
        }
        setIsSyncing(true);
        try {
            const payload = getPayloadData();
            await fetch(spc.sheetUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            showNotification("Data berhasil dikirim ke Google Sheet!");
        } catch (e) {
            openInfoModal("Gagal Kirim Google Sheet", e.message, "error");
        }
        setIsSyncing(false);
    };

    // Generate 1-Year Demo Data for testing KPI Dashboard immediately
    const generateDemoKpiData = () => {
        const yr = kpiYear || currentYearNum;
        const generated = [];
        const shifts = ['PAGI', 'SIANG', 'MALAM'];
        const kpjs = ['Yadi Supriyadi', 'Khamdani', 'Rifki', 'Kurniawan Dwi'];

        for (let m = 1; m <= 12; m++) {
            // Seasonal occupancy curve (higher in Jan-Feb, Jul-Aug, Nov-Dec)
            const seasonalFactor = [0.84, 0.86, 0.78, 0.74, 0.76, 0.80, 0.85, 0.87, 0.79, 0.81, 0.84, 0.88][m - 1];
            const sampleDays = [2, 5, 9, 12, 16, 19, 23, 27];
            sampleDays.forEach((day, dIdx) => {
                const dateStr = `${yr}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const shift = shifts[(m + dIdx) % 3];
                const kpj = kpjs[(m + dIdx) % 4];
                const jitter = (((m * 7 + day * 3) % 11) - 5) * 0.015;
                const targetRatio = Math.min(0.96, Math.max(0.55, seasonalFactor + jitter));

                let simOcc = 0;
                let simCap = parseInt(spc.hd_cap) || 2;
                const rooms_metrics = {};
                const classTotals = {
                    vip_abc: { occ: 0, cap: 0 }, vip_utama: { occ: 0, cap: 0 },
                    kelas_1: { occ: 0, cap: 0 }, kelas_2: { occ: 0, cap: 0 }, kelas_3: { occ: 0, cap: 0 },
                    kris_1: { occ: 0, cap: 0 }, kris_2: { occ: 0, cap: 0 }, kris_3: { occ: 0, cap: 0 },
                    nonkris_1: { occ: 0, cap: 0 }, nonkris_2: { occ: 0, cap: 0 }, nonkris_3: { occ: 0, cap: 0 },
                    icu_hd: { occ: 0, cap: parseInt(spc.hd_cap) || 2 }, hcu: { occ: 0, cap: 0 },
                    icu_iso: { occ: 0, cap: 0 }, nicu: { occ: 0, cap: 0 }, picu_anak: { occ: 0, cap: 0 }, neonatal: { occ: 0, cap: 0 }
                };

                units.forEach((ut, uIdx) => {
                    let uOcc = 0;
                    let uCap = ut.beds.reduce((s, b) => s + b.cap, 0) + (ut.id === 'id' ? (parseInt(spc.hd_cap) || 2) : 0);
                    const roomBias = (((uIdx * 5 + m) % 9) - 4) * 0.025;
                    const roomRatio = Math.min(1, Math.max(0.4, targetRatio + roomBias));

                    ut.beds.forEach(b => {
                        const bOcc = Math.min(b.cap, Math.round(b.cap * roomRatio));
                        uOcc += bOcc;
                        if (['VIP A', 'VIP B', 'VIP C'].includes(b.class)) { classTotals.vip_abc.occ += bOcc; classTotals.vip_abc.cap += b.cap; }
                        if (b.class === 'VIP Utama') { classTotals.vip_utama.occ += bOcc; classTotals.vip_utama.cap += b.cap; }
                        if (['Kelas 1', '1 KRIS'].includes(b.class)) { classTotals.kelas_1.occ += bOcc; classTotals.kelas_1.cap += b.cap; }
                        if (['Kelas 2', '2 KRIS'].includes(b.class)) { classTotals.kelas_2.occ += bOcc; classTotals.kelas_2.cap += b.cap; }
                        if (['Kelas 3', '3 KRIS'].includes(b.class)) { classTotals.kelas_3.occ += bOcc; classTotals.kelas_3.cap += b.cap; }
                        if (b.class === '1 KRIS') { classTotals.kris_1.occ += bOcc; classTotals.kris_1.cap += b.cap; }
                        if (b.class === '2 KRIS') { classTotals.kris_2.occ += bOcc; classTotals.kris_2.cap += b.cap; }
                        if (b.class === '3 KRIS') { classTotals.kris_3.occ += bOcc; classTotals.kris_3.cap += b.cap; }
                        if (b.class === 'Kelas 1') { classTotals.nonkris_1.occ += bOcc; classTotals.nonkris_1.cap += b.cap; }
                        if (b.class === 'Kelas 2') { classTotals.nonkris_2.occ += bOcc; classTotals.nonkris_2.cap += b.cap; }
                        if (b.class === 'Kelas 3') { classTotals.nonkris_3.occ += bOcc; classTotals.nonkris_3.cap += b.cap; }
                        if (b.class === 'ICU') { classTotals.icu_hd.occ += bOcc; classTotals.icu_hd.cap += b.cap; }
                        if (['HCU Dewasa', 'HCU Isolasi'].includes(b.class)) { classTotals.hcu.occ += bOcc; classTotals.hcu.cap += b.cap; }
                        if (b.class === 'ICU Isolasi') { classTotals.icu_iso.occ += bOcc; classTotals.icu_iso.cap += b.cap; }
                        if (b.class === 'NICU') { classTotals.nicu.occ += bOcc; classTotals.nicu.cap += b.cap; }
                        if (['PICU', 'HCU Anak'].includes(b.class)) { classTotals.picu_anak.occ += bOcc; classTotals.picu_anak.cap += b.cap; }
                        if (['Neonatal', 'Isolasi Neo'].includes(b.class)) { classTotals.neonatal.occ += bOcc; classTotals.neonatal.cap += b.cap; }
                    });

                    simOcc += uOcc;
                    simCap += ut.beds.reduce((s, b) => s + b.cap, 0);
                    rooms_metrics[ut.id] = { name: ut.name, cat: ut.cat, occ: uOcc, cap: uCap, bor: parseFloat(calcBor(uOcc, uCap)) };
                });

                const class_metrics = {};
                Object.keys(classTotals).forEach(k => {
                    class_metrics[k] = {
                        occ: classTotals[k].occ,
                        cap: classTotals[k].cap,
                        bor: parseFloat(calcBor(classTotals[k].occ, classTotals[k].cap))
                    };
                });
                const ktOcc = classTotals.kris_1.occ + classTotals.kris_2.occ + classTotals.kris_3.occ;
                const ktCap = classTotals.kris_1.cap + classTotals.kris_2.cap + classTotals.kris_3.cap;
                class_metrics.kris_total = { occ: ktOcc, cap: ktCap, bor: parseFloat(calcBor(ktOcc, ktCap)) };
                const nktOcc = classTotals.nonkris_1.occ + classTotals.nonkris_2.occ + classTotals.nonkris_3.occ;
                const nktCap = classTotals.nonkris_1.cap + classTotals.nonkris_2.cap + classTotals.nonkris_3.cap;
                class_metrics.nonkris_total = { occ: nktOcc, cap: nktCap, bor: parseFloat(calcBor(nktOcc, nktCap)) };

                const borVal = calcBor(simOcc, simCap);
                const borPanggilVal = calcBor(Math.min(simCap, simOcc + 8), simCap);
                const igdVisit = 28 + ((m * 3 + day) % 18);
                const dariIgd = 6 + ((m + day) % 6);
                const dariNeo = 1 + ((m + day) % 3);
                const dariPoli = shift === 'MALAM' ? 0 : (1 + (day % 4));

                generated.push({
                    id: `demo_${dateStr}_${shift}`,
                    isDemo: true,
                    tanggal: dateStr,
                    shift,
                    kpj,
                    inap_terisi: simOcc,
                    inap_kapasitas: simCap,
                    bor_rs: borVal,
                    bor_rs_panggil: borPanggilVal,
                    igd_kunjungan: igdVisit,
                    dirawat_total: dariIgd + dariNeo + dariPoli,
                    igd_dari_igd: dariIgd,
                    igd_dari_neo: dariNeo,
                    igd_dari_poli: dariPoli,
                    pulang_ranap: 14 + ((m + day) % 12),
                    wl_total: Math.max(0, Math.round((targetRatio - 0.72) * 35)),
                    wl_laki: Math.max(0, Math.round((targetRatio - 0.74) * 14)),
                    wl_perempuan: Math.max(0, Math.round((targetRatio - 0.74) * 12)),
                    wl_anak: (day % 3 === 0) ? 1 : 0,
                    wl_hcu: (targetRatio > 0.83) ? 2 : 0,
                    wl_iso: (day % 4 === 0) ? 1 : 0,
                    wl_obs: 6 + (day % 7),
                    vent_total: 8 + (m % 5),
                    rooms_metrics,
                    class_metrics,
                    laporan_teks: `[DATA SIMULASI KPI]\nLaporan Supervisi Dinas ${shift} / ${formatTanggalWA(dateStr)}.\n(KPJ: ${kpj}).\nUtilisasi Ruangan RS: ${borVal} % (${simOcc} / ${simCap}).\nKunjungan IGD: ${igdVisit} Pasien | Dirawat: ${dariIgd + dariNeo + dariPoli} Pasien.`,
                    timestamp: `${dateStr}T21:00:00.000Z`
                });
            });
        }
        setDemoArchives(generated);
        showNotification(`Data Simulasi KPI Tahun ${yr} (${generated.length} laporan shift) dimuat!`);
    };

    // Export Filtered Archives to CSV
    const exportArchivesCsv = (items) => {
        if (!items || items.length === 0) {
            openInfoModal("Tidak Ada Data", "Tidak ada data arsip pada filter saat ini untuk diekspor.", "info");
            return;
        }
        const headers = ["Tanggal", "Shift", "KPJ", "Pasien_Terisi", "Kapasitas_TT", "BOR_RS_%", "BOR_Panggil_%", "Kunjungan_IGD", "Dirawat_Total", "Pulang_Ranap", "WL_Total", "Obs_IGD"];
        const rows = items.map(d => [
            d.tanggal, d.shift, `"${(d.kpj || '').replace(/"/g, '""')}"`,
            d.inap_terisi, d.inap_kapasitas, d.bor_rs, d.bor_rs_panggil,
            d.igd_kunjungan, d.dirawat_total, d.pulang_ranap, d.wl_total, d.wl_obs
        ].join(','));
        const csvContent = "\uFEFF" + [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `Arsip_Laporan_MOD_RSAI_${todayStr}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showNotification("File CSV Arsip berhasil diunduh!");
    };

    // --- COMPUTED DATA FOR ARCHIVE EXPLORER ---
    const activeArchivePool = demoArchives.length > 0 ? [...cloudArchives, ...demoArchives] : cloudArchives;

    const availableArchiveYears = useMemo(() => {
        const yrs = new Set([currentYearNum]);
        activeArchivePool.forEach(d => {
            const p = parseYMD(d.tanggal);
            if (p) yrs.add(p.year);
        });
        return Array.from(yrs).sort((a, b) => b - a);
    }, [activeArchivePool, currentYearNum]);

    const filteredArchives = useMemo(() => {
        return activeArchivePool.filter(doc => {
            const p = parseYMD(doc.tanggal);
            if (arcFilterYear !== 'ALL' && (!p || p.year !== parseInt(arcFilterYear, 10))) return false;
            if (arcFilterMonth !== 'ALL' && (!p || p.month !== parseInt(arcFilterMonth, 10))) return false;
            if (arcFilterShift !== 'ALL' && doc.shift !== arcFilterShift) return false;
            if (arcSearchQuery.trim() !== '') {
                const q = arcSearchQuery.toLowerCase();
                const matchKpj = String(doc.kpj || '').toLowerCase().includes(q);
                const matchTgl = String(doc.tanggal || '').toLowerCase().includes(q);
                const matchShift = String(doc.shift || '').toLowerCase().includes(q);
                if (!matchKpj && !matchTgl && !matchShift) return false;
            }
            return true;
        });
    }, [activeArchivePool, arcFilterYear, arcFilterMonth, arcFilterShift, arcSearchQuery]);

    // --- COMPUTED DATA FOR KPI DASHBOARD ---
    const kpiNormalizedData = useMemo(() => filterKpiData(activeArchivePool, units, spc, {
        kpiYear, kpiPeriodMode, kpiMonth, kpiQuarter, kpiSemester, kpiShiftFilter
    }), [activeArchivePool, units, spc, kpiYear, kpiPeriodMode, kpiMonth, kpiQuarter, kpiSemester, kpiShiftFilter]);

    const kpiSummary = useMemo(() => calculateKpiSummary(kpiNormalizedData, units, {
        kpiPeriodMode, kpiYear, kpiMonth, kpiQuarter, kpiSemester, totalCap
    }), [kpiNormalizedData, units, kpiPeriodMode, kpiYear, kpiMonth, kpiQuarter, kpiSemester, totalCap]);

    const sortedFilteredRoomStats = useMemo(() => {
        let list = [...kpiSummary.roomStats];
        if (kpiRoomCatFilter !== 'ALL') {
            list = list.filter(r => r.cat === kpiRoomCatFilter);
        }
        if (kpiRoomSort === 'bor_desc') list.sort((a, b) => b.avgBor - a.avgBor);
        if (kpiRoomSort === 'bor_asc') list.sort((a, b) => a.avgBor - b.avgBor);
        return list;
    }, [kpiSummary.roomStats, kpiRoomCatFilter, kpiRoomSort]);

    const getPeriodTitleLabel = () => {
        if (kpiPeriodMode === 'bulanan') return `Bulan ${MONTH_NAMES[kpiMonth - 1]} ${kpiYear}`;
        if (kpiPeriodMode === 'triwulan') {
            const qLabels = ['Triwulan I (Jan - Mar)', 'Triwulan II (Apr - Jun)', 'Triwulan III (Jul - Sep)', 'Triwulan IV (Okt - Des)'];
            return `${qLabels[kpiQuarter - 1]} ${kpiYear}`;
        }
        if (kpiPeriodMode === 'semester') {
            return `${kpiSemester === 1 ? 'Semester I (Jan - Jun)' : 'Semester II (Jul - Des)'} ${kpiYear}`;
        }
        return `Tahun ${kpiYear} (Januari - Desember)`;
    };

    return (
        <div className="min-h-screen bg-gray-100 flex flex-col font-sans">
            {storageError && (
                <div role="alert" className="bg-red-700 px-4 py-3 text-sm font-bold text-white">
                    {storageError}
                </div>
            )}
            {/* Toast Notification */}
            <div role="status" aria-live="polite" className={`toast flex items-center gap-2 ${showToast ? 'show' : ''}`}>
                <i className="fa-solid fa-circle-check text-lg"></i> {showToast || 'Selesai!'}
            </div>

            {/* Custom Confirm Modal */}
            {confirmModal.isOpen && (
                <DialogOverlay label={confirmModal.title} onClose={() => setConfirmModal(p => ({ ...p, isOpen: false }))} className="fixed inset-0 bg-black/50 flex items-center justify-center z-[70] p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden animate-fade-up">
                        <div className="px-5 py-4 border-b bg-gray-50 flex justify-between items-center">
                            <h3 className="font-bold text-gray-800 text-base flex items-center gap-2"><i className="fa-solid fa-circle-question text-orange-500"></i> {confirmModal.title}</h3>
                            <button onClick={() => setConfirmModal(p => ({ ...p, isOpen: false }))} className="text-gray-400 hover:text-gray-700"><i className="fa-solid fa-xmark text-lg"></i></button>
                        </div>
                        <div className="p-5">
                            <p className="text-sm text-gray-700 leading-relaxed">{confirmModal.message}</p>
                        </div>
                        <div className="px-5 py-3 bg-gray-50 border-t flex justify-end gap-2">
                            <button onClick={() => setConfirmModal(p => ({ ...p, isOpen: false }))} className="px-4 py-2 bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 rounded-lg text-sm font-semibold">Batal</button>
                            <button onClick={confirmModal.onConfirm} className={`px-4 py-2 text-white rounded-lg text-sm font-bold shadow ${confirmModal.confirmColor}`}>{confirmModal.confirmLabel}</button>
                        </div>
                    </div>
                </DialogOverlay>
            )}

            {/* Custom Info / Alert Modal */}
            {infoModal.isOpen && (
                <DialogOverlay label={infoModal.title} onClose={() => setInfoModal(p => ({ ...p, isOpen: false }))} className="fixed inset-0 bg-black/50 flex items-center justify-center z-[70] p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full overflow-hidden animate-fade-up">
                        <div className={`px-5 py-4 flex items-center gap-2 text-white ${infoModal.type === 'error' ? 'bg-red-600' : 'bg-blue-600'}`}>
                            <i className={`fa-solid ${infoModal.type === 'error' ? 'fa-triangle-exclamation' : 'fa-circle-info'} text-lg`}></i>
                            <h3 className="font-bold text-base">{infoModal.title}</h3>
                        </div>
                        <div className="p-5">
                            <p className="text-sm text-gray-700 leading-relaxed">{infoModal.message}</p>
                        </div>
                        <div className="px-5 py-3 bg-gray-50 border-t flex justify-end">
                            <button onClick={() => setInfoModal(p => ({ ...p, isOpen: false }))} className="px-5 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-sm font-bold">Mengerti</button>
                        </div>
                    </div>
                </DialogOverlay>
            )}

            {/* Archive Detail Preview Modal */}
            {archiveViewModal.isOpen && archiveViewModal.doc && (
                <DialogOverlay label={'Detail arsip laporan'} onClose={() => setArchiveViewModal({ isOpen: false, doc: null })} className="fixed inset-0 bg-black/60 flex items-center justify-center z-[70] p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-fade-up">
                        <div className="bg-gray-900 text-white px-5 py-4 flex justify-between items-center">
                            <div>
                                <h3 className="font-bold text-base flex items-center gap-2">
                                    <i className="fa-solid fa-file-medical text-green-400"></i> Detail Arsip Laporan ({formatTanggalWA(archiveViewModal.doc.tanggal)} - Shift {archiveViewModal.doc.shift})
                                </h3>
                                <p className="text-xs text-gray-400 mt-0.5">KPJ: {archiveViewModal.doc.kpj || '-'} | BOR RS: {archiveViewModal.doc.bor_rs}% ({archiveViewModal.doc.inap_terisi}/{archiveViewModal.doc.inap_kapasitas} TT)</p>
                            </div>
                            <button onClick={() => setArchiveViewModal({ isOpen: false, doc: null })} className="text-gray-400 hover:text-white"><i className="fa-solid fa-xmark text-xl"></i></button>
                        </div>
                        <div className="p-4 bg-gray-100 border-b grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                            <div className="bg-white p-2.5 rounded-lg border">
                                <div className="text-[11px] text-gray-500 font-bold">BOR RS Murni</div>
                                <div className={`text-lg font-black ${getBorColor(archiveViewModal.doc.bor_rs)}`}>{archiveViewModal.doc.bor_rs}%</div>
                            </div>
                            <div className="bg-white p-2.5 rounded-lg border">
                                <div className="text-[11px] text-gray-500 font-bold">Pasien Inap</div>
                                <div className="text-lg font-black text-gray-800">{archiveViewModal.doc.inap_terisi} / {archiveViewModal.doc.inap_kapasitas}</div>
                            </div>
                            <div className="bg-white p-2.5 rounded-lg border">
                                <div className="text-[11px] text-gray-500 font-bold">Kunjungan IGD</div>
                                <div className="text-lg font-black text-orange-600">{archiveViewModal.doc.igd_kunjungan || 0}</div>
                            </div>
                            <div className="bg-white p-2.5 rounded-lg border">
                                <div className="text-[11px] text-gray-500 font-bold">Dirawat / WL</div>
                                <div className="text-lg font-black text-blue-700">{archiveViewModal.doc.dirawat_total || 0} / {archiveViewModal.doc.wl_total || 0}</div>
                            </div>
                        </div>
                        <div className="p-4 flex-1 overflow-y-auto bg-gray-900">
                            <pre className="text-green-400 font-mono text-xs whitespace-pre-wrap leading-relaxed">{archiveViewModal.doc.laporan_teks || 'Teks laporan tidak tersimpan pada entri ini.'}</pre>
                        </div>
                        <div className="px-5 py-3 bg-gray-50 border-t flex flex-wrap justify-between items-center gap-2">
                            <button
                                onClick={() => {
                                    const docToRestore = archiveViewModal.doc;
                                    setArchiveViewModal({ isOpen: false, doc: null });
                                    restoreArchiveToForm(docToRestore);
                                }}
                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow flex items-center gap-2"
                            >
                                <i className="fa-solid fa-rotate-left"></i> Tarik Data ke Form Utama
                            </button>
                            <div className="flex gap-2">
                                {archiveViewModal.doc.laporan_teks && (
                                    <button onClick={() => copyTextDirect(archiveViewModal.doc.laporan_teks, "Teks laporan arsip disalin ke Clipboard!")} className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold shadow flex items-center gap-2">
                                        <i className="fa-solid fa-copy"></i> Copy Teks WA
                                    </button>
                                )}
                                <button onClick={() => setArchiveViewModal({ isOpen: false, doc: null })} className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg text-xs font-bold">Tutup</button>
                            </div>
                        </div>
                    </div>
                </DialogOverlay>
            )}

            {/* Reset Modal */}
            {showResetModal && (
                <DialogOverlay label={'Opsi kosongkan data'} onClose={() => setShowResetModal(false)} className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-xl">
                        <h3 className="text-lg font-bold text-gray-800 mb-2 border-b pb-2"><i className="fa-solid fa-broom"></i> Opsi Kosongkan Data</h3>
                        <p className="text-sm text-gray-600 mb-4">Pilih bagian mana saja yang ingin di-reset (dikembalikan ke angka 0 atau kosong).</p>
                        <div className="space-y-2 mb-6">
                            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer p-2 hover:bg-gray-50 rounded border"><input type="checkbox" checked={resetOpts.igd} onChange={e=>setResetOpts({...resetOpts, igd: e.target.checked})} className="w-4 h-4 rounded text-red-600"/> Data IGD & Antrian</label>
                            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer p-2 hover:bg-gray-50 rounded border"><input type="checkbox" checked={resetOpts.ranap} onChange={e=>setResetOpts({...resetOpts, ranap: e.target.checked})} className="w-4 h-4 rounded text-red-600"/> TT Rawat Inap Biasa</label>
                            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer p-2 hover:bg-gray-50 rounded border"><input type="checkbox" checked={resetOpts.intensif} onChange={e=>setResetOpts({...resetOpts, intensif: e.target.checked})} className="w-4 h-4 rounded text-red-600"/> TT Unit Intensif</label>
                            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer p-2 hover:bg-gray-50 rounded border"><input type="checkbox" checked={resetOpts.narasi} onChange={e=>setResetOpts({...resetOpts, narasi: e.target.checked})} className="w-4 h-4 rounded text-red-600"/> Teks Narasi Laporan</label>
                        </div>
                        <div className="flex justify-end gap-2 border-t pt-4">
                            <button onClick={() => setShowResetModal(false)} className="px-4 py-2 bg-gray-200 text-gray-800 text-sm font-semibold rounded hover:bg-gray-300">Batal</button>
                            <button onClick={executeReset} className="px-4 py-2 bg-red-600 text-white text-sm font-semibold rounded hover:bg-red-700"><i className="fa-solid fa-trash-can"></i> Kosongkan</button>
                        </div>
                    </div>
                </DialogOverlay>
            )}

            {/* Edit Capacity Modal */}
            {editModal.isOpen && (
                <DialogOverlay label={'Edit kapasitas'} onClose={closeEditModal} className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
                        <div className="px-6 py-4 border-b flex justify-between items-center bg-gray-50 rounded-t-xl">
                            <h3 className="font-bold text-lg text-gray-800">Edit Kapasitas: {units[editModal.unitIndex].name}</h3>
                            <button onClick={closeEditModal} className="text-gray-500 hover:text-red-500"><i className="fa-solid fa-xmark text-xl"></i></button>
                        </div>
                        <div className="p-6 overflow-y-auto flex-1">
                            <p className="text-xs text-gray-600 mb-4 bg-yellow-50 p-2 rounded border border-yellow-200">Ubah angka kapasitas. Isi 0 (nol) jika kelas dihapus/tidak ada di ruangan ini.</p>
                            <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                                {availableClasses.map(cls => (
                                    <div key={cls} className="flex items-center justify-between border-b pb-1">
                                        <label className="text-xs font-semibold text-gray-700">{cls}</label>
                                        <input type="number" min="0" value={editModal.tempBeds[cls]} onChange={e => setEditModal(p => ({...p, tempBeds: {...p.tempBeds, [cls]: e.target.value}}))} className="w-16 border rounded p-1 text-center font-bold text-sm focus:ring focus:ring-green-300" />
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="px-6 py-4 border-t bg-gray-50 rounded-b-xl flex justify-end gap-3">
                            <button onClick={closeEditModal} className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-100 font-semibold text-gray-700 transition">Batal</button>
                            <button onClick={saveEditModal} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 font-semibold shadow transition">Simpan Perubahan</button>
                        </div>
                    </div>
                </DialogOverlay>
            )}

            {/* User Form Modal */}
            {userForm.isOpen && (
                <DialogOverlay label={userForm.mode === 'add' ? 'Tambah pengguna' : 'Edit pengguna'} onClose={closeUserForm} className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
                        <div className="px-5 py-4 border-b bg-gray-50 rounded-t-xl flex justify-between items-center">
                            <h3 className="font-bold text-gray-800">{userForm.mode === 'add' ? 'Tambah Pengguna Baru' : 'Edit Pengguna'}</h3>
                            <button onClick={closeUserForm} className="text-gray-400 hover:text-red-500"><i className="fa-solid fa-xmark text-lg"></i></button>
                        </div>
                        <form onSubmit={saveUser} className="p-5 space-y-4">
                            <div><label htmlFor="user-name" className="block text-sm font-semibold text-gray-700 mb-1">Nama Lengkap</label><input id="user-name" type="text" required value={userForm.name} onChange={e => setUserForm({...userForm, name: e.target.value})} className="w-full p-2 border rounded focus:ring focus:ring-blue-200 text-sm" placeholder="Contoh: Yadi Supriyadi" /></div>
                            <div><label htmlFor="user-username" className="block text-sm font-semibold text-gray-700 mb-1">Username Login (Case-Sensitive)</label><input id="user-username" type="text" required value={userForm.username} onChange={e => setUserForm({...userForm, username: e.target.value})} className="w-full p-2 border rounded focus:ring focus:ring-blue-200 text-sm" placeholder="Misal: Yadi" /></div>
                            <div>
                                <label htmlFor="user-password" className="block text-sm font-semibold text-gray-700 mb-1">Kata Sandi</label>
                                <input id="user-password" type="password" autoComplete="new-password" minLength="12" required={userForm.mode === 'add'} value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} className="w-full p-2 border rounded focus:ring focus:ring-blue-200 text-sm" placeholder={userForm.mode === 'edit' ? 'Kosongkan jika tidak diubah' : 'Minimal 12 karakter'} />
                            </div>
                            <div>
                                <label htmlFor="user-role" className="block text-sm font-semibold text-gray-700 mb-1">Peran</label>
                                <select id="user-role" value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value})} className="w-full p-2 border rounded focus:ring focus:ring-blue-200 text-sm">
                                    <option value="user">Pengguna</option>
                                    <option value="admin">Admin</option>
                                </select>
                            </div>
                            <div className="pt-2 flex justify-end gap-2">
                                <button type="button" onClick={closeUserForm} className="px-4 py-2 border rounded text-sm font-semibold text-gray-700 hover:bg-gray-100">Batal</button>
                                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded text-sm font-bold shadow hover:bg-blue-700">Simpan User</button>
                            </div>
                        </form>
                    </div>
                </DialogOverlay>
            )}

            {/* Expanded Pelayanan Text Modal */}
            {isPelayananExpanded && (
                <DialogOverlay label={'Input teks pelayanan'} onClose={() => setIsPelayananExpanded(false)} className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-[80vh] flex flex-col">
                        <div className="px-5 py-4 border-b bg-gray-50 rounded-t-xl flex justify-between items-center">
                            <h3 className="font-bold text-gray-800 text-lg"><i className="fa-solid fa-expand text-blue-600 mr-2"></i> Input Text Pelayanan (Layar Penuh)</h3>
                            <button onClick={() => setIsPelayananExpanded(false)} className="text-gray-400 hover:text-red-500"><i className="fa-solid fa-xmark text-2xl"></i></button>
                        </div>
                        <div className="p-4 flex-1 flex flex-col">
                            <textarea 
                                value={txt.pelayanan} 
                                onChange={e=>hTxt('pelayanan', e.target.value)} 
                                className="w-full flex-1 p-4 border-2 border-blue-200 rounded-lg text-base focus:ring focus:ring-blue-300 focus:border-blue-400 resize-none font-mono leading-relaxed"
                                placeholder="Ketik teks pelayanan di sini... Anda bisa mengetik dengan lebih leluasa.">
                            </textarea>
                        </div>
                        <div className="px-5 py-4 border-t bg-gray-50 flex justify-end gap-3 rounded-b-xl">
                            <button onClick={() => setIsPelayananExpanded(false)} className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-bold shadow hover:bg-blue-700 transition">Tutup & Simpan</button>
                        </div>
                    </div>
                </DialogOverlay>
            )}

            {/* Header */}
            <header className="bg-green-700 text-white shadow-md p-3 sticky top-0 z-40">
                <div className="max-w-7xl mx-auto flex justify-between items-center flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                        <div className="relative w-10 h-10 rounded-lg bg-white flex items-center justify-center overflow-hidden shrink-0">
                            <i className="fa-solid fa-notes-medical text-green-700"></i>
                            {getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload) && <img src={getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload)} alt="Logo rumah sakit" className="absolute inset-0 w-full h-full object-contain bg-white" onError={e => { e.currentTarget.style.display = 'none'; }} />}
                        </div>
                        <h1 className="text-lg font-bold flex items-center gap-2">
                            Laporan MOD {spc.hospitalShortName || 'RSAI'}
                            <span className="text-[10px] bg-green-800 border border-green-500 px-2 py-0.5 rounded-full font-semibold">v17 KPI & Cloud</span>
                        </h1>
                    </div>
                    <div className="flex gap-2 items-center overflow-x-auto pb-1">
                        <label className="flex items-center gap-1.5 text-xs bg-green-800 px-3 py-1.5 rounded cursor-pointer border border-green-600 mr-1 whitespace-nowrap">
                            <input type="checkbox" checked={showRincian} onChange={e => setShowRincian(e.target.checked)} className="rounded" /> Tampil Rincian KRIS
                        </label>
                        <button onClick={() => setShowResetModal(true)} className="text-xs bg-red-600 hover:bg-red-700 px-3 py-1.5 rounded flex items-center gap-1 shadow whitespace-nowrap"><i className="fa-solid fa-rotate-left"></i> Kosongkan</button>
                        <button onClick={restoreLocalBackup} className="text-xs bg-gray-800 hover:bg-gray-900 px-3 py-1.5 rounded font-bold whitespace-nowrap">Pulihkan Cadangan</button>
                        
                        {spc.storageMode === 'firebase' ? (
                            <React.Fragment>
                                <button onClick={loadDraftFromCloud} disabled={isSyncing} className={`text-xs ${isSyncing ? 'bg-gray-400' : 'bg-indigo-600 hover:bg-indigo-500'} text-white font-bold px-3 py-1.5 rounded shadow flex items-center gap-1 whitespace-nowrap`}><i className={`fa-solid ${isSyncing ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-down'}`}></i> Tarik Draft</button>
                                <button onClick={saveDraftToCloud} disabled={isSyncing} className={`text-xs ${isSyncing ? 'bg-gray-400' : 'bg-indigo-600 hover:bg-indigo-500'} text-white font-bold px-3 py-1.5 rounded shadow flex items-center gap-1 whitespace-nowrap`}><i className={`fa-solid ${isSyncing ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`}></i> Simpan Draft</button>
                                <button onClick={syncToFirebase} disabled={isSyncing} className={`text-xs ${isSyncing ? 'bg-gray-400' : 'bg-orange-600 hover:bg-orange-500'} text-white font-bold px-3 py-1.5 rounded shadow flex items-center gap-1 whitespace-nowrap`}><i className={`fa-solid ${isSyncing ? 'fa-spinner fa-spin' : 'fa-box-archive'}`}></i> Arsip Laporan</button>
                            </React.Fragment>
                        ) : (
                            <React.Fragment>
                                <button onClick={syncToFirebase} disabled={isSyncing} className={`text-xs ${isSyncing ? 'bg-gray-400' : 'bg-orange-600 hover:bg-orange-500'} text-white font-bold px-3 py-1.5 rounded shadow flex items-center gap-1 whitespace-nowrap`}><i className={`fa-solid ${isSyncing ? 'fa-spinner fa-spin' : 'fa-box-archive'}`}></i> Arsipkan</button>
                                <button onClick={syncToSheet} disabled={isSyncing} className={`text-xs ${isSyncing ? 'bg-gray-400' : 'bg-blue-600 hover:bg-blue-500'} text-white font-bold px-3 py-1.5 rounded shadow flex items-center gap-1 whitespace-nowrap`}><i className={`fa-solid ${isSyncing ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`}></i> Save Sheet</button>
                            </React.Fragment>
                        )}
                        {activeTab !== 'kpi' && activeTab !== 'arsip' && (
                            <button onClick={() => { setShowWaPreview(prev => !prev); setIsFullscreenPreview(false); }} className={`text-xs ${showWaPreview ? 'bg-green-900' : 'bg-gray-800'} hover:bg-gray-900 text-white font-bold px-3 py-1.5 rounded shadow flex items-center gap-1 whitespace-nowrap`}>
                                <i className="fa-brands fa-whatsapp text-green-400"></i> {showWaPreview ? 'Sembunyikan WA' : 'Preview WA'}
                            </button>
                        )}
                        <button onClick={copyToClipboard} className="text-xs bg-white text-green-700 font-bold hover:bg-gray-100 px-4 py-1.5 rounded shadow flex items-center gap-1 whitespace-nowrap"><i className="fa-solid fa-copy"></i> Copy WA</button>
                    </div>
                </div>
            </header>

            {/* Main Container: Full width when viewing KPI Dashboard or Arsip Cloud, 2/3 + 1/3 split for input tabs */}
            <main className={`max-w-7xl mx-auto w-full flex-1 p-4 grid grid-cols-1 ${(activeTab === 'kpi' || activeTab === 'arsip' || !showWaPreview) ? 'lg:grid-cols-1' : 'lg:grid-cols-3'} gap-6`}>
                
                <div className={`${(activeTab === 'kpi' || activeTab === 'arsip' || !showWaPreview) ? 'col-span-1' : 'lg:col-span-2'} flex flex-col h-[calc(100vh-100px)]`}>
                    {/* Tabs Bar */}
                    <div className="flex bg-white rounded-t-lg shadow-sm overflow-x-auto border-b tab-scroll">
                        {[
                            { id: 'umum', label: 'IGD & Info', icon: 'fa-solid fa-clipboard-list' },
                            { id: 'ranap', label: 'Ranap', icon: 'fa-solid fa-bed' },
                            { id: 'khusus', label: 'Intensif', icon: 'fa-solid fa-heart-pulse' },
                            { id: 'teks', label: 'Narasi', icon: 'fa-solid fa-file-lines' },
                            { id: 'ringkasan', label: 'Ringkasan', icon: 'fa-solid fa-chart-pie' },
                            { id: 'tersedia', label: 'Tersedia', icon: 'fa-solid fa-bed-pulse' },
                            { id: 'kpi', label: 'Dashboard KPI', icon: 'fa-solid fa-chart-line' },
                            { id: 'arsip', label: 'Arsip Cloud', icon: 'fa-solid fa-box-archive' },
                            { id: 'config', label: 'Master', icon: 'fa-solid fa-gear' },
                            { id: 'akun', label: 'Akun', icon: 'fa-solid fa-users-gear' },
                            { id: 'cloud', label: 'Cloud Data', icon: 'fa-solid fa-cloud-arrow-up' }
                        ].filter(tab => currentUser.role === 'admin' || !['config', 'akun', 'cloud'].includes(tab.id)).map(tab => (
                            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                                className={`flex-1 min-w-[85px] py-3 px-2.5 text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap
                                ${activeTab === tab.id ? 'border-green-600 text-green-700 bg-green-50' : 'border-transparent text-gray-500 hover:bg-gray-50'}`}>
                                <i className={`${tab.icon} hidden sm:block`}></i> {tab.label}
                                {tab.id === 'arsip' && activeArchivePool.length > 0 && (
                                    <span className="bg-orange-100 text-orange-700 text-[10px] px-1.5 py-0.2 rounded-full font-bold">{activeArchivePool.length}</span>
                                )}
                            </button>
                        ))}
                    </div>

                    {/* Tab Body */}
                    <div className="bg-white p-4 rounded-b-lg shadow-sm flex-1 overflow-y-auto relative">
                        
                        {/* TAB 1: IGD & INFO */}
                        <div className={activeTab === 'umum' ? 'block' : 'hidden'}>
                            <div className="grid grid-cols-3 gap-4 mb-6">
                                <div><label htmlFor="report-date" className="text-xs text-gray-500 font-bold">Tgl Laporan</label><input id="report-date" type="date" value={u.tanggal} onChange={e=>hU('tanggal', e.target.value)} className="w-full p-2 border rounded text-sm bg-gray-50 font-bold"/></div>
                                <div><label htmlFor="report-shift" className="text-xs text-gray-500 font-bold">Shift</label><select id="report-shift" value={u.shift} onChange={e=>hU('shift', e.target.value)} className="w-full p-2 border rounded text-sm bg-gray-50 font-bold"><option>PAGI</option><option>SIANG</option><option>MALAM</option></select></div>
                                <div><label htmlFor="report-kpj" className="text-xs text-gray-500 font-bold">KPJ</label><input id="report-kpj" type="text" value={u.kpj} onChange={e=>hU('kpj', e.target.value)} className="w-full p-2 border rounded text-sm bg-gray-50 font-bold uppercase" placeholder="Nama KPJ..."/></div>
                            </div>

                            <SectionCard title="Rencana Masuk (Pemanggilan)" icon="fa-solid fa-phone-volume" totalVal={rencanaTotal}>
                                <div className="grid grid-cols-3 gap-2">
                                    <InputRow label="Bedah" value={u.rencanaBedah} onChange={e=>hU('rencanaBedah', e.target.value)} />
                                    <InputRow label="Cathlab" value={u.rencanaCathlab} onChange={e=>hU('rencanaCathlab', e.target.value)} />
                                    <InputRow label="ALL" value={u.rencanaAll} onChange={e=>hU('rencanaAll', e.target.value)} />
                                </div>
                            </SectionCard>

                            <SectionCard title="Kunjungan & Flow IGD" icon="fa-solid fa-truck-medical">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <InputRow label="Kunjungan Baru" value={u.igdKunjungan} onChange={e=>hU('igdKunjungan', e.target.value)} />
                                        <div className="flex justify-between items-center py-1.5 border-b border-gray-100 bg-blue-50 px-2 rounded">
                                            <label className="text-sm text-blue-900 font-bold">Total Dirawat (Auto)</label>
                                            <input type="text" readOnly value={igdDirawatTotal} className="w-16 p-1 text-center border border-blue-300 rounded bg-blue-100 font-bold text-blue-900" />
                                        </div>
                                        <div className="mt-4 p-2 bg-yellow-50 rounded border border-yellow-200">
                                            <label className="text-xs text-yellow-800 font-bold mb-2 block border-b border-yellow-200 pb-1">Kalkulator Pulang dari Ranap</label>
                                            <div className="flex justify-between mb-1 items-center">
                                                <span className="text-[11px] text-gray-600">Total Pulang Shift Sebelumnya</span>
                                                <input type="number" min="0" value={u.pulangSebelumnya} onChange={e=>hU('pulangSebelumnya', e.target.value)} className="w-14 p-1 border rounded text-xs text-center font-bold" />
                                            </div>
                                            <div className="flex justify-between mb-2 items-center">
                                                <span className="text-[11px] text-gray-600">Total Pulang Shift Saat Ini</span>
                                                <input type="number" min="0" value={u.pulangSekarang} onChange={e=>hU('pulangSekarang', e.target.value)} className="w-14 p-1 border rounded text-xs text-center font-bold" />
                                            </div>
                                            <div className="flex justify-between items-center bg-white p-1 rounded border">
                                                <span className="text-xs font-bold text-gray-700">Pasien Pulang (Shift Ini)</span>
                                                <span className="text-sm font-black text-red-600 px-2">{pasienPulangKalkulasi}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="space-y-2 bg-blue-50 p-2 rounded border border-blue-100">
                                        <div className="text-xs font-bold text-blue-800 mb-1">Rincian Sumber Rawat:</div>
                                        <InputRow label="Dr. IGD" value={u.igdDariIgd} onChange={e=>hU('igdDariIgd', e.target.value)} />
                                        <InputRow label="Dr. Neonatal" value={u.igdDariNeo} onChange={e=>hU('igdDariNeo', e.target.value)} />
                                        <InputRow label="Dr. Poli / Panggil" value={u.igdDariPoli} onChange={e=>hU('igdDariPoli', e.target.value)} />
                                    </div>
                                </div>
                            </SectionCard>

                            <SectionCard title="Waiting List (WL) IGD NS" icon="fa-solid fa-list-ol" totalVal={totalWlExcludeObs}>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <InputWlRow label="Laki-laki" valNum={u.wlLaki} onNumChange={e=>hU('wlLaki', e.target.value)} valTxt={u.wlLakiKet} onTxtChange={e=>hU('wlLakiKet', e.target.value)} />
                                        <InputWlRow label="Perempuan" valNum={u.wlPerempuan} onNumChange={e=>hU('wlPerempuan', e.target.value)} valTxt={u.wlPerempuanKet} onTxtChange={e=>hU('wlPerempuanKet', e.target.value)} />
                                        <InputWlRow label="Anak" valNum={u.wlAnak} onNumChange={e=>hU('wlAnak', e.target.value)} valTxt={u.wlAnakKet} onTxtChange={e=>hU('wlAnakKet', e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <InputWlRow label="HCU/ICU/HCCU" valNum={u.wlHcu} onNumChange={e=>hU('wlHcu', e.target.value)} valTxt={u.wlHcuKet} onTxtChange={e=>hU('wlHcuKet', e.target.value)} />
                                        <InputWlRow label="Isolasi" valNum={u.wlIso} onNumChange={e=>hU('wlIso', e.target.value)} showTxt={false} />
                                        <InputWlRow label="Observasi IGD" valNum={u.wlObs} onNumChange={e=>hU('wlObs', e.target.value)} showTxt={false} />
                                        <div className="text-[10px] text-right text-gray-400 mt-1">*Observasi IGD tidak dihitung ke Total WL.</div>
                                    </div>
                                </div>
                                <div className="mt-3"><label className="text-xs font-bold">Catatan Khusus WL:</label><textarea value={txt.wlNotes} onChange={e=>hTxt('wlNotes',e.target.value)} rows="2" className="w-full p-2 border rounded mt-1 text-sm bg-yellow-50"></textarea></div>
                            </SectionCard>
                        </div>

                        {/* TAB 2: RANAP */}
                        <div className={activeTab === 'ranap' ? 'block' : 'hidden'}>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {units.filter(u => u.cat === 'ranap').map(unit => (
                                    <SectionCard key={unit.id} title={`${unit.name} (Isi: ${gU(unit.id).occ}/${gU(unit.id).cap})`} borValue={gU(unit.id).bor}>
                                        {unit.beds.map((bed, bIdx) => (
                                            <InputRow key={bIdx} label={bed.class} cap={bed.cap} value={bed.occ} onChange={e => handleBedOccChange(unit.id, bed.class, e.target.value)} readOnly={(unit.id==='r1' || unit.id==='r2') && bed.class.startsWith('VIP')} />
                                        ))}
                                        {(unit.id === 'r1' || unit.id === 'r2' || unit.id === 'keb') && (
                                            <div className="mt-2 pt-2 border-t"><InputRow label="Rawat Gabung (RG)" value={spc.rg[unit.id]} onChange={e => handleSpcChange('rg', unit.id, e.target.value)} /></div>
                                        )}
                                        {(unit.id === 'r1' || unit.id === 'r2') && unit.beds.filter(b => b.class.startsWith('VIP')).map(bed => (
                                            <div key={'det'+bed.class} className="bg-gray-50 p-2 rounded mb-2 border mt-2">
                                                <div className="flex justify-between items-center mb-1">
                                                    <div className="font-bold text-xs text-gray-700">{bed.class} Rincian:</div>
                                                    <div className="text-[10px] bg-green-100 text-green-800 px-1 rounded border border-green-200">Auto Sum Aktif</div>
                                                </div>
                                                <div className="grid grid-cols-3 gap-2">
                                                    {['umum', 'kon', 'bpjs'].map(k => (
                                                        <div key={k}><label className="text-[10px] text-gray-500 uppercase block text-center mb-1">{k}</label><input type="number" min="0" value={spc.raudhah_details[unit.id]?.[bed.class]?.[k] || 0} onChange={e => handleRaudhahChange(unit.id, bed.class, k, e.target.value)} className="w-full p-1 border rounded text-center text-xs font-bold" /></div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                        {(unit.id === 'ns2' || unit.id === 'ns3') && (
                                            <div className="mt-2 pt-2 border-t">
                                                <InputRow label="Kontraktor/Umum" value={spc[`${unit.id}_kon`]} onChange={e => handleSpcChange(`${unit.id}_kon`, null, e.target.value)} />
                                                <div className="text-[10px] text-gray-500 italic text-right mt-1">*Penambahan langsung ke total isi ruangan.</div>
                                            </div>
                                        )}
                                    </SectionCard>
                                ))}
                            </div>
                        </div>

                        {/* TAB 3: INTENSIF */}
                        <div className={activeTab === 'khusus' ? 'block' : 'hidden'}>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {units.filter(u => u.cat === 'khusus').map(unit => {
                                    const totalOccU = unit.beds.reduce((s,b)=>s+b.occ,0) + (unit.id==='id'?hdNonIcu:0);
                                    const totalCapU = unit.beds.reduce((s,b)=>s+b.cap,0) + (unit.id==='id'?parseInt(spc.hd_cap)||0:0);
                                    const borU = calcBor(totalOccU, totalCapU);
                                    return (
                                    <SectionCard key={unit.id} title={`${unit.name} (Isi: ${totalOccU}/${totalCapU})`} borValue={borU}>
                                        {unit.beds.map((bed, bIdx) => (
                                            <InputRow key={bIdx} label={bed.class} cap={bed.cap} value={bed.occ} onChange={e => handleBedOccChange(unit.id, bed.class, e.target.value)} />
                                        ))}
                                        {unit.id === 'ia' && (
                                            <div className="mt-2 space-y-1 border-t pt-2">
                                                <InputRow label="NICU WL" value={spc.nicu_wl} onChange={e => handleSpcChange('nicu_wl', null, e.target.value)} />
                                                <InputRow label="NICU Terventilator" value={spc.nicu_vent} onChange={e => handleSpcChange('nicu_vent', null, e.target.value)} />
                                                <InputRow label="PICU WL" value={spc.picu_wl} onChange={e => handleSpcChange('picu_wl', null, e.target.value)} />
                                                <InputRow label="PICU Terventilator" value={spc.picu_vent} onChange={e => handleSpcChange('picu_vent', null, e.target.value)} />
                                                <InputRow label="HCU Anak WL" value={spc.hcu_anak_wl} onChange={e => handleSpcChange('hcu_anak_wl', null, e.target.value)} />
                                            </div>
                                        )}
                                        {unit.id === 'id' && (
                                            <div className="mt-2 space-y-1 border-t pt-2">
                                                <InputRow label="ICU WL" value={spc.icu_wl} onChange={e => handleSpcChange('icu_wl', null, e.target.value)} />
                                                <div className="border border-blue-200 rounded p-2 my-2 bg-blue-50">
                                                    <div className="font-bold text-xs mb-2 text-blue-800 border-b border-blue-200 pb-1 flex justify-between"><span>Bed HD (Non-ICU)</span><span>Cap: {spc.hd_cap}</span></div>
                                                    <InputRow label="Terisi (Non-Status ICU)" value={spc.hd_non_icu} onChange={e => handleSpcChange('hd_non_icu', null, e.target.value)} />
                                                    <InputRow label="Terisi (Status ICU)" value={spc.hd_icu} onChange={e => handleSpcChange('hd_icu', null, e.target.value)} />
                                                </div>
                                                <InputRow label="Ventilator Lt.2" value={spc.vent_lt2} onChange={e => handleSpcChange('vent_lt2', null, e.target.value)} />
                                                <InputRow label="Ventilator Lt.3" value={spc.vent_lt3} onChange={e => handleSpcChange('vent_lt3', null, e.target.value)} />
                                            </div>
                                        )}
                                        {unit.id === 'iccu' && (
                                            <div className="mt-2 space-y-1 border-t pt-2">
                                                <InputRow label="HCCU WL" value={spc.hccu_wl} onChange={e => handleSpcChange('hccu_wl', null, e.target.value)} />
                                                <InputRow label="ICCU WL" value={spc.iccu_wl} onChange={e => handleSpcChange('iccu_wl', null, e.target.value)} />
                                                <InputRow label="Terventilator" value={spc.iccu_vent} onChange={e => handleSpcChange('iccu_vent', null, e.target.value)} />
                                                <InputRow label="Angiografi ODS" value={spc.angio} onChange={e => handleSpcChange('angio', null, e.target.value)} />
                                            </div>
                                        )}
                                        {unit.id === 'hcu' && (
                                            <div className="mt-2 space-y-1 border-t pt-2">
                                                <InputRow label="ICU ISO Vent" value={spc.icu_iso_vent} onChange={e => handleSpcChange('icu_iso_vent', null, e.target.value)} />
                                            </div>
                                        )}
                                    </SectionCard>
                                )})}
                            </div>
                        </div>

                        {/* TAB 4: NARASI */}
                        <div className={activeTab === 'teks' ? 'block' : 'hidden'}>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-4">
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1">Resusitasi & Monitor IGD NS</label><textarea value={txt.resusitasi} onChange={e=>hTxt('resusitasi', e.target.value)} rows="3" className="w-full p-2 border rounded text-sm"/></div>
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1">Rujuk dr IGD (Kls 1)</label><textarea value={txt.rujukIgd1} onChange={e=>hTxt('rujukIgd1', e.target.value)} rows="2" className="w-full p-2 border rounded text-sm"/></div>
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1">Rujuk dr IGD (Kls 2)</label><textarea value={txt.rujukIgd2} onChange={e=>hTxt('rujukIgd2', e.target.value)} rows="2" className="w-full p-2 border rounded text-sm"/></div>
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1">Rujuk dr IGD (Kls 3)</label><textarea value={txt.rujukIgd3} onChange={e=>hTxt('rujukIgd3', e.target.value)} rows="2" className="w-full p-2 border rounded text-sm"/></div>
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1">Rujuk dr Ranap</label><textarea value={txt.rujukRanap} onChange={e=>hTxt('rujukRanap', e.target.value)} rows="4" className="w-full p-2 border rounded text-sm"/></div>
                                </div>
                                <div className="space-y-4">
                                    <div className="bg-gray-50 p-3 rounded border">
                                        <h3 className="font-bold mb-2 text-sm text-gray-700 border-b pb-1">Tindakan HD di ICU (Rincian)</h3>
                                        <label className="block text-xs font-bold mt-2">Ps. IGD</label><textarea value={txt.hdIgd} onChange={e=>hTxt('hdIgd', e.target.value)} rows="2" className="w-full p-1 border rounded text-xs"/>
                                        <label className="block text-xs font-bold mt-2">Ps. Ranap</label><textarea value={txt.hdRanap} onChange={e=>hTxt('hdRanap', e.target.value)} rows="2" className="w-full p-1 border rounded text-xs"/>
                                        <label className="block text-xs font-bold mt-2">Ps. ICU</label><textarea value={txt.hdIcu} onChange={e=>hTxt('hdIcu', e.target.value)} rows="2" className="w-full p-1 border rounded text-xs"/>
                                    </div>
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1">Ps. Observasi di Ranap</label><textarea value={txt.obsRanap} onChange={e=>hTxt('obsRanap', e.target.value)} rows="4" className="w-full p-2 border rounded text-sm"/></div>
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1">Meninggal Dunia</label><textarea value={txt.meninggal} onChange={e=>hTxt('meninggal', e.target.value)} rows="4" className="w-full p-2 border rounded text-sm"/></div>
                                    <div className="bg-blue-50 p-3 rounded border border-blue-100">
                                        <h3 className="font-bold mb-2 text-sm text-blue-800 border-b border-blue-200 pb-1">Ketenagaan (Dinamis)</h3>
                                        <div className="mt-2 mb-3">
                                            <select value={txt.lblKet1} onChange={e=>hTxt('lblKet1', e.target.value)} className="w-full p-1 text-xs font-bold text-blue-900 bg-white border border-blue-300 rounded focus:outline-none mb-1 cursor-pointer">{kOptions.map(o => <option key={o}>{o}</option>)}</select>
                                            {txt.lblKet1 !== '#kosong#' && <textarea value={txt.ketenagaanPagi} onChange={e=>hTxt('ketenagaanPagi', e.target.value)} rows="2" className="w-full p-1 border border-blue-200 rounded text-xs"/>}
                                        </div>
                                        <div className="mb-3">
                                            <select value={txt.lblKet2} onChange={e=>hTxt('lblKet2', e.target.value)} className="w-full p-1 text-xs font-bold text-blue-900 bg-white border border-blue-300 rounded focus:outline-none mb-1 cursor-pointer">{kOptions.map(o => <option key={o}>{o}</option>)}</select>
                                            {txt.lblKet2 !== '#kosong#' && <textarea value={txt.ketenagaanSiang} onChange={e=>hTxt('ketenagaanSiang', e.target.value)} rows="2" className="w-full p-1 border border-blue-200 rounded text-xs"/>}
                                        </div>
                                        <div>
                                            <select value={txt.lblKet3} onChange={e=>hTxt('lblKet3', e.target.value)} className="w-full p-1 text-xs font-bold text-blue-900 bg-white border border-blue-300 rounded focus:outline-none mb-1 cursor-pointer">{kOptions.map(o => <option key={o}>{o}</option>)}</select>
                                            {txt.lblKet3 !== '#kosong#' && <textarea value={txt.ketenagaanMalam} onChange={e=>hTxt('ketenagaanMalam', e.target.value)} rows="2" className="w-full p-1 border border-blue-200 rounded text-xs"/>}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="flex justify-between items-center mb-1">
                                            <label className="block text-sm font-bold text-gray-700">Pelayanan (Khusus / Lainnya)</label>
                                            <button onClick={() => setIsPelayananExpanded(true)} className="text-xs bg-blue-100 text-blue-700 hover:bg-blue-200 px-2 py-1 rounded font-semibold flex items-center gap-1 border border-blue-200 transition">
                                                <i className="fa-solid fa-expand"></i> Layar Penuh
                                            </button>
                                        </div>
                                        <textarea value={txt.pelayanan} onChange={e=>hTxt('pelayanan', e.target.value)} rows="3" className="w-full p-2 border rounded text-sm"/>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* TAB 5: RINGKASAN REAL-TIME */}
                        <div className={activeTab === 'ringkasan' ? 'block' : 'hidden'}>
                            <div className="flex items-center gap-3 mb-5 p-3 bg-white border border-gray-200 rounded-lg shadow-sm">
                                <div className="relative w-12 h-12 bg-white border rounded-lg flex items-center justify-center overflow-hidden shrink-0">
                                    <i className="fa-solid fa-hospital text-xl text-green-700"></i>
                                    {getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload) && <img src={getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload)} alt="Logo rumah sakit" className="absolute inset-0 w-full h-full object-contain bg-white" onError={e => { e.currentTarget.style.display = 'none'; }} />}
                                </div>
                                <div><h2 className="font-extrabold text-gray-800">{spc.hospitalFullName || 'Rumah Sakit Al-Islam'}</h2><p className="text-xs text-gray-500">Ringkasan Laporan MOD Real-Time</p></div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                                <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center justify-between shadow-inner">
                                    <div><h3 className="text-green-800 font-bold text-base mb-1">BOR RS Total</h3><p className="text-xs text-green-700">Pasien Inap: {totalOcc} dari {totalCap} Bed</p></div>
                                    <div className={`text-3xl font-black bg-white px-4 py-2 rounded-lg shadow-sm border ${getBorColor(borRs)}`}>{borRs}%</div>
                                </div>
                                <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between shadow-inner">
                                    <div><h3 className="text-blue-800 font-bold text-base mb-1">BOR RS + Panggil</h3><p className="text-xs text-blue-700">Total Inap + Rencana: {totalOcc + rencanaTotal} Bed</p></div>
                                    <div className={`text-3xl font-black bg-white px-4 py-2 rounded-lg shadow-sm border ${getBorColor(borPemanggilan)}`}>{borPemanggilan}%</div>
                                </div>
                            </div>
                            
                            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 shadow-sm mb-6">
                                <h3 className="font-bold text-orange-800 mb-3 flex items-center gap-2 border-b border-orange-200 pb-2"><i className="fa-solid fa-truck-medical"></i> Info IGD & Antrian (WL)</h3>
                                <div className="grid grid-cols-3 gap-4 mb-4">
                                    <div className="bg-white p-3 rounded shadow-sm text-center border border-orange-100"><div className="text-xs text-gray-500 font-bold">Kunjungan Baru</div><div className="text-xl font-black text-orange-600">{u.igdKunjungan}</div></div>
                                    <div className="bg-white p-3 rounded shadow-sm text-center border border-orange-100"><div className="text-xs text-gray-500 font-bold">Total Dirawat</div><div className="text-xl font-black text-orange-600">{igdDirawatTotal}</div></div>
                                    <div className="bg-white p-3 rounded shadow-sm text-center border border-red-200"><div className="text-xs text-gray-500 font-bold">Total WL</div><div className="text-xl font-black text-red-600">{totalWlExcludeObs}</div></div>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-sm border-t border-orange-200 pt-3">
                                    <div className="bg-white p-2 rounded text-center"><div className="text-[10px] text-gray-500 font-bold">Laki-laki</div><div className="font-bold text-gray-800">{u.wlLaki}</div></div>
                                    <div className="bg-white p-2 rounded text-center"><div className="text-[10px] text-gray-500 font-bold">Perempuan</div><div className="font-bold text-gray-800">{u.wlPerempuan}</div></div>
                                    <div className="bg-white p-2 rounded text-center"><div className="text-[10px] text-gray-500 font-bold">Anak</div><div className="font-bold text-gray-800">{u.wlAnak}</div></div>
                                    <div className="bg-white p-2 rounded text-center"><div className="text-[10px] text-gray-500 font-bold">HCU/ICU</div><div className="font-bold text-gray-800">{u.wlHcu}</div></div>
                                    <div className="bg-white p-2 rounded text-center"><div className="text-[10px] text-gray-500 font-bold">Isolasi</div><div className="font-bold text-gray-800">{u.wlIso}</div></div>
                                    <div className="bg-white p-2 rounded text-center opacity-75"><div className="text-[10px] text-gray-500 font-bold">Obs IGD</div><div className="font-bold text-gray-800">{u.wlObs}</div></div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-white border rounded-lg p-4 shadow-sm">
                                    <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2 border-b pb-2"><i className="fa-solid fa-chart-bar text-blue-500"></i> Kelas Utama & KRIS</h3>
                                    <ProgressBar label="Kelas 3 (Total)" isi={kls3Combined.occ} cap={kls3Combined.cap} />
                                    <ProgressBar label="Kelas 2 (Total)" isi={kls2Combined.occ} cap={kls2Combined.cap} />
                                    <ProgressBar label="Kelas 1 (Total)" isi={kls1Combined.occ} cap={kls1Combined.cap} />
                                    <ProgressBar label="VIP Utama" isi={vipUtamaAgg.occ} cap={vipUtamaAgg.cap} />
                                    <ProgressBar label="VIP A, B, C" isi={vipAbcAgg.occ} cap={vipAbcAgg.cap} />
                                </div>
                                <div className="bg-white border rounded-lg p-4 shadow-sm">
                                    <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2 border-b pb-2"><i className="fa-solid fa-heart-pulse text-red-500"></i> Unit Khusus</h3>
                                    <ProgressBar label="ICU & Bed HD" isi={icuTotalOcc} cap={icuTotalCap} />
                                    <ProgressBar label="HCU (Dewasa & Isolasi)" isi={hcuCombined.occ} cap={hcuCombined.cap} />
                                    <ProgressBar label="ICU Isolasi" isi={icuIsoAgg.occ} cap={icuIsoAgg.cap} />
                                    <ProgressBar label="NICU" isi={nicuAgg.occ} cap={nicuAgg.cap} />
                                    <ProgressBar label="PICU & HCU Anak" isi={picuHcuAnakOcc} cap={picuHcuAnakCap} />
                                </div>
                            </div>
                        </div>

                        {/* TAB 6: TERSEDIA */}
                        <div className={activeTab === 'tersedia' ? 'block' : 'hidden'}>
                            <div className="mb-4 bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3">
                                <i className="fa-solid fa-circle-info text-blue-600 mt-0.5"></i>
                                <div>
                                    <h3 className="font-bold text-sm text-blue-800 mb-1">Pemetaan Tempat Tidur Kosong</h3>
                                    <p className="text-xs text-blue-700 leading-relaxed">Halaman ini otomatis menampilkan lokasi ruangan yang masih memiliki sisa Tempat Tidur (TT) kosong. Khusus untuk Kelas <strong>VIP A, VIP B, dan VIP C</strong>, status akan tetap ditampilkan untuk memberi tahu ketersediaannya meskipun sedang penuh.</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {getAvailabilityData().map(cat => (
                                    <div key={cat.id} className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
                                        <div className="bg-gray-50 border-b border-gray-200 px-4 py-3 font-bold text-gray-800 flex items-center gap-2"><i className={`${cat.icon} text-indigo-600`}></i> {cat.label}</div>
                                        <div className="p-4 flex-1 bg-white">
                                            {cat.classesData.length === 0 ? (
                                                <div className="h-full flex flex-col items-center justify-center text-center p-6 bg-red-50 rounded-lg border border-red-100 border-dashed">
                                                    <i className="fa-solid fa-ban text-3xl text-red-300 mb-2"></i><span className="text-sm font-bold text-red-800">Kapasitas Penuh</span><span className="text-xs text-red-600">Tidak ada TT kosong di kategori ini.</span>
                                                </div>
                                            ) : (
                                                <div className="space-y-4">
                                                    {cat.classesData.map((cls, idx) => {
                                                        const isFull = cls.totalAvail === 0;
                                                        return (
                                                            <div key={idx} className={`border rounded-lg p-3 shadow-sm relative overflow-hidden ${isFull ? 'bg-red-50/40 border-red-200' : 'bg-indigo-50/30 border-gray-100'}`}>
                                                                <div className={`absolute left-0 top-0 bottom-0 w-1 ${isFull ? 'bg-red-500' : 'bg-indigo-400'}`}></div>
                                                                <div className={`flex justify-between items-center mb-2 border-b pb-2 pl-2 ${isFull ? 'border-red-100' : 'border-indigo-100'}`}>
                                                                    <span className={`font-extrabold text-sm ${isFull ? 'text-red-800' : 'text-gray-800'}`}>{cls.className}</span>
                                                                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold border shadow-sm ${isFull ? 'bg-red-100 text-red-700 border-red-200' : 'bg-green-100 text-green-800 border-green-200'}`}>
                                                                        {isFull ? 'Status: PENUH' : `Total Sisa: ${cls.totalAvail}`}
                                                                    </span>
                                                                </div>
                                                                <div className="flex flex-wrap gap-2 pl-2 mt-2">
                                                                    {isFull ? (
                                                                        <span className="text-xs text-red-600 bg-white border border-red-100 px-3 py-1.5 rounded-md flex items-center gap-2 shadow-sm font-medium"><i className="fa-solid fa-triangle-exclamation"></i> Semua kamar {cls.className} saat ini sedang terisi.</span>
                                                                    ) : (
                                                                        cls.availableRooms.map((rm, rIdx) => (
                                                                            <span key={rIdx} className="bg-white text-gray-700 text-xs px-2.5 py-1.5 rounded shadow-sm border border-gray-200 flex items-center gap-1.5"><i className="fa-solid fa-location-dot text-indigo-400"></i> {rm.name} <strong className="text-indigo-700 bg-indigo-100 px-1.5 rounded">{rm.qty}</strong></span>
                                                                        ))
                                                                    )}
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* TAB 7: DASHBOARD KPI (NEW!) */}
                        <div className={activeTab === 'kpi' ? 'block space-y-6' : 'hidden'}>
                            {/* Top KPI Banner & Controls */}
                            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-900 text-white rounded-xl p-5 shadow-md">
                                <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-white/15 pb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="relative w-12 h-12 rounded-lg bg-white flex items-center justify-center overflow-hidden shrink-0">
                                            <i className="fa-solid fa-hospital text-xl text-emerald-700"></i>
                                            {getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload) && <img src={getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload)} alt="Logo rumah sakit" className="absolute inset-0 w-full h-full object-contain bg-white" onError={e => { e.currentTarget.style.display = 'none'; }} />}
                                        </div>
                                        <div>
                                        <div className="flex items-center gap-2">
                                            <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">ANALITIK KPI {spc.hospitalShortName || 'RSAI'}</span>
                                            {demoArchives.length > 0 && (
                                                <span className="bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">Termasuk Data Simulasi</span>
                                            )}
                                        </div>
                                        <h2 className="text-xl font-extrabold mt-1">Dashboard Indikator Kinerja (BOR, Ruangan, Kelas & IGD)</h2>
                                        <p className="text-xs text-slate-300 mt-0.5">{spc.hospitalFullName || 'Rumah Sakit Al-Islam'} &bull; Periode Aktif: <strong className="text-white">{getPeriodTitleLabel()}</strong> &bull; Total Sampel: <strong className="text-emerald-300">{kpiSummary.count} Laporan Shift</strong></p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button onClick={() => fetchCloudArchives(false)} disabled={isFetchingArchives} className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3.5 py-2 rounded-lg shadow flex items-center gap-1.5 transition">
                                            <i className={`fa-solid ${isFetchingArchives ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-down'}`}></i> Sync Arsip Cloud
                                        </button>
                                        {demoArchives.length === 0 ? (
                                            <button onClick={generateDemoKpiData} className="bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition">
                                                <i className="fa-solid fa-wand-magic-sparkles text-amber-300"></i> Simulasi 1 Tahun
                                            </button>
                                        ) : (
                                            <button onClick={() => { setDemoArchives([]); showNotification("Data simulasi dihapus."); }} className="bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-400/30 text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition">
                                                <i className="fa-solid fa-trash"></i> Hapus Simulasi
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Period & Shift Filter Bar */}
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-4 items-end">
                                    {/* Mode Waktu */}
                                    <div className="md:col-span-5">
                                        <label className="block text-[11px] text-slate-300 font-bold mb-1 uppercase tracking-wider">Rentang Waktu BOR</label>
                                        <div className="grid grid-cols-4 bg-slate-950/60 p-1 rounded-lg border border-white/10">
                                            {[
                                                { id: 'bulanan', label: 'Sebulan' },
                                                { id: 'triwulan', label: 'Triwulan' },
                                                { id: 'semester', label: 'Semester' },
                                                { id: 'tahunan', label: 'Tahunan' }
                                            ].map(m => (
                                                <button key={m.id} onClick={() => setKpiPeriodMode(m.id)}
                                                    className={`py-1.5 text-xs font-bold rounded-md transition ${kpiPeriodMode === m.id ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-300 hover:text-white'}`}>
                                                    {m.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Tahun */}
                                    <div className="md:col-span-2">
                                        <label className="block text-[11px] text-slate-300 font-bold mb-1 uppercase tracking-wider">Tahun</label>
                                        <select value={kpiYear} onChange={e => setKpiYear(parseInt(e.target.value, 10))} className="w-full bg-slate-800 border border-slate-600 text-white text-xs font-bold rounded-lg p-2 focus:outline-none">
                                            {availableArchiveYears.map(y => <option key={y} value={y}>{y}</option>)}
                                        </select>
                                    </div>

                                    {/* Dynamic Sub-Period Selector */}
                                    {kpiPeriodMode === 'bulanan' && (
                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] text-slate-300 font-bold mb-1 uppercase tracking-wider">Pilih Bulan</label>
                                            <select value={kpiMonth} onChange={e => setKpiMonth(parseInt(e.target.value, 10))} className="w-full bg-slate-800 border border-slate-600 text-white text-xs font-bold rounded-lg p-2 focus:outline-none">
                                                {MONTH_NAMES.map((mn, idx) => <option key={idx} value={idx + 1}>{mn}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    {kpiPeriodMode === 'triwulan' && (
                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] text-slate-300 font-bold mb-1 uppercase tracking-wider">Pilih Triwulan</label>
                                            <select value={kpiQuarter} onChange={e => setKpiQuarter(parseInt(e.target.value, 10))} className="w-full bg-slate-800 border border-slate-600 text-white text-xs font-bold rounded-lg p-2 focus:outline-none">
                                                <option value={1}>Triwulan I (Jan - Mar)</option>
                                                <option value={2}>Triwulan II (Apr - Jun)</option>
                                                <option value={3}>Triwulan III (Jul - Sep)</option>
                                                <option value={4}>Triwulan IV (Okt - Des)</option>
                                            </select>
                                        </div>
                                    )}
                                    {kpiPeriodMode === 'semester' && (
                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] text-slate-300 font-bold mb-1 uppercase tracking-wider">Pilih Semester</label>
                                            <select value={kpiSemester} onChange={e => setKpiSemester(parseInt(e.target.value, 10))} className="w-full bg-slate-800 border border-slate-600 text-white text-xs font-bold rounded-lg p-2 focus:outline-none">
                                                <option value={1}>Semester I (Jan - Jun)</option>
                                                <option value={2}>Semester II (Jul - Des)</option>
                                            </select>
                                        </div>
                                    )}
                                    {kpiPeriodMode === 'tahunan' && (
                                        <div className="md:col-span-3">
                                            <label className="block text-[11px] text-slate-300 font-bold mb-1 uppercase tracking-wider">Cakupan</label>
                                            <div className="bg-slate-800/80 border border-slate-700 text-slate-300 text-xs font-semibold rounded-lg p-2">12 Bulan Penuh (Jan - Des)</div>
                                        </div>
                                    )}

                                    {/* Shift Filter */}
                                    <div className="md:col-span-2">
                                        <label className="block text-[11px] text-slate-300 font-bold mb-1 uppercase tracking-wider">Filter Shift</label>
                                        <select value={kpiShiftFilter} onChange={e => setKpiShiftFilter(e.target.value)} className="w-full bg-slate-800 border border-slate-600 text-white text-xs font-bold rounded-lg p-2 focus:outline-none">
                                            <option value="ALL">Semua Shift</option>
                                            <option value="PAGI">Dinas PAGI</option>
                                            <option value="SIANG">Dinas SIANG</option>
                                            <option value="MALAM">Dinas MALAM</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            {/* Empty State if no archive records match */}
                            {kpiSummary.count === 0 ? (
                                <div className="bg-gray-50 border-2 border-dashed border-gray-300 rounded-xl p-10 text-center">
                                    <i className="fa-solid fa-chart-area text-5xl text-gray-300 mb-3"></i>
                                    <h3 className="text-lg font-bold text-gray-700">Belum Ada Data Arsip pada Periode {getPeriodTitleLabel()}</h3>
                                    <p className="text-xs text-gray-500 max-w-md mx-auto mt-1 mb-5">
                                        Pastikan Anda sudah menekan tombol <strong>"Arsip Laporan"</strong> saat selesai menginput laporan harian, atau tarik data dari Cloud Firebase, atau gunakan mode simulasi untuk melihat tampilan grafik KPI.
                                    </p>
                                    <div className="flex flex-wrap justify-center gap-3">
                                        <button onClick={() => fetchCloudArchives(false)} className="bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
                                            <i className="fa-solid fa-cloud-arrow-down"></i> Tarik Data dari Cloud
                                        </button>
                                        <button onClick={generateDemoKpiData} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-lg shadow flex items-center gap-2">
                                            <i className="fa-solid fa-wand-magic-sparkles"></i> Muat Data Simulasi 1 Tahun
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <React.Fragment>
                                    {/* Top 4 KPI Summary Cards */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm relative overflow-hidden">
                                            <div className={`absolute top-0 left-0 right-0 h-1 ${kpiSummary.avgBor >= 85 ? 'bg-red-500' : kpiSummary.avgBor >= 60 ? 'bg-emerald-500' : 'bg-amber-500'}`}></div>
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <div className="text-xs font-bold text-gray-500 uppercase">Rata-Rata BOR RS</div>
                                                    <div className={`text-3xl font-black mt-1 ${kpiSummary.avgBor >= 85 ? 'text-red-600' : kpiSummary.avgBor >= 60 ? 'text-emerald-600' : 'text-amber-600'}`}>{kpiSummary.avgBor}%</div>
                                                </div>
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${kpiSummary.avgBor >= 85 ? 'bg-red-100 text-red-700' : kpiSummary.avgBor >= 60 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                                    {kpiSummary.avgBor >= 85 ? 'Over-Capacity (>85%)' : kpiSummary.avgBor >= 60 ? 'Ideal (60-85%)' : 'Rendah (<60%)'}
                                                </span>
                                            </div>
                                            <div className="mt-3 pt-2 border-t border-gray-100 flex justify-between text-[11px] text-gray-600">
                                                <span>Min: <strong>{kpiSummary.minBor}%</strong></span>
                                                <span>Max: <strong>{kpiSummary.maxBor}%</strong></span>
                                                <span>Avg Isi: <strong>{kpiSummary.avgOcc}/{kpiSummary.avgCap}</strong></span>
                                            </div>
                                        </div>

                                        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm relative overflow-hidden">
                                            <div className="absolute top-0 left-0 right-0 h-1 bg-blue-500"></div>
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <div className="text-xs font-bold text-gray-500 uppercase">BOR + Pemanggilan</div>
                                                    <div className="text-3xl font-black text-blue-700 mt-1">{kpiSummary.avgBorPanggil}%</div>
                                                </div>
                                                <div className="bg-blue-50 text-blue-600 p-2 rounded-lg"><i className="fa-solid fa-bed"></i></div>
                                            </div>
                                            <div className="mt-3 pt-2 border-t border-gray-100 flex justify-between text-[11px] text-gray-600">
                                                <span>Selisih Panggil: <strong>+{(kpiSummary.avgBorPanggil - kpiSummary.avgBor).toFixed(2)}%</strong></span>
                                                <span>Avg Vent: <strong>{kpiSummary.avgVent} psn</strong></span>
                                            </div>
                                        </div>

                                        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm relative overflow-hidden">
                                            <div className="absolute top-0 left-0 right-0 h-1 bg-orange-500"></div>
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <div className="text-xs font-bold text-gray-500 uppercase">Total Kunjungan IGD</div>
                                                    <div className="text-3xl font-black text-orange-600 mt-1">{kpiSummary.totalIgd.toLocaleString('id-ID')}</div>
                                                </div>
                                                <div className="bg-orange-50 text-orange-600 p-2 rounded-lg"><i className="fa-solid fa-truck-medical"></i></div>
                                            </div>
                                            <div className="mt-3 pt-2 border-t border-gray-100 flex justify-between text-[11px] text-gray-600">
                                                <span>Avg/Shift: <strong>{kpiSummary.avgIgd}</strong></span>
                                                <span>Dirawat: <strong>{kpiSummary.totalDirawat} ({kpiSummary.admissionRate}%)</strong></span>
                                            </div>
                                        </div>

                                        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm relative overflow-hidden">
                                            <div className="absolute top-0 left-0 right-0 h-1 bg-purple-500"></div>
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <div className="text-xs font-bold text-gray-500 uppercase">Avg Waiting List IGD</div>
                                                    <div className="text-3xl font-black text-purple-700 mt-1">{kpiSummary.avgWl} <span className="text-sm font-semibold text-gray-400">psn/shift</span></div>
                                                </div>
                                                <div className="bg-purple-50 text-purple-600 p-2 rounded-lg"><i className="fa-solid fa-clock-rotate-left"></i></div>
                                            </div>
                                            <div className="mt-3 pt-2 border-t border-gray-100 flex justify-between text-[11px] text-gray-600">
                                                <span>Peak WL: <strong>{kpiSummary.maxWl} psn</strong></span>
                                                <span>Avg Obs IGD: <strong>{kpiSummary.avgWlObs} psn</strong></span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Sub-Navigation Pills for KPI Sections */}
                                    <div className="flex flex-wrap gap-2 bg-gray-100 p-1.5 rounded-xl border border-gray-200">
                                        {[
                                            { id: 'all', label: 'Semua Visualisasi KPI', icon: 'fa-solid fa-border-all' },
                                            { id: 'waktu', label: 'Tren BOR Menurut Waktu', icon: 'fa-solid fa-chart-column' },
                                            { id: 'ruangan', label: 'Dashboard Per Ruangan (16 Unit)', icon: 'fa-solid fa-hospital' },
                                            { id: 'kelas', label: 'Dashboard Per Kelas & KRIS', icon: 'fa-solid fa-layer-group' },
                                            { id: 'igd', label: 'Dashboard Data IGD & WL', icon: 'fa-solid fa-truck-medical' }
                                        ].map(sec => (
                                            <button key={sec.id} onClick={() => setKpiSubSection(sec.id)}
                                                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${kpiSubSection === sec.id ? 'bg-white text-green-700 shadow-sm border border-gray-200' : 'text-gray-600 hover:bg-white/60'}`}>
                                                <i className={sec.icon}></i> {sec.label}
                                            </button>
                                        ))}
                                    </div>

                                    {/* SECTION A: TREN BOR MENURUT WAKTU */}
                                    {(kpiSubSection === 'all' || kpiSubSection === 'waktu') && (
                                        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4 border-b pb-3">
                                                <div>
                                                    <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
                                                        <i className="fa-solid fa-chart-column text-emerald-600"></i> Grafik Tren BOR RS — {getPeriodTitleLabel()}
                                                    </h3>
                                                    <p className="text-xs text-gray-500">Perbandingan BOR Murni (%) vs BOR + Pemanggilan (%) berdasarkan sumbu waktu</p>
                                                </div>
                                                <div className="flex items-center gap-4 text-xs font-semibold">
                                                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block"></span> BOR Murni (&lt;80%)</span>
                                                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-red-500 inline-block"></span> BOR Tinggi (&ge;80%)</span>
                                                    <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-blue-600 inline-block"></span> Target Ideal 80%</span>
                                                </div>
                                            </div>

                                            {/* Responsive Interactive Column Chart */}
                                            <div className="relative pt-6 pb-2 overflow-x-auto">
                                                <div className="min-w-[560px] h-64 flex items-end gap-1.5 sm:gap-2 px-2 border-b border-gray-300 relative">
                                                    {/* 80% Ideal Reference Line */}
                                                    <div className="absolute left-0 right-0 border-t-2 border-dashed border-blue-400 pointer-events-none z-10 flex justify-end" style={{ bottom: '80%' }}>
                                                        <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-1.5 py-0.2 rounded -mt-4 border border-blue-200">Batas 80%</span>
                                                    </div>
                                                    {/* 60% Reference Line */}
                                                    <div className="absolute left-0 right-0 border-t border-dotted border-gray-300 pointer-events-none" style={{ bottom: '60%' }}>
                                                        <span className="text-[9px] text-gray-400 px-1">60%</span>
                                                    </div>

                                                    {kpiSummary.timeSeries.map(item => {
                                                        const hasData = item.count > 0;
                                                        const heightPct = Math.min(100, Math.max(hasData ? 4 : 0, item.bor));
                                                        const barColor = !hasData ? 'bg-gray-100' : item.bor >= 80 ? 'bg-gradient-to-t from-red-600 to-red-400' : 'bg-gradient-to-t from-emerald-600 to-emerald-400';
                                                        return (
                                                            <div key={item.key} className="flex-1 h-full flex flex-col justify-end items-center group relative">
                                                                {/* Hover Tooltip */}
                                                                {hasData && (
                                                                    <div className="hidden group-hover:block absolute bottom-full mb-2 bg-gray-900 text-white text-[11px] rounded-lg p-2.5 shadow-xl z-30 w-44 pointer-events-none">
                                                                        <div className="font-bold text-emerald-300 border-b border-gray-700 pb-1 mb-1">{item.fullLabel}</div>
                                                                        <div>BOR Murni: <strong>{item.bor}%</strong></div>
                                                                        <div>BOR + Panggil: <strong>{item.borPanggil}%</strong></div>
                                                                        <div>Avg Terisi: <strong>{item.avgOcc} TT</strong></div>
                                                                        <div className="text-gray-400 text-[10px] mt-0.5">({item.count} laporan shift)</div>
                                                                    </div>
                                                                )}
                                                                {/* Value Label above bar */}
                                                                {hasData && kpiSummary.timeSeries.length <= 15 && (
                                                                    <span className={`text-[10px] font-bold mb-1 ${item.bor >= 80 ? 'text-red-600' : 'text-gray-700'}`}>{item.bor}%</span>
                                                                )}
                                                                {/* Bar */}
                                                                <div
                                                                    className={`w-full max-w-[38px] rounded-t-md transition-all duration-500 ${barColor} ${hasData ? 'shadow-sm group-hover:opacity-90 cursor-pointer' : ''}`}
                                                                    style={{ height: `${hasData ? heightPct : 3}%` }}
                                                                ></div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                                {/* X-Axis Labels */}
                                                <div className="min-w-[560px] flex gap-1.5 sm:gap-2 px-2 pt-2">
                                                    {kpiSummary.timeSeries.map(item => (
                                                        <div key={item.key + '_lbl'} className="flex-1 text-center">
                                                            <span className={`text-[10px] font-bold ${item.count > 0 ? 'text-gray-700' : 'text-gray-300'}`}>{item.label}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SECTION B: DASHBOARD PER RUANGAN */}
                                    {(kpiSubSection === 'all' || kpiSubSection === 'ruangan') && (
                                        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4 border-b pb-3">
                                                <div>
                                                    <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
                                                        <i className="fa-solid fa-hospital text-blue-600"></i> Dashboard KPI Per Ruangan ({sortedFilteredRoomStats.length} Unit)
                                                    </h3>
                                                    <p className="text-xs text-gray-500">Rata-rata tingkat hunian (BOR) dan rentang terendah–tertinggi tiap ruangan pada {getPeriodTitleLabel()}</p>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    <select value={kpiRoomCatFilter} onChange={e => setKpiRoomCatFilter(e.target.value)} className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-gray-50">
                                                        <option value="ALL">Semua Kategori Ruangan</option>
                                                        <option value="ranap">Rawat Inap Biasa (11 Unit)</option>
                                                        <option value="khusus">Intensif & Khusus (5 Unit)</option>
                                                    </select>
                                                    <select value={kpiRoomSort} onChange={e => setKpiRoomSort(e.target.value)} className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold bg-gray-50">
                                                        <option value="default">Urutan Standar RS</option>
                                                        <option value="bor_desc">BOR Tertinggi &rarr; Terendah</option>
                                                        <option value="bor_asc">BOR Terendah &rarr; Tertinggi</option>
                                                    </select>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                                                {sortedFilteredRoomStats.map(rm => {
                                                    const badgeCls = rm.avgBor >= 85 ? 'bg-red-100 text-red-700 border-red-200' : rm.avgBor >= 60 ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-amber-100 text-amber-700 border-amber-200';
                                                    const barCls = rm.avgBor >= 85 ? 'bg-red-500' : rm.avgBor >= 60 ? 'bg-emerald-500' : 'bg-amber-500';
                                                    return (
                                                        <div key={rm.id} className="border border-gray-200 rounded-lg p-3 hover:shadow-md transition bg-gray-50/40">
                                                            <div className="flex justify-between items-start gap-2 mb-2">
                                                                <div>
                                                                    <div className="font-bold text-xs text-gray-800">{rm.name}</div>
                                                                    <div className="text-[10px] text-gray-500">Avg: <strong>{rm.avgOcc}</strong> / {rm.cap} TT</div>
                                                                </div>
                                                                <span className={`text-xs font-black px-2 py-0.5 rounded border ${badgeCls}`}>{rm.avgBor}%</span>
                                                            </div>
                                                            <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                                                                <div className={`h-2 rounded-full ${barCls}`} style={{ width: `${Math.min(100, rm.avgBor)}%` }}></div>
                                                            </div>
                                                            <div className="flex justify-between text-[10px] text-gray-500">
                                                                <span>Min: {rm.minBor}%</span>
                                                                <span>Peak: {rm.maxBor}%</span>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* SECTION C: DASHBOARD PER KELAS & KRIS */}
                                    {(kpiSubSection === 'all' || kpiSubSection === 'kelas') && (
                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                                                <h3 className="font-bold text-gray-800 text-base mb-1 flex items-center gap-2">
                                                    <i className="fa-solid fa-layer-group text-indigo-600"></i> KPI Per Kelas Utama & KRIS
                                                </h3>
                                                <p className="text-xs text-gray-500 mb-4 border-b pb-2">Rata-rata BOR dan tingkat okupansi berdasarkan kelas perawatan</p>
                                                <div className="space-y-3">
                                                    {kpiSummary.classStats.filter(c => c.group === 'utama' || c.group === 'kris').map(cs => (
                                                        <div key={cs.key} className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                                                            <div className="flex justify-between items-center text-xs mb-1">
                                                                <span className="font-bold text-gray-800">{cs.label}</span>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-gray-500">Avg {cs.avgOcc}/{cs.cap} TT</span>
                                                                    <span className={`font-black ${getBorColor(cs.avgBor)}`}>{cs.avgBor}%</span>
                                                                </div>
                                                            </div>
                                                            <div className="w-full bg-gray-200 rounded-full h-2">
                                                                <div className={`h-2 rounded-full ${getBorBgColor(cs.avgBor)}`} style={{ width: `${Math.min(100, cs.avgBor)}%` }}></div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                                                <h3 className="font-bold text-gray-800 text-base mb-1 flex items-center gap-2">
                                                    <i className="fa-solid fa-heart-pulse text-red-600"></i> KPI Unit Intensif & Khusus
                                                </h3>
                                                <p className="text-xs text-gray-500 mb-4 border-b pb-2">Utilisasi kamar perawatan kritis, neonatal, dan isolasi</p>
                                                <div className="space-y-3">
                                                    {kpiSummary.classStats.filter(c => c.group === 'intensif').map(cs => (
                                                        <div key={cs.key} className="bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                                                            <div className="flex justify-between items-center text-xs mb-1">
                                                                <span className="font-bold text-gray-800">{cs.label}</span>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-gray-500">Avg {cs.avgOcc}/{cs.cap} TT (Peak {cs.maxBor}%)</span>
                                                                    <span className={`font-black ${getBorColor(cs.avgBor)}`}>{cs.avgBor}%</span>
                                                                </div>
                                                            </div>
                                                            <div className="w-full bg-gray-200 rounded-full h-2">
                                                                <div className={`h-2 rounded-full ${getBorBgColor(cs.avgBor)}`} style={{ width: `${Math.min(100, cs.avgBor)}%` }}></div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* SECTION D: DASHBOARD DATA IGD & ALUR PASIEN */}
                                    {(kpiSubSection === 'all' || kpiSubSection === 'igd') && (
                                        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-5">
                                            <div className="border-b pb-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                                <div>
                                                    <h3 className="font-bold text-gray-800 text-base flex items-center gap-2">
                                                        <i className="fa-solid fa-truck-medical text-orange-600"></i> Dashboard KPI Data IGD, Rawat Inap Masuk & Waiting List
                                                    </h3>
                                                    <p className="text-xs text-gray-500">Analisis volume kunjungan gawat darurat, sumber pasien dirawat, pulang ranap, dan antrian tempat tidur (WL)</p>
                                                </div>
                                                <span className="text-xs bg-orange-50 text-orange-800 border border-orange-200 px-3 py-1 rounded-full font-bold">
                                                    Rasio Rawat Inap: {kpiSummary.admissionRate}%
                                                </span>
                                            </div>

                                            {/* 4 IGD Highlight Cards */}
                                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                                                <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-3.5">
                                                    <div className="text-[11px] font-bold text-orange-800 uppercase">Total Kunjungan IGD</div>
                                                    <div className="text-2xl font-black text-orange-700 mt-1">{kpiSummary.totalIgd.toLocaleString('id-ID')} <span className="text-xs font-normal">psn</span></div>
                                                    <div className="text-[11px] text-orange-700/80 mt-1">Rata-rata: <strong>{kpiSummary.avgIgd}</strong> psn/laporan</div>
                                                </div>
                                                <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5">
                                                    <div className="text-[11px] font-bold text-blue-800 uppercase">Total Pasien Dirawat</div>
                                                    <div className="text-2xl font-black text-blue-700 mt-1">{kpiSummary.totalDirawat.toLocaleString('id-ID')} <span className="text-xs font-normal">psn</span></div>
                                                    <div className="text-[11px] text-blue-700/80 mt-1">Rata-rata: <strong>{kpiSummary.avgDirawat}</strong> psn/laporan</div>
                                                </div>
                                                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5">
                                                    <div className="text-[11px] font-bold text-emerald-800 uppercase">Total Pulang Ranap</div>
                                                    <div className="text-2xl font-black text-emerald-700 mt-1">{kpiSummary.totalPulang.toLocaleString('id-ID')} <span className="text-xs font-normal">psn</span></div>
                                                    <div className="text-[11px] text-emerald-700/80 mt-1">Rata-rata: <strong>{kpiSummary.avgPulang}</strong> psn/laporan</div>
                                                </div>
                                                <div className="bg-red-50/70 border border-red-200 rounded-xl p-3.5">
                                                    <div className="text-[11px] font-bold text-red-800 uppercase">Rata-Rata WL IGD</div>
                                                    <div className="text-2xl font-black text-red-700 mt-1">{kpiSummary.avgWl} <span className="text-xs font-normal">psn/shift</span></div>
                                                    <div className="text-[11px] text-red-700/80 mt-1">Puncak Tertinggi: <strong>{kpiSummary.maxWl}</strong> psn</div>
                                                </div>
                                            </div>

                                            {/* Breakdown Sumber Rawat & Rincian WL */}
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                {/* Sumber Pasien Dirawat */}
                                                <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/50">
                                                    <h4 className="font-bold text-xs uppercase text-gray-700 mb-3">Komposisi Sumber Pasien Masuk Rawat Inap</h4>
                                                    {kpiSummary.totalDirawat > 0 ? (
                                                        <div className="space-y-3">
                                                            {[
                                                                { label: 'Dari IGD', val: kpiSummary.totalDariIgd, color: 'bg-orange-500' },
                                                                { label: 'Dari Neonatal', val: kpiSummary.totalDariNeo, color: 'bg-pink-500' },
                                                                { label: 'Dari Poliklinik / Pemanggilan', val: kpiSummary.totalDariPoli, color: 'bg-blue-500' }
                                                            ].map((src, i) => {
                                                                const pct = ((src.val / kpiSummary.totalDirawat) * 100).toFixed(1);
                                                                return (
                                                                    <div key={i}>
                                                                        <div className="flex justify-between text-xs font-semibold mb-1">
                                                                            <span>{src.label}</span>
                                                                            <span>{src.val.toLocaleString('id-ID')} psn ({pct}%)</span>
                                                                        </div>
                                                                        <div className="w-full bg-gray-200 rounded-full h-2.5">
                                                                            <div className={`h-2.5 rounded-full ${src.color}`} style={{ width: `${pct}%` }}></div>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ) : (
                                                        <p className="text-xs text-gray-400 italic">Belum ada data rincian sumber rawat pada periode ini.</p>
                                                    )}
                                                </div>

                                                {/* Rata-rata Waiting List per Kategori */}
                                                <div className="border border-gray-200 rounded-xl p-4 bg-gray-50/50">
                                                    <h4 className="font-bold text-xs uppercase text-gray-700 mb-3">Rata-Rata Waiting List (WL) & Observasi IGD per Shift</h4>
                                                    <div className="grid grid-cols-3 gap-2.5 text-center">
                                                        <div className="bg-white p-2.5 rounded-lg border">
                                                            <div className="text-[10px] text-gray-500 font-bold">WL Laki-laki</div>
                                                            <div className="text-base font-black text-gray-800">{kpiSummary.avgWlLaki}</div>
                                                        </div>
                                                        <div className="bg-white p-2.5 rounded-lg border">
                                                            <div className="text-[10px] text-gray-500 font-bold">WL Perempuan</div>
                                                            <div className="text-base font-black text-gray-800">{kpiSummary.avgWlPerempuan}</div>
                                                        </div>
                                                        <div className="bg-white p-2.5 rounded-lg border">
                                                            <div className="text-[10px] text-gray-500 font-bold">WL Anak</div>
                                                            <div className="text-base font-black text-gray-800">{kpiSummary.avgWlAnak}</div>
                                                        </div>
                                                        <div className="bg-white p-2.5 rounded-lg border">
                                                            <div className="text-[10px] text-gray-500 font-bold">WL HCU/ICU</div>
                                                            <div className="text-base font-black text-red-600">{kpiSummary.avgWlHcu}</div>
                                                        </div>
                                                        <div className="bg-white p-2.5 rounded-lg border">
                                                            <div className="text-[10px] text-gray-500 font-bold">WL Isolasi</div>
                                                            <div className="text-base font-black text-amber-600">{kpiSummary.avgWlIso}</div>
                                                        </div>
                                                        <div className="bg-blue-50 p-2.5 rounded-lg border border-blue-200">
                                                            <div className="text-[10px] text-blue-700 font-bold">Observasi IGD</div>
                                                            <div className="text-base font-black text-blue-800">{kpiSummary.avgWlObs}</div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </React.Fragment>
                            )}
                        </div>

                        {/* TAB 8: ARSIP CLOUD (NEW!) */}
                        <div className={activeTab === 'arsip' ? 'block space-y-5' : 'hidden'}>
                            {/* Header Bar */}
                            <div className="bg-gradient-to-r from-indigo-900 to-blue-800 text-white rounded-xl p-5 shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${isFirebaseReady() ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' : 'bg-amber-500/20 text-amber-200 border-amber-400/30'}`}>
                                            {isFirebaseReady() ? 'CLOUD FIREBASE TERHUBUNG' : 'MODE ARSIP LOKAL PERANGKAT'}
                                        </span>
                                        {lastArchiveSync && <span className="text-[11px] text-blue-200">Terakhir ditarik: {lastArchiveSync}</span>}
                                    </div>
                                    <h2 className="text-xl font-extrabold mt-1">Arsip Laporan Harian & Pemulihan Data</h2>
                                    <p className="text-xs text-blue-100 mt-0.5">Tarik kembali riwayat laporan yang telah diarsipkan di Cloud untuk dilihat, disalin ke WA, atau dimuat ulang ke form input.</p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button onClick={() => fetchCloudArchives(false)} disabled={isFetchingArchives} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-4 py-2.5 rounded-lg shadow flex items-center gap-1.5 transition">
                                        <i className={`fa-solid ${isFetchingArchives ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-down'}`}></i> {isFetchingArchives ? 'Menarik Data...' : 'Tarik Ulang dari Cloud'}
                                    </button>
                                    <button onClick={syncToFirebase} disabled={isSyncing} className="bg-orange-500 hover:bg-orange-400 text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow flex items-center gap-1.5 transition">
                                        <i className="fa-solid fa-plus"></i> Arsipkan Laporan Aktif
                                    </button>
                                    <button onClick={() => exportArchivesCsv(filteredArchives)} className="bg-white/15 hover:bg-white/25 text-white border border-white/20 font-semibold text-xs px-3.5 py-2.5 rounded-lg flex items-center gap-1.5 transition">
                                        <i className="fa-solid fa-file-csv"></i> Export CSV
                                    </button>
                                </div>
                            </div>

                            {archiveFetchError && (
                                <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs p-3 rounded-lg flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2"><i className="fa-solid fa-circle-info text-amber-600"></i> <span>{archiveFetchError}</span></div>
                                    {!isFirebaseReady() && (
                                        <button onClick={() => setActiveTab('cloud')} className="bg-amber-600 text-white px-3 py-1 rounded font-bold whitespace-nowrap">Atur Cloud</button>
                                    )}
                                </div>
                            )}

                            {/* Filter & Search Bar */}
                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Filter Tahun</label>
                                    <select value={arcFilterYear} onChange={e => setArcFilterYear(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold bg-white">
                                        <option value="ALL">Semua Tahun</option>
                                        {availableArchiveYears.map(y => <option key={y} value={y}>{y}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Filter Bulan</label>
                                    <select value={arcFilterMonth} onChange={e => setArcFilterMonth(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold bg-white">
                                        <option value="ALL">Semua Bulan</option>
                                        {MONTH_NAMES.map((mn, idx) => <option key={idx} value={idx + 1}>{mn}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Filter Shift</label>
                                    <select value={arcFilterShift} onChange={e => setArcFilterShift(e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold bg-white">
                                        <option value="ALL">Semua Shift</option>
                                        <option value="PAGI">PAGI</option>
                                        <option value="SIANG">SIANG</option>
                                        <option value="MALAM">MALAM</option>
                                    </select>
                                </div>
                                <div className="sm:col-span-2">
                                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Cari Tanggal / Nama KPJ</label>
                                    <div className="relative">
                                        <i className="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-gray-400 text-xs"></i>
                                        <input
                                            type="text"
                                            value={arcSearchQuery}
                                            onChange={e => setArcSearchQuery(e.target.value)}
                                            placeholder="Ketik nama KPJ atau tanggal (2026-12)..."
                                            className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Archive Table */}
                            <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
                                <div className="px-4 py-3 bg-gray-50 border-b flex justify-between items-center">
                                    <span className="text-xs font-bold text-gray-700">Menampilkan {filteredArchives.length} Arsip Laporan</span>
                                    {(arcFilterYear !== 'ALL' || arcFilterMonth !== 'ALL' || arcFilterShift !== 'ALL' || arcSearchQuery) && (
                                        <button onClick={() => { setArcFilterYear('ALL'); setArcFilterMonth('ALL'); setArcFilterShift('ALL'); setArcSearchQuery(''); }} className="text-xs text-indigo-600 hover:underline font-semibold">Reset Filter</button>
                                    )}
                                </div>

                                {filteredArchives.length === 0 ? (
                                    <div className="p-10 text-center">
                                        <i className="fa-solid fa-folder-open text-4xl text-gray-300 mb-2"></i>
                                        <p className="text-sm font-bold text-gray-600">Tidak ada arsip laporan ditemukan.</p>
                                        <p className="text-xs text-gray-400 mt-1">Klik tombol "Tarik Ulang dari Cloud" atau "Arsipkan Laporan Aktif" untuk menyimpan laporan saat ini ke arsip.</p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="bg-gray-100 text-gray-600 text-[11px] uppercase border-b">
                                                    <th className="py-3 px-4 font-bold">Tanggal & Shift</th>
                                                    <th className="py-3 px-4 font-bold">KPJ</th>
                                                    <th className="py-3 px-4 font-bold text-center">Terisi / Kap</th>
                                                    <th className="py-3 px-4 font-bold text-center">BOR RS</th>
                                                    <th className="py-3 px-4 font-bold text-center">IGD (Kunj / Rwt / WL)</th>
                                                    <th className="py-3 px-4 font-bold text-right">Aksi Pemulihan</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 text-xs">
                                                {filteredArchives.map((doc, idx) => {
                                                    const shiftBadge = doc.shift === 'PAGI' ? 'bg-amber-100 text-amber-800 border-amber-200' : doc.shift === 'SIANG' ? 'bg-sky-100 text-sky-800 border-sky-200' : 'bg-indigo-100 text-indigo-800 border-indigo-200';
                                                    return (
                                                        <tr key={doc.id || idx} className="hover:bg-blue-50/40 transition">
                                                            <td className="py-3 px-4">
                                                                <div className="font-bold text-gray-800">{formatTanggalWA(doc.tanggal)}</div>
                                                                <div className="flex items-center gap-1.5 mt-1">
                                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${shiftBadge}`}>{doc.shift}</span>
                                                                    {doc.isDemo && <span className="text-[9px] bg-amber-50 text-amber-700 border border-amber-200 px-1.5 rounded">Simulasi</span>}
                                                                    {String(doc.id).startsWith('loc_') && <span className="text-[9px] bg-gray-100 text-gray-600 border px-1.5 rounded">Lokal</span>}
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-4 font-semibold text-gray-700">{doc.kpj || '-'}</td>
                                                            <td className="py-3 px-4 text-center font-bold text-gray-800">{doc.inap_terisi} / {doc.inap_kapasitas}</td>
                                                            <td className="py-3 px-4 text-center">
                                                                <span className={`font-black text-sm ${getBorColor(doc.bor_rs)}`}>{doc.bor_rs}%</span>
                                                                <div className="text-[10px] text-gray-400">+Panggil: {doc.bor_rs_panggil}%</div>
                                                            </td>
                                                            <td className="py-3 px-4 text-center">
                                                                <span className="font-bold text-orange-600">{doc.igd_kunjungan || 0}</span> / <span className="font-bold text-blue-600">{doc.dirawat_total || 0}</span> / <span className="font-bold text-red-600">{doc.wl_total || 0}</span>
                                                            </td>
                                                            <td className="py-3 px-4 text-right">
                                                                <div className="flex justify-end items-center gap-1.5">
                                                                    <button
                                                                        onClick={() => setArchiveViewModal({ isOpen: true, doc })}
                                                                        className="bg-gray-100 hover:bg-gray-200 text-gray-800 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 transition"
                                                                        title="Lihat Laporan & Copy WA"
                                                                    >
                                                                        <i className="fa-solid fa-eye text-blue-600"></i> Lihat
                                                                    </button>
                                                                    <button
                                                                        onClick={() => restoreArchiveToForm(doc)}
                                                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 shadow-sm transition"
                                                                        title="Tarik kembali data ini ke form input"
                                                                    >
                                                                        <i className="fa-solid fa-rotate-left"></i> Tarik
                                                                    </button>
                                                                    {!doc.isDemo && (
                                                                        <button
                                                                            onClick={() => deleteArchiveItem(doc)}
                                                                            className="bg-red-50 hover:bg-red-100 text-red-600 p-1.5 rounded-lg border border-red-200 transition"
                                                                            title="Hapus Arsip"
                                                                        >
                                                                            <i className="fa-solid fa-trash-can"></i>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* TAB 9: MASTER (CONFIG TT) */}
                        <div className={activeTab === 'config' ? 'block' : 'hidden'}>
                            {currentUser.role !== 'admin' ? (
                                <div className="flex flex-col items-center justify-center h-64 text-center p-6 border-2 border-dashed border-gray-300 rounded-lg">
                                    <div className="bg-gray-100 p-4 rounded-full mb-3"><i className="fa-solid fa-lock text-3xl text-gray-400"></i></div>
                                    <h3 className="font-bold text-gray-700 mb-1">Khusus Admin</h3>
                                    <p className="text-xs text-gray-500">Akun Anda tidak memiliki izin untuk mengubah konfigurasi master.</p>
                                </div>
                            ) : (
                                <div>
                                    <div className="flex justify-between items-center mb-4 bg-blue-50 p-3 rounded border border-blue-200">
                                        <div><h3 className="font-bold text-blue-900 text-sm">Mode Edit Master Kapasitas</h3><p className="text-xs text-blue-700">Total TT Aktif: <strong>{totalCap} Bed</strong></p></div>
                                    </div>

                                    <section className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl mb-6 shadow-sm">
                                        <div className="flex flex-col md:flex-row gap-5 items-start">
                                            <div className="relative w-24 h-24 bg-white border-2 border-emerald-200 rounded-xl flex items-center justify-center overflow-hidden shrink-0">
                                                <i className="fa-solid fa-hospital text-3xl text-emerald-600"></i>
                                                {getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload) && <img src={getLogoSrc(spc.hospitalLogoUrl || spc.hospitalLogoUpload)} alt="Preview logo rumah sakit" className="absolute inset-0 w-full h-full object-contain bg-white" onError={e => { e.currentTarget.style.display = 'none'; }} />}
                                            </div>
                                            <div className="flex-1 w-full">
                                                <h3 className="font-bold text-emerald-900 mb-1 flex items-center gap-2"><i className="fa-regular fa-image"></i> Identitas & Logo Rumah Sakit</h3>
                                                <p className="text-sm text-emerald-800 mb-3">Logo akan tampil di halaman login, header aplikasi, ringkasan, dan Dashboard KPI.</p>
                                                <div className="flex flex-wrap gap-2 mb-4">
                                                    <label className="cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm flex items-center gap-2">
                                                        <i className="fa-solid fa-upload"></i> Upload File Logo (PNG/JPG)
                                                        <input type="file" accept="image/png,image/jpeg" onChange={handleLogoUpload} className="hidden" />
                                                    </label>
                                                    <button type="button" onClick={() => setSpc(prev => ({ ...prev, hospitalLogoUrl: '', hospitalLogoUpload: '' }))} className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-4 py-2 rounded-lg text-sm font-bold">
                                                        <i className="fa-solid fa-trash-can mr-1"></i> Hapus Logo
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="border-t border-emerald-200 pt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                                            <div>
                                                <label className="block text-xs font-bold text-emerald-900 mb-1">Singkatan Nama RS (Header)</label>
                                                <input type="text" value={spc.hospitalShortName || ''} onChange={e => handleSpcChange('hospitalShortName', null, e.target.value)} className="w-full p-2.5 border border-emerald-300 rounded-lg text-sm bg-white font-semibold" placeholder="RSAI" />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-emerald-900 mb-1">Nama Lengkap RS (Login & KPI)</label>
                                                <input type="text" value={spc.hospitalFullName || ''} onChange={e => handleSpcChange('hospitalFullName', null, e.target.value)} className="w-full p-2.5 border border-emerald-300 rounded-lg text-sm bg-white font-semibold" placeholder="Rumah Sakit Al-Islam" />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-emerald-900 mb-1">Atau Link URL Logo (Web / Google Drive)</label>
                                                <input type="url" value={spc.hospitalLogoUrl || ''} onChange={e => handleSpcChange('hospitalLogoUrl', null, e.target.value)} onBlur={e => {
                                                    const value = e.target.value.trim();
                                                    if (value && !/^https?:\/\//i.test(value)) openInfoModal('Link Logo Tidak Valid', 'Gunakan alamat gambar yang diawali http:// atau https://. Untuk Google Drive, pastikan file dapat diakses melalui link.', 'error');
                                                }} className="w-full p-2.5 border border-emerald-300 rounded-lg text-sm bg-white font-mono" placeholder="https://.../logo-rs.png" />
                                            </div>
                                        </div>
                                        <p className="text-[11px] text-emerald-700 mt-2">File upload dibatasi maksimal 2 MB. Untuk Google Drive, ubah akses file menjadi “Siapa saja yang memiliki link”. Perubahan tersimpan otomatis di browser ini.</p>
                                    </section>

                                    <div className="bg-green-50 border border-green-200 p-4 rounded-lg mb-6 shadow-sm">
                                        <h3 className="font-bold text-green-800 text-sm mb-2 flex items-center gap-2"><i className="fa-solid fa-file-excel"></i> Integrasi Database Google Sheet</h3>
                                        <p className="text-xs text-green-700 mb-2">Masukkan URL Web App Google Apps Script Anda untuk mengaktifkan tombol <b>Save Sheet</b>.</p>
                                        <input type="text" placeholder="https://script.google.com/macros/s/.../exec" value={spc.sheetUrl || ""} onChange={e=>handleSpcChange('sheetUrl', null, e.target.value)} className="w-full p-2 border border-green-300 rounded text-xs bg-white focus:outline-none focus:ring-2 focus:ring-green-400 font-mono" />
                                    </div>

                                    <div className="mb-6 bg-gray-50 p-3 rounded border flex justify-between items-center">
                                        <span className="font-bold text-sm text-gray-700">Kapasitas Master Bed HD (di ICU)</span>
                                        <input type="number" min="0" value={spc.hd_cap} onChange={e => handleSpcChange('hd_cap', null, e.target.value)} className="w-20 p-1.5 border border-gray-300 rounded text-center font-bold bg-white" />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {units.map((unit, idx) => (
                                            <div key={unit.id} className="border rounded-lg p-3 bg-white shadow-sm flex flex-col justify-between">
                                                <div>
                                                    <div className="flex justify-between items-center mb-2 border-b pb-1">
                                                        <span className="font-bold text-sm text-gray-800">{unit.name}</span>
                                                        <button onClick={() => openEditModal(idx)} className="text-xs bg-yellow-100 text-yellow-800 hover:bg-yellow-200 px-2 py-0.5 rounded font-semibold transition"><i className="fa-solid fa-pen-to-square"></i> Edit</button>
                                                    </div>
                                                    <div className="space-y-1">
                                                        {unit.beds.filter(b => b.cap > 0).map((b, bIdx) => (
                                                            <div key={bIdx} className="flex justify-between text-xs"><span className="text-gray-600">{b.class}:</span><span className="font-bold text-gray-800">{b.cap} Bed</span></div>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div className="mt-3 pt-1 border-t text-right text-xs text-gray-500 font-semibold">Total: {unit.beds.reduce((s,b)=>s+b.cap,0)} Bed</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* TAB 10: AKUN */}
                        <div className={activeTab === 'akun' ? 'block' : 'hidden'}>
                            {currentUser.role !== 'admin' ? (
                                <div className="flex flex-col items-center justify-center h-64 text-center p-6 border-2 border-dashed border-gray-300 rounded-lg">
                                    <div className="bg-blue-100 p-4 rounded-full mb-3"><i className="fa-solid fa-users-gear text-3xl text-blue-600"></i></div>
                                    <h3 className="font-bold text-gray-700 mb-1">Khusus Admin</h3>
                                    <p className="text-xs text-gray-500">Hanya admin yang dapat mengelola akun pengguna.</p>
                                </div>
                            ) : (
                                <div>
                                    <div className="flex justify-between items-center mb-4 bg-blue-50 p-3 rounded-lg border border-blue-200">
                                        <div>
                                            <h3 className="font-bold text-blue-900 text-sm">Manajemen Pengguna</h3>
                                            <p className="text-xs text-blue-700">Kata sandi tidak dapat dilihat kembali; kosongkan untuk mempertahankan saat edit.</p>
                                        </div>
                                        <div className="flex gap-2">
                                            <button onClick={() => openUserForm()} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 font-bold shadow flex items-center gap-1"><i className="fa-solid fa-user-plus"></i> Tambah User</button>
                                        </div>
                                    </div>

                                    <div className="bg-white border rounded-lg overflow-hidden shadow-sm">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="bg-gray-100 border-b text-gray-700 text-xs uppercase">
                                                    <th className="py-3 px-4 font-bold">Nama Lengkap</th>
                                                    <th className="py-3 px-4 font-bold">Username</th>
                                                    <th className="py-3 px-4 font-bold">Peran</th>
                                                    <th className="py-3 px-4 font-bold text-right">Aksi</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-200 text-sm">
                                                {isLoadingUsers ? (
                                                    <tr><td colSpan="4" className="p-4 text-center text-gray-500">Memuat daftar akun...</td></tr>
                                                ) : users.map((usr) => (
                                                    <tr key={usr.id} className="hover:bg-gray-50">
                                                        <td className="py-3 px-4 font-semibold text-gray-800">
                                                            {usr.name} {usr.id === currentUser.id && <span className="ml-2 text-[10px] bg-green-100 text-green-800 px-2 py-0.5 rounded-full font-bold">Anda (Aktif)</span>}
                                                        </td>
                                                        <td className="py-3 px-4 font-mono text-gray-600">{usr.username}</td>
                                                        <td className="py-3 px-4">{usr.role === 'admin' ? 'Admin' : 'Pengguna'}</td>
                                                        <td className="py-3 px-4 text-right space-x-2">
                                                            <button onClick={() => openUserForm(usr)} className="text-blue-600 hover:text-blue-800 p-1" title="Edit"><i className="fa-solid fa-pen-to-square"></i></button>
                                                            {usr.id !== currentUser.id && users.length > 1 && (
                                                                <button onClick={() => deleteUser(usr.id, usr.name)} className="text-red-500 hover:text-red-700 p-1" title="Hapus"><i className="fa-solid fa-trash-can"></i></button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* TAB 11: CLOUD DATA */}
                        <div className={activeTab === 'cloud' ? 'block space-y-6' : 'hidden'}>
                            {currentUser.role !== 'admin' ? (
                                <div className="flex flex-col items-center justify-center h-64 text-center p-6 border-2 border-dashed border-gray-300 rounded-lg">
                                    <div className="bg-indigo-100 p-4 rounded-full mb-3"><i className="fa-solid fa-cloud-arrow-up text-3xl text-indigo-600"></i></div>
                                    <h3 className="font-bold text-gray-700 mb-1">Khusus Admin</h3>
                                    <p className="text-xs text-gray-500">Hanya admin yang dapat mengubah konfigurasi Firebase.</p>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    <div className="flex justify-between items-center bg-indigo-50 p-3 rounded-lg border border-indigo-200">
                                        <div>
                                            <h3 className="font-bold text-indigo-900 text-sm">Pengaturan Cloud Database</h3>
                                            <p className="text-xs text-indigo-700">Pilih lokasi penyimpanan draft laporan dan integrasi arsip cloud.</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <button type="button" aria-pressed={spc.storageMode === 'local'} onClick={() => handleSpcChange('storageMode', null, 'local')} className={`text-left p-4 rounded-xl border-2 cursor-pointer transition-all ${spc.storageMode === 'local' ? 'border-green-600 bg-green-50 shadow-md' : 'border-gray-200 bg-white hover:border-gray-300'}`}>
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="font-bold text-gray-800 flex items-center gap-2"><i className="fa-solid fa-laptop text-green-600"></i> Penyimpanan Lokal (Browser)</span>
                                                {spc.storageMode === 'local' && <i className="fa-solid fa-circle-check text-green-600 text-lg"></i>}
                                            </div>
                                            <p className="text-xs text-gray-600 leading-relaxed">Data otomatis tersimpan di komputer/HP ini saja. Cocok untuk satu perangkat. Tetap dapat menggunakan tombol <b>Save Sheet</b>.</p>
                                        </button>

                                        <button type="button" aria-pressed={spc.storageMode === 'firebase'} onClick={() => handleSpcChange('storageMode', null, 'firebase')} className={`text-left p-4 rounded-xl border-2 cursor-pointer transition-all ${spc.storageMode === 'firebase' ? 'border-indigo-600 bg-indigo-50 shadow-md' : 'border-gray-200 bg-white hover:border-gray-300'}`}>
                                            <div className="flex items-center justify-between mb-2">
                                                <span className="font-bold text-gray-800 flex items-center gap-2"><i className="fa-solid fa-cloud text-indigo-600"></i> Penyimpanan Cloud (Firebase)</span>
                                                {spc.storageMode === 'firebase' && <i className="fa-solid fa-circle-check text-indigo-600 text-lg"></i>}
                                            </div>
                                            <p className="text-xs text-gray-600 leading-relaxed">Operan Shift (Handover) lintas perangkat dan arsip KPI terpusat. Semua KPJ dapat menarik arsip dan dashboard analitik dari HP/PC mana saja.</p>
                                        </button>
                                    </div>

                                    {spc.storageMode === 'firebase' && (
                                        <div className="bg-white border border-indigo-200 rounded-xl p-5 shadow-sm space-y-4 animate-fade-up">
                                            <h4 className="font-bold text-sm text-indigo-900 border-b pb-2 flex items-center gap-2"><i className="fa-solid fa-fire text-orange-500"></i> Konfigurasi API Google Firebase</h4>
                                            <p className="text-xs text-gray-600">Project aktif: <strong>{spc.fb_projectId}</strong>. Untuk mengganti project, keluar dan ubah konfigurasi di halaman login.</p>
                                            
                                            <div className="bg-blue-50 text-blue-800 text-[11px] p-3 rounded border border-blue-200 flex items-start gap-2">
                                                <i className="fa-solid fa-circle-info mt-0.5"></i>
                                                <span>Deploy <b>Cloud Functions</b> dan <b>Firestore Security Rules</b> pada project ini. Login memakai akun yang dibuat admin; Anonymous Authentication tidak digunakan. Setelah diisi, tombol <b>Simpan Draft</b>, <b>Tarik Draft</b>, <b>Arsip Laporan</b>, dan <b>Dashboard KPI</b> siap digunakan.</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Preview WA Pane (Hidden when viewing full-width KPI or Arsip tabs) */}
                {showWaPreview && activeTab !== 'kpi' && activeTab !== 'arsip' && (
                    <div className={isFullscreenPreview ? 'fixed inset-0 z-50 bg-gray-900 flex flex-col p-4 md:p-6' : 'lg:col-span-1 flex flex-col h-[calc(100vh-100px)]'}>
                        <div className="bg-gray-800 text-white px-4 py-3 rounded-t-lg font-bold text-sm flex justify-between items-center shadow">
                            <span><i className="fa-brands fa-whatsapp text-green-400 mr-2 text-lg"></i> Preview Laporan</span>
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-normal bg-gray-700 px-2 py-0.5 rounded">Auto Update</span>
                                <button onClick={() => setIsFullscreenPreview(!isFullscreenPreview)} className="text-xs bg-gray-700 hover:bg-gray-600 text-white px-2.5 py-1 rounded flex items-center gap-1.5 transition" title={isFullscreenPreview ? "Keluar Layar Penuh" : "Layar Penuh"}>
                                    <i className={`fa-solid ${isFullscreenPreview ? 'fa-compress' : 'fa-expand'}`}></i>
                                    {isFullscreenPreview ? 'Perkecil' : 'Layar Penuh'}
                                </button>
                                {isFullscreenPreview && (
                                    <button onClick={copyToClipboard} className="text-xs bg-green-600 hover:bg-green-500 text-white font-bold px-3 py-1 rounded shadow flex items-center gap-1 transition">
                                        <i className="fa-solid fa-copy"></i> Copy WA
                                    </button>
                                )}
                            </div>
                        </div>
                        <textarea readOnly value={generateReport()} className={`flex-1 w-full bg-gray-900 text-green-400 font-mono ${isFullscreenPreview ? 'text-sm md:text-base p-6' : 'text-xs p-4'} rounded-b-lg focus:outline-none resize-none preview-scroll leading-relaxed shadow-inner`}/>
                    </div>
                )}
            </main>

            {/* Footer User Info & Logout */}
            <footer className="bg-gray-800 text-gray-300 py-3 px-4 border-t border-gray-700">
                <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-3 text-xs">
                    <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-green-500 rounded-full inline-block animate-pulse"></span>
                        <span>Login Aktif sebagai: <strong className="text-white text-sm tracking-wide">{currentUser.name}</strong> <span className="text-gray-400">({currentUser.username})</span></span>
                    </div>
                    <button onClick={async () => {
                        try {
                            await onLogout();
                        } catch (error) {
                            openInfoModal('Gagal Logout', error.message || 'Sesi tidak dapat ditutup.', 'error');
                        }
                    }} className="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-1.5 rounded shadow transition flex items-center gap-1.5">
                        <i className="fa-solid fa-power-off"></i> Logout / Ganti Akun
                    </button>
                </div>
            </footer>
        </div>
    );
}

const MainWrapper = () => {
    const [currentUser, setCurrentUser] = useState(null);
    const [authReady, setAuthReady] = useState(false);

    useEffect(() => {
        localStorage.removeItem('mod_rsai_users');
        localStorage.removeItem('mod_rsai_app_pin');
        sessionStorage.removeItem('mod_rsai_active_user');

        const config = getStoredFirebaseConfig();
        if (!config) {
            setAuthReady(true);
            return undefined;
        }

        let unsubscribe;
        try {
            const auth = getFirebaseApp(config).auth();
            unsubscribe = auth.onAuthStateChanged(async firebaseUser => {
                if (!firebaseUser) {
                    setCurrentUser(null);
                    setAuthReady(true);
                    return;
                }
                try {
                    const token = await firebaseUser.getIdTokenResult();
                    if (token.claims.appUser !== true) {
                        await auth.signOut();
                        setCurrentUser(null);
                    } else {
                        setCurrentUser({
                            id: firebaseUser.uid,
                            username: token.claims.username,
                            name: token.claims.name,
                            role: token.claims.role
                        });
                    }
                } catch (error) {
                    console.error('Sesi Firebase tidak dapat diverifikasi.', error);
                    await auth.signOut();
                    setCurrentUser(null);
                } finally {
                    setAuthReady(true);
                }
            }, error => {
                console.error('Tidak dapat memeriksa sesi Firebase.', error);
                setCurrentUser(null);
                setAuthReady(true);
            });
        } catch (error) {
            console.error('Firebase belum dapat diinisialisasi.', error);
            setAuthReady(true);
        }
        return () => unsubscribe && unsubscribe();
    }, []);

    const handleLoginSuccess = user => setCurrentUser(user);

    const handleLogout = async () => {
        try {
            const config = getStoredFirebaseConfig();
            if (config) await getFirebaseApp(config).auth().signOut();
            setCurrentUser(null);
        } catch (error) {
            console.error('Logout Firebase gagal.', error);
            throw error;
        }
    };

    if (!authReady) {
        return <div className="min-h-screen flex items-center justify-center text-gray-600">Memeriksa sesi...</div>;
    }
    if (!currentUser) return <LoginScreen onLogin={handleLoginSuccess} />;
    return <App currentUser={currentUser} onLogout={handleLogout} />;
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<MainWrapper />);
