import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

interface FloatingMenuProps {
  title: string;
  ariaLabel?: string;
  buttonClassName?: string;
  menuWidthClass?: string;
  icon?: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
}

export function FloatingMenu({
  title,
  ariaLabel,
  buttonClassName = 'p-1 rounded-[1.5px] text-[#666666] dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer',
  menuWidthClass = 'w-44',
  icon,
  children,
}: FloatingMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    right: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpwards = spaceBelow < 180 && rect.top > spaceBelow;
    const right = Math.max(8, window.innerWidth - rect.right);
    if (openUpwards) {
      setCoords({
        right,
        bottom: Math.max(8, window.innerHeight - rect.top + 4),
      });
    } else {
      setCoords({
        right,
        top: Math.max(8, rect.bottom + 4),
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleClose = () => setOpen(false);
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleClose);
    window.addEventListener('scroll', handleClose, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleClose);
      window.removeEventListener('scroll', handleClose, true);
    };
  }, [open]);

  const menuPortal =
    open && coords && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              right: `${coords.right}px`,
              ...(coords.top !== undefined ? { top: `${coords.top}px` } : {}),
              ...(coords.bottom !== undefined ? { bottom: `${coords.bottom}px` } : {}),
            }}
            className={`${menuWidthClass} bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] shadow-lg z-[120] py-1 text-xs text-left text-[#333333] dark:text-slate-200 max-h-[calc(100vh-16px)] overflow-y-auto`}
          >
            {children(() => setOpen(false))}
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative inline-block shrink-0" onMouseDown={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            updatePosition();
            setOpen(true);
          }
        }}
        className={buttonClassName}
        title={title}
        aria-label={ariaLabel || title}
      >
        {icon || <MoreHorizontal className="w-4 h-4" />}
      </button>
      {menuPortal}
    </div>
  );
}
