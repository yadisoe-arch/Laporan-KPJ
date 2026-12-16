import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import 'firebase/compat/functions';

export const getStoredFirebaseConfig = () => {
    try {
        if (typeof __firebase_config !== 'undefined' && __firebase_config) {
            return JSON.parse(__firebase_config);
        }
        const settings = JSON.parse(localStorage.getItem('mod_rsai_v16_spc') || '{}');
        return settings.fb_apiKey && settings.fb_projectId
            ? { apiKey: settings.fb_apiKey.trim(), projectId: settings.fb_projectId.trim() }
            : null;
    } catch (error) {
        console.error('Konfigurasi Firebase tidak dapat dibaca.', error);
        return null;
    }
};

export const getFirebaseApp = (config = getStoredFirebaseConfig()) => {
    if (!firebase) throw new Error('Firebase SDK belum dimuat.');
    if (!config?.apiKey || !config?.projectId) throw new Error('Konfigurasi Firebase belum diatur.');
    const appName = `mod-rsai-${config.projectId}`;
    return firebase.apps.find(app => app.name === appName)
        || firebase.initializeApp(config, appName);
};

export const saveFirebaseConfig = (apiKey, projectId) => {
    const settings = JSON.parse(localStorage.getItem('mod_rsai_v16_spc') || '{}');
    localStorage.setItem('mod_rsai_v16_spc', JSON.stringify({
        ...settings,
        fb_apiKey: apiKey.trim(),
        fb_projectId: projectId.trim()
    }));
};

export const getFbDb = async () => {
    const app = getFirebaseApp();
    if (!app.auth().currentUser) throw new Error('Sesi Firebase tidak aktif. Silakan masuk kembali.');
    return {
        db: app.firestore(),
        appId: typeof __app_id !== 'undefined' ? __app_id : 'mod-rsai-cloud',
    };
};

