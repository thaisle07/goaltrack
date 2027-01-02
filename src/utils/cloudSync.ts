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
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import type { AppLanguage } from './i18n';
import { hydratePortalDataShape, isAllowedStudentEmail, normalizeEmail, normalizeStudentId } from './socialStore';
import { createEmptyPortalData, createInitialSeedData, uid } from './uehGrading';

interface ProfileRow {
  id: string;
  email: string;
  student_id: string;
  full_name: string;
  major: string;
  class_name: string;
  cohort: string;
  faculty: string;
  onboarding_completed: boolean;
  created_at: string;
}

interface FriendRequestRow {
  id: string;
  from_user_id: string;
  from_student_id: string;
  from_name: string;
  from_major: string;
  to_user_id: string;
  to_student_id: string;
  to_name: string;
  to_major: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  updated_at: string;
}

interface SharedItemRow {
  share_id: string;
  kind: SharedPayloadKind;
  title: string;
  subtitle: string;
  message: string | null;
  from_user_id: string;
  from_student_id: string;
  from_name: string;
  to_user_id: string;
  to_student_id: string;
  to_name: string;
  course_code_hint: string | null;
  course_name_hint: string | null;
  payload: {
    material?: SharedItemRecord['material'];
    quiz?: SharedItemRecord['quiz'];
    quizQuestions?: SharedItemRecord['quizQuestions'];
    courseBundle?: SharedCourseBundle;
  } | null;
  status: 'unread' | 'imported';
  created_at: string;
}

function mapProfileRowToAccount(row: ProfileRow): RegisteredAccount {
  return {
    accountId: row.id,
    email: normalizeEmail(row.email || ''),
    passwordHash: '',
    hasPassword: false,
    profile: {
      fullName: row.full_name || '',
      studentId: row.student_id || '',
      major: row.major || '',
      className: row.class_name || '',
      cohort: row.cohort || '',
      email: normalizeEmail(row.email || ''),
      faculty: row.faculty || '',
    },
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapFriendRequestRow(row: FriendRequestRow): FriendRequest {
  return {
    id: row.id,
    fromAccountId: row.from_user_id,
    fromStudentId: row.from_student_id,
    fromName: row.from_name,
    fromMajor: row.from_major,
    toAccountId: row.to_user_id,
    toStudentId: row.to_student_id,
    toName: row.to_name,
    toMajor: row.to_major,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSharedItemRow(row: SharedItemRow): SharedItemRecord {
  const payload = row.payload || {};
  return {
    shareId: row.share_id,
    kind: row.kind,
    title: row.title,
    subtitle: row.subtitle,
    message: row.message || undefined,
    fromAccountId: row.from_user_id,
    fromStudentId: row.from_student_id,
    fromName: row.from_name,
    toAccountId: row.to_user_id,
    toStudentId: row.to_student_id,
    toName: row.to_name,
    courseCodeHint: row.course_code_hint || undefined,
    courseNameHint: row.course_name_hint || undefined,
    material: payload.material,
    quiz: payload.quiz,
    quizQuestions: payload.quizQuestions,
    courseBundle: payload.courseBundle,
    status: row.status,
    createdAt: row.created_at,
  };
}

export interface CloudBootstrapResult {
  account: RegisteredAccount | null;
  data: PortalData;
  onboardingCompleted: boolean;
  allAccounts: RegisteredAccount[];
  friendRequests: FriendRequest[];
  sharedItems: SharedItemRecord[];
}

export async function loadCloudSessionState(
  userId: string,
  userEmail: string
): Promise<CloudBootstrapResult> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured');
  }

  const [ownProfileRes, portalDataRes, allProfilesRes, friendReqRes, sharedRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('portal_data').select('data').eq('user_id', userId).maybeSingle(),
    supabase.from('profiles').select('*').eq('onboarding_completed', true).limit(1000),
    supabase
      .from('friend_requests')
      .select('*')
      .or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`)
      .order('updated_at', { ascending: false }),
    supabase
      .from('shared_items')
      .select('*')
      .or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`)
      .order('created_at', { ascending: false }),
  ]);

  if (ownProfileRes.error) {
    throw new Error(ownProfileRes.error.message);
  }

  const ownRow = (ownProfileRes.data as ProfileRow | null) || null;
  const allAccounts = Array.isArray(allProfilesRes.data)
    ? (allProfilesRes.data as ProfileRow[]).map(mapProfileRowToAccount)
    : [];
  const friendRequests = Array.isArray(friendReqRes.data)
    ? (friendReqRes.data as FriendRequestRow[]).map(mapFriendRequestRow)
    : [];
  const sharedItems = Array.isArray(sharedRes.data)
    ? (sharedRes.data as SharedItemRow[]).map(mapSharedItemRow)
    : [];

  if (!ownRow || !ownRow.onboarding_completed) {
    return {
      account: null,
      data: createEmptyPortalData(),
      onboardingCompleted: false,
      allAccounts,
      friendRequests,
      sharedItems,
    };
  }

  const account = mapProfileRowToAccount({
    ...ownRow,
    email: ownRow.email || userEmail,
  });

  const rawPortal = (portalDataRes.data as { data?: Partial<PortalData> } | null)?.data;
  const hydrated = hydratePortalDataShape(rawPortal);
  hydrated.onboardingCompleted = true;
  hydrated.profile = {
    ...hydrated.profile,
    ...account.profile,
    email: account.email,
  };

  return {
    account,
    data: hydrated,
    onboardingCompleted: true,
    allAccounts,
    friendRequests,
    sharedItems,
  };
}

export async function registerCloudAccount(params: {
  userId: string;
  email: string;
  profile: StudentProfile;
  settingsPatch: Partial<PortalSettings>;
  loadSampleCourses: boolean;
  lang?: AppLanguage;
}): Promise<{ ok: true; account: RegisteredAccount; data: PortalData } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }

  const lang = params.lang ?? 'vi';
  const cleanEmail = normalizeEmail(params.email);
  const cleanMssv = normalizeStudentId(params.profile.studentId);
  const cleanName = params.profile.fullName.trim();
  const cleanMajor = params.profile.major.trim();

  if (!isAllowedStudentEmail(cleanEmail)) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Only Gmail (@gmail.com) or educational (.edu / .edu.vn) emails are accepted.'
          : 'Hệ thống chỉ chấp nhận địa chỉ Gmail (@gmail.com) hoặc Email giáo dục (.edu / .edu.vn).',
    };
  }

  if (!cleanName || !cleanMssv || !cleanMajor) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Please enter your Full Name, Student ID, and Major.'
          : 'Vui lòng nhập đầy đủ Họ tên, MSSV và Ngành học.',
    };
  }

  const { data: dupRows } = await supabase
    .from('profiles')
    .select('id, student_id')
    .ilike('student_id', cleanMssv)
    .neq('id', params.userId)
    .limit(1);

  if (Array.isArray(dupRows) && dupRows.length > 0) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? `Student ID ${cleanMssv} already exists in the system.`
          : `MSSV ${cleanMssv} đã tồn tại trên hệ thống. Vui lòng kiểm tra lại đúng MSSV của bạn.`,
    };
  }

  const finalProfile: StudentProfile = {
    fullName: cleanName,
    studentId: params.profile.studentId.trim(),
    major: cleanMajor,
    className: params.profile.className.trim(),
    cohort: params.profile.cohort.trim(),
    email: cleanEmail,
    faculty: params.profile.faculty.trim(),
  };

  const now = new Date().toISOString();
  const { data: upsertedProfile, error: profileErr } = await supabase
    .from('profiles')
    .upsert(
      {
        id: params.userId,
        email: cleanEmail,
        student_id: finalProfile.studentId,
        full_name: finalProfile.fullName,
        major: finalProfile.major,
        class_name: finalProfile.className,
        cohort: finalProfile.cohort,
        faculty: finalProfile.faculty,
        onboarding_completed: true,
        updated_at: now,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (profileErr) {
    const isDuplicate = profileErr.code === '23505';
    return {
      ok: false,
      error: isDuplicate
        ? lang === 'en'
          ? `Student ID ${cleanMssv} or email is already registered.`
          : `MSSV ${cleanMssv} hoặc email đã tồn tại trong hệ thống.`
        : profileErr.message,
    };
  }

  const base = params.loadSampleCourses ? createInitialSeedData() : createEmptyPortalData();
  const newData: PortalData = {
    ...base,
    onboardingCompleted: true,
    profile: finalProfile,
    settings: { ...base.settings, ...(params.settingsPatch || {}) },
  };

  const { error: dataErr } = await supabase.from('portal_data').upsert(
    {
      user_id: params.userId,
      data: newData,
      updated_at: now,
    },
    { onConflict: 'user_id' }
  );

  if (dataErr) {
    return { ok: false, error: dataErr.message };
  }

  const account = mapProfileRowToAccount(upsertedProfile as ProfileRow);
  return { ok: true, account, data: newData };
}

export async function saveCloudPortalData(userId: string, portalData: PortalData): Promise<void> {
  if (!isSupabaseConfigured || !supabase || !userId) return;
  try {
    await supabase.from('portal_data').upsert(
      {
        user_id: userId,
        data: portalData,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
  } catch {
    // Ignore transient offline save issues; local backup keeps edits safe
  }
}

export async function syncCloudProfile(
  userId: string,
  profile: StudentProfile
): Promise<RegisteredAccount | null> {
  if (!isSupabaseConfigured || !supabase || !userId) return null;
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: profile.fullName.trim(),
      student_id: profile.studentId.trim(),
      major: profile.major.trim(),
      class_name: profile.className.trim(),
      cohort: profile.cohort.trim(),
      faculty: profile.faculty.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
    .select('*')
    .single();
  if (error || !data) return null;
  return mapProfileRowToAccount(data as ProfileRow);
}

export async function refreshCloudSocialState(userId: string): Promise<{
  allAccounts: RegisteredAccount[];
  friendRequests: FriendRequest[];
  sharedItems: SharedItemRecord[];
} | null> {
  if (!isSupabaseConfigured || !supabase || !userId) return null;
  const [profilesRes, friendRes, shareRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('onboarding_completed', true).limit(1000),
    supabase
      .from('friend_requests')
      .select('*')
      .or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`)
      .order('updated_at', { ascending: false }),
    supabase
      .from('shared_items')
      .select('*')
      .or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`)
      .order('created_at', { ascending: false }),
  ]);

  return {
    allAccounts: Array.isArray(profilesRes.data)
      ? (profilesRes.data as ProfileRow[]).map(mapProfileRowToAccount)
      : [],
    friendRequests: Array.isArray(friendRes.data)
      ? (friendRes.data as FriendRequestRow[]).map(mapFriendRequestRow)
      : [],
    sharedItems: Array.isArray(shareRes.data)
      ? (shareRes.data as SharedItemRow[]).map(mapSharedItemRow)
      : [],
  };
}

export async function sendCloudFriendRequest(
  fromAccount: RegisteredAccount,
  toAccount: RegisteredAccount,
  existingRequests: FriendRequest[],
  lang: AppLanguage = 'vi'
): Promise<{ ok: true; autoAccepted?: boolean } | { ok: false; error: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  if (fromAccount.accountId === toAccount.accountId) {
    return {
      ok: false,
      error: lang === 'en' ? 'You cannot send a friend request to yourself.' : 'Không thể gửi lời mời kết bạn cho chính mình.',
    };
  }

  const existing = existingRequests.find(
    (r) =>
      (r.fromAccountId === fromAccount.accountId && r.toAccountId === toAccount.accountId) ||
      (r.fromAccountId === toAccount.accountId && r.toAccountId === fromAccount.accountId)
  );
  const now = new Date().toISOString();

  if (existing) {
    if (existing.status === 'accepted') {
      return {
        ok: false,
        error: lang === 'en' ? 'You are already friends.' : 'Hai bạn đã là bạn bè.',
      };
    }
    if (existing.status === 'pending' && existing.toAccountId === fromAccount.accountId) {
      await supabase
        .from('friend_requests')
        .update({ status: 'accepted', updated_at: now })
        .eq('id', existing.id);
      return { ok: true, autoAccepted: true };
    }
    if (existing.status === 'pending') {
      return {
        ok: false,
        error:
          lang === 'en'
            ? 'You already sent a friend request to this Student ID.'
            : 'Bạn đã gửi lời mời kết bạn đến MSSV này rồi.',
      };
    }
    await supabase
      .from('friend_requests')
      .update({
        from_user_id: fromAccount.accountId,
        from_student_id: fromAccount.profile.studentId,
        from_name: fromAccount.profile.fullName,
        from_major: fromAccount.profile.major,
        to_user_id: toAccount.accountId,
        to_student_id: toAccount.profile.studentId,
        to_name: toAccount.profile.fullName,
        to_major: toAccount.profile.major,
        status: 'pending',
        updated_at: now,
      })
      .eq('id', existing.id);
    return { ok: true };
  }

  const { error } = await supabase.from('friend_requests').insert({
    id: uid('FRQ'),
    from_user_id: fromAccount.accountId,
    from_student_id: fromAccount.profile.studentId,
    from_name: fromAccount.profile.fullName,
    from_major: fromAccount.profile.major,
    to_user_id: toAccount.accountId,
    to_student_id: toAccount.profile.studentId,
    to_name: toAccount.profile.fullName,
    to_major: toAccount.profile.major,
    status: 'pending',
    created_at: now,
    updated_at: now,
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function respondCloudFriendRequest(
  requestId: string,
  decision: 'accepted' | 'declined'
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase
    .from('friend_requests')
    .update({ status: decision, updated_at: new Date().toISOString() })
    .eq('id', requestId);
}

export async function removeCloudFriendRequest(requestId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('friend_requests').delete().eq('id', requestId);
}

export async function createCloudShares(params: {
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
}): Promise<void> {
  if (!isSupabaseConfigured || !supabase || params.toAccounts.length === 0) return;
  const now = new Date().toISOString();
  const rows = params.toAccounts.map((toAcc) => ({
    share_id: uid('SHR'),
    kind: params.kind,
    title: params.title,
    subtitle: params.subtitle,
    message: params.message?.trim() || null,
    from_user_id: params.fromAccount.accountId,
    from_student_id: params.fromAccount.profile.studentId,
    from_name: params.fromAccount.profile.fullName,
    to_user_id: toAcc.accountId,
    to_student_id: toAcc.profile.studentId,
    to_name: toAcc.profile.fullName,
    course_code_hint: params.courseCodeHint || null,
    course_name_hint: params.courseNameHint || null,
    payload: {
      material: params.material,
      quiz: params.quiz,
      quizQuestions: params.quizQuestions,
      courseBundle: params.courseBundle,
    },
    status: 'unread',
    created_at: now,
  }));
  await supabase.from('shared_items').insert(rows);
}

export async function markCloudShareImported(shareId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('shared_items').update({ status: 'imported' }).eq('share_id', shareId);
}

export async function deleteCloudShare(shareId: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('shared_items').delete().eq('share_id', shareId);
}
