import { gsap } from 'gsap';
import type { ToastVariant } from './types';

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function tween(
  target: gsap.TweenTarget,
  vars: gsap.TweenVars,
): Promise<void> {
  return new Promise((resolve) => {
    if (prefersReducedMotion()) {
      resolve();
      return;
    }
    gsap.to(target, { ...vars, onComplete: resolve });
  });
}

/* -------------------------------------------------------------------------- */
/*                                   Lobby                                    */
/* -------------------------------------------------------------------------- */

/** Staggered fade-in & slide-up pada kartu lobby. */
export function animateLobbyEntrance(root: HTMLElement): void {
  const items = root.querySelectorAll<HTMLElement>('[data-lobby-item]');
  if (items.length === 0) return;

  if (prefersReducedMotion()) {
    gsap.set(items, { opacity: 1, y: 0 });
    return;
  }

  gsap.from(items, {
    y: 20,
    opacity: 0,
    duration: 0.65,
    stagger: 0.08,
    ease: 'power3.out',
    clearProps: 'transform',
    onComplete: () => gsap.set(items, { opacity: 1 }),
  });
}

/* -------------------------------------------------------------------------- */
/*                              View transition                               */
/* -------------------------------------------------------------------------- */

/** Lobby fade-out + scale-down, lalu Room fade-in. */
export async function transitionToRoom(lobby: HTMLElement, room: HTMLElement): Promise<void> {
  room.classList.remove('hidden');
  gsap.set(room, { opacity: 0, scale: 1.015 });

  if (prefersReducedMotion()) {
    lobby.classList.add('hidden');
    gsap.set(room, { opacity: 1, scale: 1 });
    return;
  }

  await tween(lobby, { opacity: 0, scale: 0.97, duration: 0.3, ease: 'power2.in' });
  lobby.classList.add('hidden');
  gsap.set(lobby, { clearProps: 'opacity,transform' });

  await tween(room, { opacity: 1, scale: 1, duration: 0.5, ease: 'power3.out' });
  gsap.set(room, { clearProps: 'opacity,transform' });
}

/** Room fade-out, lalu Lobby fade-in kembali. */
export async function transitionToLobby(room: HTMLElement, lobby: HTMLElement): Promise<void> {
  lobby.classList.remove('hidden');
  gsap.set(lobby, { opacity: 0 });

  if (prefersReducedMotion()) {
    room.classList.add('hidden');
    gsap.set(lobby, { opacity: 1 });
    return;
  }

  await tween(room, { opacity: 0, scale: 0.98, duration: 0.25, ease: 'power2.in' });
  room.classList.add('hidden');
  gsap.set(room, { clearProps: 'opacity,transform' });

  await tween(lobby, { opacity: 1, duration: 0.4, ease: 'power2.out' });
  gsap.set(lobby, { clearProps: 'opacity' });
}

/* -------------------------------------------------------------------------- */
/*                                   Detail                                   */
/* -------------------------------------------------------------------------- */

/** Setiap pesan chat baru muncul dengan lembut dari bawah. */
export function animateChatMessage(element: HTMLElement): void {
  if (prefersReducedMotion()) return;

  gsap.from(element, {
    y: 12,
    opacity: 0,
    duration: 0.3,
    ease: 'power2.out',
    clearProps: 'transform',
    onComplete: () => gsap.set(element, { opacity: 1 }),
  });
}

/** Overlay "Siap Nonton" menghilang dengan fade + scale. */
export function hideOverlay(overlay: HTMLElement): Promise<void> {
  return tween(overlay, {
    opacity: 0,
    scale: 0.98,
    duration: 0.25,
    ease: 'power2.in',
  }).then(() => {
    overlay.classList.add('hidden');
    gsap.set(overlay, { clearProps: 'opacity,transform' });
  });
}

export function showOverlay(overlay: HTMLElement): void {
  overlay.classList.remove('hidden');
  if (prefersReducedMotion()) return;

  gsap.fromTo(
    overlay,
    { opacity: 0, scale: 1.01 },
    { opacity: 1, scale: 1, duration: 0.3, ease: 'power2.out' },
  );
}

/** Denyut halus pada indikator presence ketika status berubah. */
export function pulseElement(element: HTMLElement): void {
  if (prefersReducedMotion()) return;
  gsap.fromTo(
    element,
    { scale: 0.85, opacity: 0.5 },
    { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(2.5)' },
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Toast                                    */
/* -------------------------------------------------------------------------- */

const TOAST_PALETTE: Record<ToastVariant, string> = {
  info: 'toast-info',
  success: 'toast-success',
  error: 'toast-error',
};

const TOAST_DOT: Record<ToastVariant, string> = {
  info: 'toast-dot-info',
  success: 'toast-dot-success',
  error: 'toast-dot-error',
};

/** Notifikasi mengambang di pojok kanan bawah. */
export function showToast(message: string, variant: ToastVariant = 'info'): void {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = [
    'toast pointer-events-auto flex w-full max-w-sm items-start gap-2.5',
    'px-4 py-3 text-sm',
    TOAST_PALETTE[variant],
  ].join(' ');
  toast.setAttribute('role', 'status');

  const dot = document.createElement('span');
  dot.className = `toast-dot ${TOAST_DOT[variant]}`;

  const text = document.createElement('p');
  text.className = 'leading-snug';
  text.textContent = message;

  toast.append(dot, text);
  root.append(toast);

  const removeToast = (): void => {
    gsap.to(toast, {
      y: 14,
      opacity: 0,
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => toast.remove(),
    });
  };

  if (!prefersReducedMotion()) {
    gsap.fromTo(
      toast,
      { y: 14, opacity: 0, scale: 0.97 },
      { y: 0, opacity: 1, scale: 1, duration: 0.35, ease: 'power3.out' },
    );
  }

  window.setTimeout(removeToast, 2800);
}
