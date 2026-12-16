import React, { useEffect, useRef } from 'react';
import { calcBor, getBorColor, getBorBgColor } from './calculations.js';

export const InputRow = ({ label, value, onChange, cap, readOnly = false }) => (
    <div className="flex justify-between items-center py-1.5 border-b border-gray-100 last:border-0 hover:bg-gray-50 px-1 rounded transition-colors">
        <label className="text-sm text-gray-700 font-medium">{label}</label>
        <div className="flex items-center gap-2">
            <input aria-label={label} type={readOnly ? "text" : "number"} min="0" value={value} onChange={onChange} onFocus={e=> !readOnly && e.target.select()} readOnly={readOnly} 
                   className={`w-16 p-1 text-center border border-gray-300 rounded font-bold text-gray-800 ${readOnly ? 'bg-gray-100' : 'focus:ring-2 focus:ring-green-400 focus:outline-none'}`} />
            {cap !== undefined && <span className="text-xs text-gray-500 w-8 text-right font-bold">/ {cap}</span>}
        </div>
    </div>
);

export const InputWlRow = ({ label, valNum, onNumChange, valTxt, onTxtChange, showTxt=true }) => (
    <div className="flex justify-between items-center py-1.5 border-b border-gray-100 last:border-0 hover:bg-gray-50 px-1 rounded transition-colors">
        <label className="text-sm text-gray-700 font-medium w-1/3 truncate">{label}</label>
        <div className="flex items-center gap-2 w-2/3 justify-end">
            {showTxt && <input aria-label={`Keterangan ${label}`} type="text" placeholder="Ket/Kelas..." value={valTxt} onChange={onTxtChange} className="w-full max-w-[130px] p-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-orange-400 focus:outline-none bg-yellow-50" />}
            <input aria-label={label} type="number" min="0" value={valNum} onChange={onNumChange} onFocus={e=>e.target.select()} className="w-14 p-1 text-center border border-gray-300 rounded font-bold text-gray-800 focus:ring-2 focus:ring-orange-400 focus:outline-none" />
        </div>
    </div>
);

export const SectionCard = ({ title, children, icon, borValue, totalVal }) => {
    const titleColor = borValue !== undefined ? getBorColor(borValue) : 'text-gray-800';
    return (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden mb-4">
            <div className="bg-gray-50 px-3 py-2 border-b font-semibold flex items-center justify-between">
                <div className="flex items-center gap-2 text-gray-800 truncate pr-2">
                    {icon && <i className={`${icon} text-gray-500`}></i>}
                    <span className="truncate">{title} {totalVal !== undefined && <span className="text-blue-700 font-black ml-1">(Total: {totalVal})</span>}</span>
                </div>
                {borValue !== undefined && (
                    <span className={`text-xs font-bold ${titleColor} whitespace-nowrap`}>BOR: {borValue}%</span>
                )}
            </div>
            <div className="p-3">{children}</div>
        </div>
    );
};

export const ProgressBar = ({ label, isi, cap }) => {
    const pct = calcBor(isi, cap); const bgColor = getBorBgColor(pct); const textColor = getBorColor(pct);
    return (
        <div className="mb-3">
            <div className="flex justify-between text-xs mb-1 font-semibold text-gray-700"><span>{label}</span><span className={textColor}>{isi} / {cap} ({pct}%)</span></div>
            <div className="w-full bg-gray-200 rounded-full h-2.5"><div className={`h-2.5 rounded-full ${bgColor}`} style={{ width: `${Math.min(pct, 100)}%` }}></div></div>
        </div>
    );
};

export function DialogOverlay({ label, onClose, className, children }) {
    const ref = useRef(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
        const previous = document.activeElement;
        const dialog = ref.current;
        const focusable = () => [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
            .filter(element => element.getClientRects().length > 0);
        (focusable()[0] || dialog).focus();
        const handleKeyDown = event => {
            const dialogs = document.querySelectorAll('[data-app-dialog]');
            if (dialogs[dialogs.length - 1] !== dialog) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                closeRef.current();
            } else if (event.key === 'Tab') {
                const elements = focusable();
                if (!elements.length) {
                    event.preventDefault();
                    dialog.focus();
                } else if (event.shiftKey && (document.activeElement === elements[0] || !dialog.contains(document.activeElement))) {
                    event.preventDefault();
                    elements[elements.length - 1].focus();
                } else if (!event.shiftKey && (document.activeElement === elements[elements.length - 1] || !dialog.contains(document.activeElement))) {
                    event.preventDefault();
                    elements[0].focus();
                }
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            if (previous?.isConnected) previous.focus();
        };
    }, []);
    return <div ref={ref} data-app-dialog role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={className}>{children}</div>;
}

