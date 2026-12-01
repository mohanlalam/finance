import { useState, useEffect, useRef, useCallback } from 'react';
import { useToast, ToastMessage } from '../contexts/ToastContext';
import { CheckCircle, AlertTriangle, Info, X } from './icons/AppIcons';

function ToastItem({ toast }: { toast: ToastMessage }) {
  const { removeToast } = useToast();
  const [isExiting, setIsExiting] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const closeTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const initialDuration = toast.type === 'error' ? 8000 : 4000;
  const startTimeRef = useRef<number>(Date.now());
  const remainingTimeRef = useRef<number>(initialDuration);

  const handleClose = useCallback(() => {
    setIsExiting(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      removeToast(toast.id);
    }, 200);
  }, [removeToast, toast.id]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isHovered) {
      startTimeRef.current = Date.now();
      timerRef.current = setTimeout(handleClose, remainingTimeRef.current);
    } else {
      if (timerRef.current) clearTimeout(timerRef.current);
      remainingTimeRef.current -= Date.now() - startTimeRef.current;
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isHovered, handleClose]);

  const getToastStyles = () => {
    switch (toast.type) {
      case 'success':
        return {
          bg: 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] shadow-[0_8px_24px_rgba(22,163,74,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)]',
          icon: <CheckCircle size={20} className="text-[var(--positive)] shrink-0" aria-hidden="true" />,
        };
      case 'error':
        return {
          bg: 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] shadow-[0_8px_24px_rgba(220,38,38,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)]',
          icon: <AlertTriangle size={20} className="text-[var(--negative)] shrink-0" aria-hidden="true" />,
        };
      case 'warning':
        return {
          bg: 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] shadow-[0_8px_24px_rgba(217,119,6,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)]',
          icon: <AlertTriangle size={20} className="text-[var(--warning)] shrink-0" aria-hidden="true" />,
        };
      case 'info':
      default:
        return {
          bg: 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-subtle)] shadow-[0_8px_24px_rgba(37,99,235,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)]',
          icon: <Info size={20} className="text-[var(--accent-blue)] shrink-0" aria-hidden="true" />,
        };
    }
  };

  const getProgressBarColor = () => {
    switch (toast.type) {
      case 'success':
        return 'bg-[var(--positive)]';
      case 'error':
        return 'bg-[var(--negative)]';
      case 'warning':
        return 'bg-[var(--warning)]';
      case 'info':
      default:
        return 'bg-[var(--accent-blue)]';
    }
  };

  const styles = getToastStyles();

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative overflow-hidden flex items-center gap-3 px-4 py-3 rounded-[var(--radius-medium)] border pointer-events-auto max-w-sm w-auto transition-all duration-200 apple-card ${styles.bg} ${isExiting ? 'animate-slide-out scale-95 opacity-0' : 'animate-slide-in scale-100 opacity-100'}`}
    >
      {styles.icon}
      <p className="text-xs font-semibold tracking-tight text-[var(--text-primary)] flex-1">{toast.message}</p>
      <button
        type="button"
        onClick={handleClose}
        className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors p-2.5 -mr-1.5 rounded-[var(--radius-pill)] hover:bg-[var(--surface-secondary)] ios-press min-w-[44px] min-h-[44px] flex items-center justify-center touch-manipulation cursor-pointer"
        aria-label="Close notification"
      >
        <X size={16} aria-hidden="true" />
      </button>
      <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-black/5 dark:bg-white/10 overflow-hidden pointer-events-none">
        <div
          className={`h-full ${getProgressBarColor()} origin-left`}
          style={{
            animation: `toastProgress ${initialDuration}ms linear forwards`,
            animationPlayState: isHovered ? 'paused' : 'running',
          }}
        />
      </div>
    </div>
  );
}

export default function ToastContainer() {
  const { toasts } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[500] flex flex-col gap-2 w-full max-w-[90%] md:max-w-md items-center pointer-events-none"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
