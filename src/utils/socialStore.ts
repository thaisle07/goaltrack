import {
  FriendRequest,
  PortalData,
  PortalSettings,
  RegisteredAccount,
  SharedCourseBundle,
  SharedItemRecord,
  SharedPayloadKind,
  StudentProfile,
} from '../types/academic';
import {
  createEmptyPortalData,
  createInitialSeedData,
  EMPTY_STUDENT_PROFILE,
  uid,
} from './uehGrading';
import type { AppLanguage } from './i18n';

const LEGACY_STORAGE_KEY = 'goaltrack_ueh_v1';
const ACCOUNTS_KEY = 'goaltrack_ueh_accounts_v1';
const SESSION_KEY = 'goaltrack_ueh_session_v1';
const REMEMBERED_ACCOUNT_KEY = 'goaltrack_ueh_remembered_account_v1';
const FRIEND_REQUESTS_KEY = 'goaltrack_ueh_friend_requests_v1';
const SHARES_KEY = 'goaltrack_ueh_shares_v1';

function accountDataKey(accountId: string): string {
  return `goaltrack_ueh_data_${accountId}`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isAllowedStudentEmail(email: string): boolean {
  const clean = normalizeEmail(email);
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return false;
  const domain = clean.split('@')[1] || '';
  return (
    domain === 'gmail.com' ||
    domain === 'googlemail.com' ||
    /(^|\.)edu$/i.test(domain) ||
    /(^|\.)edu\.[a-z]{2}$/i.test(domain)
  );
}

export function normalizeStudentId(studentId: string): string {
  return studentId.trim().toUpperCase();
}

export function hashLocalPassword(password: string): string {
  // Deterministic lightweight client hash with static salt for local prototype verification
  const input = `ueh_goaltrack_salt::${password}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `h_${(h2 >>> 0).toString(16)}_${(h1 >>> 0).toString(16)}`;
}

export function hydratePortalDataShape(raw: Partial<PortalData> | null | undefined): PortalData {
  const base = createEmptyPortalData();
  if (!raw || !Array.isArray(raw.semesters) || !Array.isArray(raw.courses)) {
    return base;
  }
  return {
    ...base,
    ...raw,
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      Idle_Timeout_Min:
        typeof raw.settings?.Idle_Timeout_Min === 'number'
          ? raw.settings.Idle_Timeout_Min
          : 15,
    },
    profile: {
      ...EMPTY_STUDENT_PROFILE,
      ...(raw.profile || {}),
    },
    gradeGroups: Array.isArray(raw.gradeGroups) ? raw.gradeGroups : [],
    studyPlans: Array.isArray(raw.studyPlans) ? raw.studyPlans : [],
    quizzes: Array.isArray(raw.quizzes) ? raw.quizzes : [],
    quizQuestions: Array.isArray(raw.quizQuestions) ? raw.quizQuestions : [],
    quizAttempts: Array.isArray(raw.quizAttempts) ? raw.quizAttempts : [],
    courseTopics: Array.isArray(raw.courseTopics) ? raw.courseTopics : [],
    courseMaterials: Array.isArray(raw.courseMaterials) ? raw.courseMaterials : [],
    questionBank: Array.isArray(raw.questionBank) ? raw.questionBank : [],
  };
}

export function loadAccounts(): RegisteredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RegisteredAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveAccounts(accounts: RegisteredAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

export function getActiveSessionAccountId(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function setActiveSessionAccountId(accountId: string | null): void {
  try {
    if (accountId) {
      localStorage.setItem(SESSION_KEY, accountId);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getRememberedAccountId(): string | null {
  try {
    return localStorage.getItem(REMEMBERED_ACCOUNT_KEY) || null;
  } catch {
    return null;
  }
}

export function setRememberedAccountId(accountId: string | null): void {
  try {
    if (accountId) {
      localStorage.setItem(REMEMBERED_ACCOUNT_KEY, accountId);
    } else {
      localStorage.removeItem(REMEMBERED_ACCOUNT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadAccountPortalData(accountId: string): PortalData {
  try {
    const raw = localStorage.getItem(accountDataKey(accountId));
    if (raw) {
      return hydratePortalDataShape(JSON.parse(raw) as Partial<PortalData>);
    }
  } catch {
    // Fall back to empty
  }
  return createEmptyPortalData();
}

export function saveAccountPortalData(accountId: string | null, data: PortalData): void {
  try {
    const serialized = JSON.stringify(data);
    localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
    if (accountId) {
      localStorage.setItem(accountDataKey(accountId), serialized);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLegacyPortalData(): PortalData | null {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    return hydratePortalDataShape(JSON.parse(raw) as Partial<PortalData>);
  } catch {
    return null;
  }
}

export function bootstrapAccountSession(): {
  account: RegisteredAccount | null;
  data: PortalData;
} {
  const accounts = loadAccounts();
  const sessionId = getActiveSessionAccountId();

  if (sessionId) {
    const found = accounts.find((a) => a.accountId === sessionId);
    if (found) {
      const accountData = loadAccountPortalData(found.accountId);
      return { account: found, data: accountData };
    }
  }

  // Seamless migration for existing users who already completed onboarding before accounts were added
  if (accounts.length === 0) {
    const legacy = loadLegacyPortalData();
    if (
      legacy &&
      legacy.onboardingCompleted &&
      legacy.profile.fullName.trim() &&
      legacy.profile.studentId.trim()
    ) {
      const migrated: RegisteredAccount = {
        accountId: uid('ACC'),
        email: normalizeEmail(legacy.profile.email || ''),
        passwordHash: '',
        hasPassword: false,
        profile: legacy.profile,
        createdAt: new Date().toISOString(),
      };
      saveAccounts([migrated]);
      setActiveSessionAccountId(migrated.accountId);
      saveAccountPortalData(migrated.accountId, legacy);
      return { account: migrated, data: legacy };
    }
  }

  return { account: null, data: createEmptyPortalData() };
}

export function registerAccount(params: {
  email: string;
  password?: string;
  profile: StudentProfile;
  settingsPatch?: Partial<PortalSettings>;
  loadSampleCourses?: boolean;
  setAsActiveSession?: boolean;
  lang?: AppLanguage;
}): { ok: true; account: RegisteredAccount; data: PortalData } | { ok: false; error: string } {
  const lang = params.lang ?? 'vi';
  const cleanEmail = normalizeEmail(params.email);
  const cleanMssv = normalizeStudentId(params.profile.studentId);
  const cleanName = params.profile.fullName.trim();
  const cleanMajor = params.profile.major.trim();
  const rawPassword = (params.password || '').trim();

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Please enter and link a valid email address.'
          : 'Vui lòng nhập và liên kết địa chỉ email hợp lệ.',
    };
  }
  if (!isAllowedStudentEmail(cleanEmail)) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Only Gmail (@gmail.com) or educational (.edu / .edu.vn) emails are accepted.'
          : 'Hệ thống chỉ chấp nhận địa chỉ Gmail (@gmail.com) hoặc Email giáo dục (.edu / .edu.vn).',
    };
  }
  if (rawPassword && rawPassword.length < 6) {
    return { ok: false, error: lang === 'en' ? 'Password must be at least 6 characters.' : 'Mật khẩu cần tối thiểu 6 ký tự.' };
  }
  if (!cleanName || !cleanMssv || !cleanMajor) {
    return { ok: false, error: lang === 'en' ? 'Please enter your Full name, Student ID, and Major.' : 'Vui lòng nhập đầy đủ Họ tên, MSSV và Ngành học.' };
  }

  const accounts = loadAccounts();
  if (accounts.some((a) => a.email === cleanEmail)) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'This email is already linked to an account. Please sign in with this email.'
          : 'Email này đã được liên kết với một tài khoản. Vui lòng chọn đăng nhập bằng email.',
    };
  }
  if (accounts.some((a) => normalizeStudentId(a.profile.studentId) === cleanMssv)) {
    return { ok: false, error: lang === 'en' ? `Student ID ${cleanMssv} already exists in the system.` : `MSSV ${cleanMssv} đã tồn tại trong hệ thống.` };
  }

  const finalProfile: StudentProfile = {
    ...params.profile,
    fullName: cleanName,
    studentId: params.profile.studentId.trim(),
    major: cleanMajor,
    email: cleanEmail,
  };

  const newAccount: RegisteredAccount = {
    accountId: uid('ACC'),
    email: cleanEmail,
    passwordHash: rawPassword ? hashLocalPassword(rawPassword) : '',
    hasPassword: Boolean(rawPassword),
    profile: finalProfile,
    createdAt: new Date().toISOString(),
  };

  const base = params.loadSampleCourses ? createInitialSeedData() : createEmptyPortalData();
  const newData: PortalData = {
    ...base,
    onboardingCompleted: true,
    profile: finalProfile,
    settings: { ...base.settings, ...(params.settingsPatch || {}) },
  };

  const nextAccounts = [...accounts, newAccount];
  saveAccounts(nextAccounts);
  try {
    localStorage.setItem(accountDataKey(newAccount.accountId), JSON.stringify(newData));
  } catch {
    // Ignore storage quota errors
  }

  if (params.setAsActiveSession !== false) {
    setActiveSessionAccountId(newAccount.accountId);
    saveAccountPortalData(newAccount.accountId, newData);
  }

  return { ok: true, account: newAccount, data: newData };
}

export function loginWithEmail(
  email: string,
  _password?: string,
  lang: AppLanguage = 'vi'
): { ok: true; account: RegisteredAccount; data: PortalData } | { ok: false; error: string } {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return {
      ok: false,
      error: lang === 'en' ? 'Please enter a valid linked email address.' : 'Vui lòng nhập email đã liên kết hợp lệ.',
    };
  }

  const accounts = loadAccounts();
  const found = accounts.find((a) => normalizeEmail(a.email) === cleanEmail);
  if (!found) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'This email is not linked to any account yet. Please register first.'
          : 'Email này chưa được liên kết tài khoản nào. Bạn cần đăng ký và liên kết email trước.',
    };
  }

  setActiveSessionAccountId(found.accountId);
  const accountData = loadAccountPortalData(found.accountId);
  saveAccountPortalData(found.accountId, accountData);
  return { ok: true, account: found, data: accountData };
}

export function loginLegacyAccountById(
  accountId: string,
  lang: AppLanguage = 'vi'
): { ok: true; account: RegisteredAccount; data: PortalData } | { ok: false; error: string } {
  const accounts = loadAccounts();
  const found = accounts.find((a) => a.accountId === accountId && !a.hasPassword);
  if (!found) return { ok: false, error: lang === 'en' ? 'Matching local profile not found.' : 'Không tìm thấy hồ sơ cục bộ tương ứng.' };
  setActiveSessionAccountId(found.accountId);
  const accountData = loadAccountPortalData(found.accountId);
  saveAccountPortalData(found.accountId, accountData);
  return { ok: true, account: found, data: accountData };
}

export function loginRememberedAccountById(
  accountId: string,
  lang: AppLanguage = 'vi'
): { ok: true; account: RegisteredAccount; data: PortalData } | { ok: false; error: string } {
  const accounts = loadAccounts();
  const found = accounts.find((a) => a.accountId === accountId);
  if (!found) return { ok: false, error: lang === 'en' ? 'Saved account no longer exists in this browser.' : 'Tài khoản đã lưu không còn tồn tại trên trình duyệt.' };
  setActiveSessionAccountId(found.accountId);
  setRememberedAccountId(found.accountId);
  const accountData = loadAccountPortalData(found.accountId);
  saveAccountPortalData(found.accountId, accountData);
  return { ok: true, account: found, data: accountData };
}

export function activateAccountCredentials(
  accountId: string,
  email: string,
  password: string,
  lang: AppLanguage = 'vi'
): { ok: true; account: RegisteredAccount } | { ok: false; error: string } {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: lang === 'en' ? 'Please enter a valid email address.' : 'Vui lòng nhập email hợp lệ.' };
  }
  if (password.length < 6) {
    return { ok: false, error: lang === 'en' ? 'Password must be at least 6 characters.' : 'Mật khẩu phải có ít nhất 6 ký tự.' };
  }

  const accounts = loadAccounts();
  if (accounts.some((a) => a.accountId !== accountId && a.email === cleanEmail)) {
    return { ok: false, error: lang === 'en' ? 'This email is already used by another account.' : 'Email này đã được sử dụng bởi tài khoản khác.' };
  }

  let updatedAccount: RegisteredAccount | null = null;
  const next = accounts.map((a) => {
    if (a.accountId !== accountId) return a;
    updatedAccount = {
      ...a,
      email: cleanEmail,
      passwordHash: hashLocalPassword(password),
      hasPassword: true,
      profile: {
        ...a.profile,
        email: cleanEmail,
      },
    };
    return updatedAccount;
  });

  if (!updatedAccount) return { ok: false, error: lang === 'en' ? 'Account not found.' : 'Không tìm thấy tài khoản.' };
  saveAccounts(next);
  return { ok: true, account: updatedAccount };
}

export function syncAccountProfile(accountId: string, profile: StudentProfile): RegisteredAccount | null {
  const accounts = loadAccounts();
  const cleanEmail = normalizeEmail(profile.email || '');
  let updated: RegisteredAccount | null = null;
  const next = accounts.map((a) => {
    if (a.accountId !== accountId) return a;
    const emailConflict =
      cleanEmail && accounts.some((other) => other.accountId !== accountId && other.email === cleanEmail);
    const resolvedEmail = a.email ? a.email : emailConflict ? '' : cleanEmail;
    const resolvedStudentId = a.profile.studentId.trim()
      ? a.profile.studentId
      : profile.studentId.trim();
    updated = {
      ...a,
      email: resolvedEmail,
      profile: {
        ...profile,
        studentId: resolvedStudentId,
        email: resolvedEmail,
      },
    };
    return updated;
  });
  saveAccounts(next);

  // Sync display metadata inside friend requests for clarity
  if (updated) {
    const reqs = loadFriendRequests();
    const u = updated as RegisteredAccount;
    const updatedReqs = reqs.map((r) => {
      if (r.fromAccountId === accountId) {
        return {
          ...r,
          fromStudentId: u.profile.studentId,
          fromName: u.profile.fullName,
          fromMajor: u.profile.major,
        };
      }
      if (r.toAccountId === accountId) {
        return {
          ...r,
          toStudentId: u.profile.studentId,
          toName: u.profile.fullName,
          toMajor: u.profile.major,
        };
      }
      return r;
    });
    saveFriendRequests(updatedReqs);
  }

  return updated;
}

export function searchAccountsByMssv(queryText: string, excludeAccountId?: string): RegisteredAccount[] {
  const q = queryText.trim().toLowerCase();
  const accounts = loadAccounts().filter((a) => a.accountId !== excludeAccountId);
  if (!q) return accounts;
  return accounts.filter((a) => {
    const mssv = (a.profile.studentId || '').toLowerCase();
    const name = (a.profile.fullName || '').toLowerCase();
    const major = (a.profile.major || '').toLowerCase();
    return mssv.includes(q) || name.includes(q) || major.includes(q);
  });
}

// ---------------- FRIEND REQUESTS ----------------

export function loadFriendRequests(): FriendRequest[] {
  try {
    const raw = localStorage.getItem(FRIEND_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FriendRequest[]) : [];
  } catch {
    return [];
  }
}

export function saveFriendRequests(list: FriendRequest[]): void {
  try {
    localStorage.setItem(FRIEND_REQUESTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

export function sendFriendRequest(
  fromAccount: RegisteredAccount,
  toAccount: RegisteredAccount,
  lang: AppLanguage = 'vi'
): { ok: true; requests: FriendRequest[]; autoAccepted?: boolean } | { ok: false; error: string } {
  if (fromAccount.accountId === toAccount.accountId) {
    return { ok: false, error: lang === 'en' ? 'You cannot send a friend request to yourself.' : 'Không thể gửi lời mời kết bạn cho chính mình.' };
  }
  const all = loadFriendRequests();
  const existing = all.find(
    (r) =>
      (r.fromAccountId === fromAccount.accountId && r.toAccountId === toAccount.accountId) ||
      (r.fromAccountId === toAccount.accountId && r.toAccountId === fromAccount.accountId)
  );

  const now = new Date().toISOString();
  if (existing) {
    if (existing.status === 'accepted') {
      return { ok: false, error: lang === 'en' ? 'You are already friends.' : 'Hai bạn đã là bạn bè.' };
    }
    if (existing.status === 'pending') {
      if (existing.toAccountId === fromAccount.accountId) {
        // Mutual request: auto-accept
        const next = all.map((r) =>
          r.id === existing.id ? { ...r, status: 'accepted' as const, updatedAt: now } : r
        );
        saveFriendRequests(next);
        return { ok: true, requests: next, autoAccepted: true };
      }
      return { ok: false, error: lang === 'en' ? 'You already sent a friend request to this Student ID.' : 'Bạn đã gửi lời mời kết bạn đến MSSV này rồi.' };
    }
    // Re-send if previously declined
    const next = all.map((r) =>
      r.id === existing.id
        ? {
            ...r,
            fromAccountId: fromAccount.accountId,
            fromStudentId: fromAccount.profile.studentId,
            fromName: fromAccount.profile.fullName,
            fromMajor: fromAccount.profile.major,
            toAccountId: toAccount.accountId,
            toStudentId: toAccount.profile.studentId,
            toName: toAccount.profile.fullName,
            toMajor: toAccount.profile.major,
            status: 'pending' as const,
            updatedAt: now,
          }
        : r
    );
    saveFriendRequests(next);
    return { ok: true, requests: next };
  }

  const created: FriendRequest = {
    id: uid('FRQ'),
    fromAccountId: fromAccount.accountId,
    fromStudentId: fromAccount.profile.studentId,
    fromName: fromAccount.profile.fullName,
    fromMajor: fromAccount.profile.major,
    toAccountId: toAccount.accountId,
    toStudentId: toAccount.profile.studentId,
    toName: toAccount.profile.fullName,
    toMajor: toAccount.profile.major,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  const next = [created, ...all];
  saveFriendRequests(next);
  return { ok: true, requests: next };
}

export function respondFriendRequest(
  requestId: string,
  decision: 'accepted' | 'declined'
): FriendRequest[] {
  const all = loadFriendRequests();
  const now = new Date().toISOString();
  const next = all.map((r) =>
    r.id === requestId ? { ...r, status: decision, updatedAt: now } : r
  );
  saveFriendRequests(next);
  return next;
}

export function removeFriendOrRequest(requestId: string): FriendRequest[] {
  const next = loadFriendRequests().filter((r) => r.id !== requestId);
  saveFriendRequests(next);
  return next;
}

export function getFriendsForAccount(
  accountId: string,
  accounts: RegisteredAccount[],
  requests: FriendRequest[]
): { request: FriendRequest; friend: RegisteredAccount }[] {
  const accMap = new Map(accounts.map((a) => [a.accountId, a]));
  const result: { request: FriendRequest; friend: RegisteredAccount }[] = [];

  requests.forEach((r) => {
    if (r.status !== 'accepted') return;
    if (r.fromAccountId === accountId) {
      const f = accMap.get(r.toAccountId);
      if (f) result.push({ request: r, friend: f });
    } else if (r.toAccountId === accountId) {
      const f = accMap.get(r.fromAccountId);
      if (f) result.push({ request: r, friend: f });
    }
  });
  return result;
}

// ---------------- SHARED ITEMS & SHARE CODES ----------------

export function loadSharedItems(): SharedItemRecord[] {
  try {
    const raw = localStorage.getItem(SHARES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SharedItemRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSharedItems(items: SharedItemRecord[]): void {
  try {
    localStorage.setItem(SHARES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function createShareToFriends(params: {
  fromAccount: RegisteredAccount;
  toAccounts: RegisteredAccount[];
  kind: SharedPayloadKind;
  title: string;
  subtitle: string;
  message?: string;
  courseCodeHint?: string;
  courseNameHint?: string;
  material?: SharedItemRecord['material'];
  quiz?: SharedItemRecord['quiz'];
  quizQuestions?: SharedItemRecord['quizQuestions'];
  courseBundle?: SharedCourseBundle;
}): SharedItemRecord[] {
  const existing = loadSharedItems();
  const now = new Date().toISOString();
  const createdRecords: SharedItemRecord[] = params.toAccounts.map((toAcc) => ({
    shareId: uid('SHR'),
    kind: params.kind,
    title: params.title,
    subtitle: params.subtitle,
    message: params.message?.trim() || undefined,
    fromAccountId: params.fromAccount.accountId,
    fromStudentId: params.fromAccount.profile.studentId,
    fromName: params.fromAccount.profile.fullName,
    toAccountId: toAcc.accountId,
    toStudentId: toAcc.profile.studentId,
    toName: toAcc.profile.fullName,
    courseCodeHint: params.courseCodeHint,
    courseNameHint: params.courseNameHint,
    material: params.material,
    quiz: params.quiz,
    quizQuestions: params.quizQuestions,
    courseBundle: params.courseBundle,
    status: 'unread',
    createdAt: now,
  }));

  const next = [...createdRecords, ...existing];
  saveSharedItems(next);
  return next;
}

export function markShareImported(shareId: string): SharedItemRecord[] {
  const next = loadSharedItems().map((s) =>
    s.shareId === shareId ? { ...s, status: 'imported' as const } : s
  );
  saveSharedItems(next);
  return next;
}

export function deleteShareRecord(shareId: string): SharedItemRecord[] {
  const next = loadSharedItems().filter((s) => s.shareId !== shareId);
  saveSharedItems(next);
  return next;
}

export interface PortableSharePayload {
  v: 1;
  kind: SharedPayloadKind;
  title: string;
  subtitle: string;
  message?: string;
  fromStudentId?: string;
  fromName?: string;
  courseCodeHint?: string;
  courseNameHint?: string;
  material?: SharedItemRecord['material'];
  quiz?: SharedItemRecord['quiz'];
  quizQuestions?: SharedItemRecord['quizQuestions'];
  courseBundle?: SharedCourseBundle;
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeShareCode(payload: PortableSharePayload): string {
  const json = JSON.stringify(payload);
  return `UEHSHARE1:${utf8ToBase64(json)}`;
}

export function decodeShareCode(
  rawCode: string,
  lang: AppLanguage = 'vi'
): { ok: true; payload: PortableSharePayload } | { ok: false; error: string } {
  const trimmed = rawCode.trim();
  if (!trimmed) {
    return { ok: false, error: lang === 'en' ? 'Please paste a share code into the input box.' : 'Vui lòng dán mã chia sẻ vào ô nhập liệu.' };
  }
  try {
    const body = trimmed.startsWith('UEHSHARE1:') ? trimmed.slice('UEHSHARE1:'.length).trim() : trimmed;
    const jsonStr = body.startsWith('{') ? body : base64ToUtf8(body);
    const parsed = JSON.parse(jsonStr) as PortableSharePayload;
    if (!parsed || !parsed.kind || !parsed.title) {
      return { ok: false, error: lang === 'en' ? 'Share code is invalid or missing data.' : 'Mã chia sẻ không hợp lệ hoặc bị thiếu dữ liệu.' };
    }
    return { ok: true, payload: parsed };
  } catch {
    return { ok: false, error: lang === 'en' ? 'Unable to decode. Please check the full UEHSHARE1 code.' : 'Không thể giải mã. Vui lòng kiểm tra lại đúng toàn bộ mã UEHSHARE1.' };
  }
}
