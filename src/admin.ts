import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import type { Unsubscribe } from 'firebase/database';
import { showToast } from './animations';
import { getAdminAuth, saveDonation, subscribeDonation } from './firebase';
import { DEFAULT_DONATION, type DonationSettings } from './types';

const MAX_IMAGE_SIZE = 600;
const MAX_FILE_BYTES = 8 * 1024 * 1024;

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Elemen #${id} tidak ditemukan.`);
  return element as T;
}

function describeAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';

  if (code.includes('invalid-email') || code.includes('user-not-found') || code.includes('wrong-password')) {
    return 'Email atau password salah.';
  }
  if (code.includes('too-many-requests')) return 'Terlalu banyak percobaan. Tunggu sebentar.';
  if (code.includes('network')) return 'Koneksi gagal. Periksa internet lalu coba lagi.';
  return error instanceof Error ? error.message : 'Gagal masuk. Coba lagi.';
}

async function compressImage(file: File): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung canvas.');

  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
  } else {
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Gagal membaca gambar.'));
        image.src = objectUrl;
      });
      const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return canvas.toDataURL('image/png');
}

export function initAdminPanel(): void {
  const loginCard = byId<HTMLElement>('admin-login-card');
  const dashboard = byId<HTMLElement>('admin-dashboard');
  const loginForm = byId<HTMLFormElement>('admin-login-form');
  const emailInput = byId<HTMLInputElement>('admin-email');
  const passwordInput = byId<HTMLInputElement>('admin-password');
  const loginError = byId<HTMLElement>('admin-login-error');
  const loginButton = byId<HTMLButtonElement>('admin-login-btn');
  const logoutButton = byId<HTMLButtonElement>('admin-logout');
  const isActiveInput = byId<HTMLInputElement>('admin-is-active');
  const titleInput = byId<HTMLInputElement>('admin-title');
  const descriptionInput = byId<HTMLTextAreaElement>('admin-description');
  const accountInput = byId<HTMLInputElement>('admin-account');
  const qrInput = byId<HTMLInputElement>('admin-qr-input');
  const qrPreview = byId<HTMLImageElement>('admin-qr-preview');
  const qrPlaceholder = byId<HTMLElement>('admin-qr-placeholder');
  const qrRemove = byId<HTMLButtonElement>('admin-qr-remove');
  const saveButton = byId<HTMLButtonElement>('admin-save');
  const status = byId<HTMLElement>('admin-status');

  let auth;
  try {
    auth = getAdminAuth();
  } catch (error) {
    loginError.classList.remove('hidden');
    loginError.textContent = error instanceof Error ? error.message : 'Firebase belum dikonfigurasi.';
    loginButton.disabled = true;
    return;
  }

  let current: DonationSettings = { ...DEFAULT_DONATION };
  let unsubscribeSettings: Unsubscribe | null = null;
  let formDirty = false;

  function setStatus(text: string): void {
    status.textContent = text;
  }

  function renderPreview(): void {
    if (current.qrImageUrl) {
      qrPreview.src = current.qrImageUrl;
      qrPreview.classList.remove('hidden');
      qrPlaceholder.classList.add('hidden');
    } else {
      qrPreview.removeAttribute('src');
      qrPreview.classList.add('hidden');
      qrPlaceholder.classList.remove('hidden');
    }
  }

  function fillForm(): void {
    isActiveInput.checked = current.isActive;
    titleInput.value = current.title;
    descriptionInput.value = current.description;
    accountInput.value = current.accountName;
    renderPreview();
    formDirty = false;
  }

  function readForm(): DonationSettings {
    return {
      ...current,
      isActive: isActiveInput.checked,
      title: titleInput.value.trim(),
      description: descriptionInput.value.trim(),
      accountName: accountInput.value.trim(),
      qrImageUrl: current.qrImageUrl,
      updatedAt: Date.now(),
    };
  }

  for (const input of [isActiveInput, titleInput, descriptionInput, accountInput]) {
    input.addEventListener('input', () => {
      formDirty = true;
      setStatus('Ada perubahan yang belum disimpan.');
    });
  }

  qrInput.addEventListener('change', () => {
    const file = qrInput.files?.[0];
    qrInput.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      showToast('Pilih gambar PNG, JPG, atau WebP.', 'error');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showToast('Ukuran gambar terlalu besar (maks. 8 MB).', 'error');
      return;
    }

    void (async () => {
      try {
        const dataUrl = await compressImage(file);
        current = { ...current, qrImageUrl: dataUrl };
        formDirty = true;
        renderPreview();
        setStatus('Gambar siap. Jangan lupa simpan.');
        showToast('Gambar QR dimuat & dikompres.', 'success');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Gagal memproses gambar.', 'error');
      }
    })();
  });

  qrRemove.addEventListener('click', () => {
    current = { ...current, qrImageUrl: '' };
    formDirty = true;
    renderPreview();
    setStatus('Gambar dihapus. Jangan lupa simpan.');
  });

  saveButton.addEventListener('click', () => {
    void (async () => {
      saveButton.disabled = true;
      setStatus('Menyimpan…');
      try {
        await saveDonation(readForm());
        formDirty = false;
        setStatus('Perubahan tersimpan.');
        showToast('Pengaturan donasi berhasil disimpan.', 'success');
      } catch (error) {
        setStatus('Gagal menyimpan.');
        showToast(error instanceof Error ? error.message : 'Gagal menyimpan pengaturan.', 'error');
      } finally {
        saveButton.disabled = false;
      }
    })();
  });

  loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    loginError.classList.add('hidden');
    loginButton.disabled = true;
    void signInWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value)
      .catch((error: unknown) => {
        loginError.classList.remove('hidden');
        loginError.textContent = describeAuthError(error);
      })
      .finally(() => {
        loginButton.disabled = false;
      });
  });

  logoutButton.addEventListener('click', () => {
    void signOut(auth).catch((error: unknown) => {
      showToast(error instanceof Error ? error.message : 'Gagal logout.', 'error');
    });
  });

  onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      unsubscribeSettings?.();
      unsubscribeSettings = null;
      loginCard.classList.remove('hidden');
      dashboard.classList.add('hidden');
      return;
    }

    loginCard.classList.add('hidden');
    dashboard.classList.remove('hidden');

    if (unsubscribeSettings) return;
    unsubscribeSettings = subscribeDonation((settings) => {
      current = { ...DEFAULT_DONATION, ...(settings ?? {}) };
      if (!formDirty) fillForm();
      else renderPreview();
      setStatus(settings ? '' : 'Belum ada pengaturan. Isi lalu simpan.');
    });
  });
}
