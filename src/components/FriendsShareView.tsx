import React, { useEffect, useMemo, useState } from 'react';
import {
  Inbox,
  MessageCircle,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  FriendRequest,
  PortalData,
  RegisteredAccount,
  SharedItemRecord,
} from '../types/academic';
import { formatDateTimeVN } from '../utils/quizParser';
import { decodeShareCode, PortableSharePayload } from '../utils/socialStore';
import { formatCourseDisplayName, getInitials } from '../utils/uehGrading';
import { FloatingMenu } from './FloatingMenu';
import { MoodleActivityIcon, MoodleBlockHeader, MoodleDropdown, MoodleNavigationBlock } from './MoodleBlocks';
import { MoodleFriendsBlockIcon } from './MoodleIcons';
import { useAppLanguage } from '../utils/i18n';

export interface ImportShareDestination {
  mode: 'existing_course' | 'new_course';
  courseId?: string;
  sectionName?: string;
  newCourseCode?: string;
  newCourseName?: string;
}

interface FriendsShareViewProps {
  data: PortalData;
  activeAccount: RegisteredAccount;
  allAccounts: RegisteredAccount[];
  friendRequests: FriendRequest[];
  sharedItems: SharedItemRecord[];
  onGoDashboard: () => void;
  onOpenCourses: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenCourseGrades: (courseId: string) => void;
  onOpenCourseSection: (courseId: string, sectionName: string) => void;
  onOpenQuiz: (quizId: string) => void;
  onOpenSchedule: () => void;
  onOpenMaterials?: () => void;
  onOpenLecturers: () => void;
  onOpenSettings: () => void;
  onSendFriendRequest: (toAccount: RegisteredAccount) => void;
  onRespondFriendRequest: (requestId: string, decision: 'accepted' | 'declined') => void;
  onRemoveFriendOrRequest: (requestId: string) => void;
  onImportSharedItem: (
    item: PortableSharePayload,
    dest: ImportShareDestination,
    shareIdToMark?: string
  ) => void;
  onDeleteShareRecord: (shareId: string) => void;
  onActivateCredentials: (email: string, password: string) => { ok: boolean; error?: string };
  onRegisterAdditionalAccount: (payload: {
    email: string;
    password: string;
    fullName: string;
    studentId: string;
    major: string;
    className: string;
    cohort: string;
    switchAfterCreate: boolean;
  }) => { ok: boolean; error?: string };
  onSwitchAccount: (accountId: string) => void;
  onLogout: () => void;
  onOpenChatWithFriend?: (friend: RegisteredAccount) => void;
}

export function FriendsShareView({
  data,
  activeAccount,
  allAccounts,
  friendRequests,
  sharedItems,
  onGoDashboard,
  onOpenCourses,
  onOpenCourse,
  onOpenCourseGrades,
  onOpenCourseSection,
  onOpenQuiz,
  onOpenSchedule,
  onOpenMaterials,
  onOpenLecturers,
  onOpenSettings,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriendOrRequest,
  onImportSharedItem,
  onDeleteShareRecord,
  onActivateCredentials,
  onRegisterAdditionalAccount,
  onSwitchAccount,
  onLogout,
  onOpenChatWithFriend,
}: FriendsShareViewProps) {
  const { lang, tr } = useAppLanguage();
  const [subTab, setSubTab] = useState<'directory' | 'inbox' | 'code'>('directory');
  const [inboxMode, setInboxMode] = useState<'received' | 'sent'>('received');
  const [mssvQuery, setMssvQuery] = useState('');

  // Activate email/password inline modal for legacy migrated profile
  const [activateOpen, setActivateOpen] = useState(false);
  const [actEmail, setActEmail] = useState(activeAccount.email || '');
  const [actPassword, setActPassword] = useState('');
  const [actConfirm, setActConfirm] = useState('');
  const [actError, setActError] = useState('');

  // Quick register another account modal (for easy multi-account testing on same browser)
  const [addAccModalOpen, setAddAccModalOpen] = useState(false);
  const [newAccEmail, setNewAccEmail] = useState('');
  const [newAccPassword, setNewAccPassword] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccMssv, setNewAccMssv] = useState('');
  const [newAccMajor, setNewAccMajor] = useState('');
  const [newAccClass, setNewAccClass] = useState('');
  const [newAccCohort, setNewAccCohort] = useState('');
  const [newAccSwitch, setNewAccSwitch] = useState(false);
  const [newAccError, setNewAccError] = useState('');

  // Share import destination picker state
  const [importTargetShareId, setImportTargetShareId] = useState<string | null>(null);
  const [destMode, setDestMode] = useState<'existing_course' | 'new_course'>(
    data.courses.length > 0 ? 'existing_course' : 'new_course'
  );
  const [destCourseId, setDestCourseId] = useState<string>(data.courses[0]?.Course_ID || '');
  const [destSectionName, setDestSectionName] = useState<string>('Chung');
  const [destNewCode, setDestNewCode] = useState('');
  const [destNewName, setDestNewName] = useState('');

  // Portable Share Code import state
  const [rawCodeInput, setRawCodeInput] = useState('');
  const [decodedCode, setDecodedCode] = useState<PortableSharePayload | null>(null);
  const [codeError, setCodeError] = useState('');

  const otherAccounts = useMemo(
    () => allAccounts.filter((a) => a.accountId !== activeAccount.accountId),
    [allAccounts, activeAccount.accountId]
  );

  const searchMatches = useMemo(() => {
    const q = mssvQuery.trim().toLowerCase();
    if (!q) return otherAccounts;
    return otherAccounts.filter(
      (a) =>
        a.profile.studentId.toLowerCase().includes(q) ||
        a.profile.fullName.toLowerCase().includes(q) ||
        a.profile.major.toLowerCase().includes(q)
    );
  }, [otherAccounts, mssvQuery]);

  const accMap = useMemo(
    () => new Map(allAccounts.map((a) => [a.accountId, a])),
    [allAccounts]
  );

  const incomingRequests = useMemo(
    () =>
      friendRequests.filter(
        (r) => r.toAccountId === activeAccount.accountId && r.status === 'pending'
      ),
    [friendRequests, activeAccount.accountId]
  );

  const outgoingRequests = useMemo(
    () =>
      friendRequests.filter(
        (r) => r.fromAccountId === activeAccount.accountId && r.status === 'pending'
      ),
    [friendRequests, activeAccount.accountId]
  );

  const friendsList = useMemo(() => {
    const list: { request: FriendRequest; friend: RegisteredAccount }[] = [];
    friendRequests.forEach((r) => {
      if (r.status !== 'accepted') return;
      if (r.fromAccountId === activeAccount.accountId) {
        const f = accMap.get(r.toAccountId);
        if (f) list.push({ request: r, friend: f });
      } else if (r.toAccountId === activeAccount.accountId) {
        const f = accMap.get(r.fromAccountId);
        if (f) list.push({ request: r, friend: f });
      }
    });
    return list;
  }, [friendRequests, accMap, activeAccount.accountId]);

  const incomingShares = useMemo(
    () => sharedItems.filter((s) => s.toAccountId === activeAccount.accountId),
    [sharedItems, activeAccount.accountId]
  );

  const outgoingShares = useMemo(
    () => sharedItems.filter((s) => s.fromAccountId === activeAccount.accountId),
    [sharedItems, activeAccount.accountId]
  );

  const unreadShareCount = useMemo(
    () => incomingShares.filter((s) => s.status === 'unread').length,
    [incomingShares]
  );

  const getRelationWith = (otherId: string) => {
    const rel = friendRequests.find(
      (r) =>
        (r.fromAccountId === activeAccount.accountId && r.toAccountId === otherId) ||
        (r.fromAccountId === otherId && r.toAccountId === activeAccount.accountId)
    );
    return rel || null;
  };

  const openImportPicker = (item: {
    shareId?: string;
    kind: PortableSharePayload['kind'];
    title: string;
    courseCodeHint?: string;
    courseNameHint?: string;
    material?: PortableSharePayload['material'];
    quiz?: PortableSharePayload['quiz'];
  }) => {
    const defaultMode: 'existing_course' | 'new_course' =
      item.kind === 'course' || data.courses.length === 0 ? 'new_course' : 'existing_course';
    setImportTargetShareId(item.shareId || '__CODE__');
    setDestMode(defaultMode);
    setDestCourseId(data.courses[0]?.Course_ID || '');
    setDestSectionName(
      item.material?.Topic_Name || item.quiz?.Section_Name || 'Chung'
    );
    setDestNewCode(item.courseCodeHint || '');
    setDestNewName(item.courseNameHint || item.title);
  };

  const getCourseSectionOptions = (courseId: string): string[] => {
    const set = new Set<string>(['Chung']);
    (data.courseTopics || [])
      .filter((t) => t.Course_ID === courseId)
      .forEach((t) => set.add(t.Title));
    (data.courseMaterials || [])
      .filter((m) => m.Course_ID === courseId && m.Topic_Name)
      .forEach((m) => set.add(m.Topic_Name));
    (data.quizzes || [])
      .filter((q) => q.Course_ID === courseId && q.Section_Name)
      .forEach((q) => set.add(q.Section_Name));
    return Array.from(set);
  };

  const handleConfirmActivate = (e: React.FormEvent) => {
    e.preventDefault();
    setActError('');
    if (actPassword !== actConfirm) {
      setActError(tr('Mật khẩu xác nhận không khớp.', 'Confirmation password does not match.'));
      return;
    }
    const res = onActivateCredentials(actEmail, actPassword);
    if (!res.ok) {
      setActError(res.error || tr('Không thể kích hoạt tài khoản.', 'Could not activate account.'));
      return;
    }
    setActivateOpen(false);
    setActPassword('');
    setActConfirm('');
  };

  const handleCreateOtherAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setNewAccError('');
    const res = onRegisterAdditionalAccount({
      email: newAccEmail,
      password: newAccPassword,
      fullName: newAccName,
      studentId: newAccMssv,
      major: newAccMajor,
      className: newAccClass,
      cohort: newAccCohort,
      switchAfterCreate: newAccSwitch,
    });
    if (!res.ok) {
      setNewAccError(res.error || tr('Không thể tạo tài khoản.', 'Could not create account.'));
      return;
    }
    setAddAccModalOpen(false);
    setNewAccEmail('');
    setNewAccPassword('');
    setNewAccName('');
    setNewAccMssv('');
    setNewAccMajor('');
    setNewAccClass('');
    setNewAccCohort('');
  };

  const handleDecodeCode = () => {
    setCodeError('');
    const res = decodeShareCode(rawCodeInput, lang);
    if (!res.ok) {
      setDecodedCode(null);
      setCodeError(res.error);
      return;
    }
    setDecodedCode(res.payload);
    openImportPicker({
      kind: res.payload.kind,
      title: res.payload.title,
      courseCodeHint: res.payload.courseCodeHint,
      courseNameHint: res.payload.courseNameHint,
      material: res.payload.material,
      quiz: res.payload.quiz,
    });
  };

  const renderDestinationPicker = (
    payload: PortableSharePayload,
    shareIdToMark?: string
  ) => (
    <div className="mt-3 p-3.5 bg-[#F8FAFA] dark:bg-slate-800/60 border border-[#BCE0DC] dark:border-teal-800 space-y-3 text-xs rounded-[1.5px]">
      <div className="font-bold text-[#005F69] dark:text-teal-300">
        {tr('Chọn nơi lưu vào học phần của bạn', 'Choose where to save in your courses')}
      </div>

      <div className="flex flex-wrap gap-3">
        {payload.kind !== 'course' && (
          <label
            htmlFor={`friends-dest-existing-${shareIdToMark || 'code'}`}
            className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
          >
            <input
              id={`friends-dest-existing-${shareIdToMark || 'code'}`}
              type="radio"
              name={`destMode-${shareIdToMark || 'code'}`}
              checked={destMode === 'existing_course'}
              disabled={data.courses.length === 0}
              onChange={() => setDestMode('existing_course')}
              className="accent-[#0075FF] cursor-pointer"
            />
            <span>{tr('Lưu vào khóa học hiện có', 'Save to existing course')}</span>
          </label>
        )}
        <label
          htmlFor={`friends-dest-new-${shareIdToMark || 'code'}`}
          className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
        >
          <input
            id={`friends-dest-new-${shareIdToMark || 'code'}`}
            type="radio"
            name={`destMode-${shareIdToMark || 'code'}`}
            checked={destMode === 'new_course'}
            onChange={() => setDestMode('new_course')}
            className="accent-[#0075FF] cursor-pointer"
          />
          <span>{tr('Tạo thành khóa học mới', 'Create as a new course')}</span>
        </label>
      </div>

      {destMode === 'existing_course' && data.courses.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor={`friends-dest-course-${shareIdToMark || 'code'}`}
              className="block font-semibold mb-1"
            >
              {tr('Khóa học đích', 'Target course')}
            </label>
            <select
              id={`friends-dest-course-${shareIdToMark || 'code'}`}
              name="destCourseId"
              value={destCourseId}
              onChange={(e) => setDestCourseId(e.target.value)}
              className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
            >
              {data.courses.map((c) => (
                <option key={c.Course_ID} value={c.Course_ID}>
                  {formatCourseDisplayName(c)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`friends-dest-section-${shareIdToMark || 'code'}`}
              className="block font-semibold mb-1"
            >
              {tr('Tiểu mục / Chương', 'Section / Topic')}
            </label>
            <input
              id={`friends-dest-section-${shareIdToMark || 'code'}`}
              name="destSectionName"
              type="text"
              autoComplete="off"
              list={`sec-opts-${shareIdToMark || 'code'}`}
              value={destSectionName}
              onChange={(e) => setDestSectionName(e.target.value)}
              placeholder={tr('Chung', 'General')}
              className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
            />
            <datalist id={`sec-opts-${shareIdToMark || 'code'}`}>
              {getCourseSectionOptions(destCourseId).map((sec) => (
                <option key={sec} value={sec} />
              ))}
            </datalist>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label
              htmlFor={`friends-dest-new-code-${shareIdToMark || 'code'}`}
              className="block font-semibold mb-1"
            >
              {tr('Mã lớp học phần', 'Course code')}
            </label>
            <input
              id={`friends-dest-new-code-${shareIdToMark || 'code'}`}
              name="destNewCode"
              type="text"
              autoComplete="off"
              value={destNewCode}
              onChange={(e) => setDestNewCode(e.target.value)}
              placeholder="VD: 26C1ACC50700102"
              className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor={`friends-dest-new-name-${shareIdToMark || 'code'}`}
              className="block font-semibold mb-1"
            >
              {tr('Tên khóa học mới', 'New course name')}
            </label>
            <input
              id={`friends-dest-new-name-${shareIdToMark || 'code'}`}
              name="destNewName"
              type="text"
              autoComplete="off"
              value={destNewName}
              onChange={(e) => setDestNewName(e.target.value)}
              placeholder={tr('Tên học phần', 'Course name')}
              className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
            />
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => setImportTargetShareId(null)}
          className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 font-semibold transition-colors cursor-pointer"
        >
          {tr('Đóng', 'Close')}
        </button>
        <button
          type="button"
          onClick={() => {
            onImportSharedItem(
              payload,
              {
                mode: destMode,
                courseId: destCourseId,
                sectionName: destSectionName.trim() || 'Chung',
                newCourseCode: destNewCode.trim(),
                newCourseName: destNewName.trim() || payload.courseNameHint || payload.title,
              },
              shareIdToMark
            );
            setImportTargetShareId(null);
            if (!shareIdToMark) {
              setDecodedCode(null);
              setRawCodeInput('');
            }
          }}
          className="px-4 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-bold transition-colors cursor-pointer"
        >
          {tr('Xác nhận lưu vào học phần', 'Confirm & Save to Course')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT 9 COLS (no overflow-hidden so friend/share dropdown menus never clip) */}
      <div className="lg:col-span-9 space-y-5">
        <div className="bg-white rounded-[1.5px]">
          <MoodleBlockHeader
            title={tr('Bạn bè theo MSSV', 'Friends by Student ID')}
            moodleIcon={<MoodleFriendsBlockIcon className="w-7 h-7" />}
            asH1
            right={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddAccModalOpen(true)}
                  className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] bg-white hover:border-[#005F69] hover:text-[#005F69] text-xs font-semibold text-[#333333] transition-colors cursor-pointer"
                >
                  {tr('Tạo / Đổi tài khoản', 'Create / Switch account')}
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {tr('Đăng xuất', 'Sign out')}
                </button>
              </div>
            }
          />

          {/* Active Student Identity Strip */}
          <div className="px-4 sm:px-5 py-3 border-b border-[#EAEAEA] bg-[#FAFAFA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[1.5px] bg-[#F26522] text-white font-bold text-sm flex items-center justify-center shrink-0">
                {getInitials(activeAccount.profile.fullName)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#333333] truncate">
                  {activeAccount.profile.studentId} - {activeAccount.profile.fullName}
                </div>
                <div className="text-xs text-[#666666] truncate">
                  {activeAccount.email || tr('Chưa liên kết Email đăng nhập', 'No email linked')} ·{' '}
                  {activeAccount.profile.major}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#555555] tabular-nums shrink-0">
              <span>
                {tr('Bạn bè:', 'Friends:')} <strong className="text-[#005F69]">{friendsList.length}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {tr('Lời mời chờ:', 'Pending:')}{' '}
                <strong className={incomingRequests.length > 0 ? 'text-[#F26522]' : ''}>
                  {incomingRequests.length}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {tr('Chia sẻ mới:', 'New shares:')}{' '}
                <strong className={unreadShareCount > 0 ? 'text-[#F26522]' : ''}>
                  {unreadShareCount}
                </strong>
              </span>
            </div>
          </div>

          {/* Unlinked Email Banner (only for legacy accounts without an email) */}
          {!activeAccount.email && (
            <div className="px-4 sm:px-5 py-3 bg-[#FFF8F4] border-b border-[#F5D6C3] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#333333]">
                <ShieldCheck className="w-4 h-4 text-[#F26522] shrink-0" />
                <span>
                  {tr(
                    'Hồ sơ của bạn chưa liên kết Email để đăng nhập nhanh sau khi đăng xuất.',
                    'Your profile has not linked an Email to sign back in after signing out.'
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivateOpen((v) => !v)}
                className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-semibold transition-colors cursor-pointer"
              >
                {activateOpen ? tr('Đóng', 'Close') : tr('Liên kết Email ngay', 'Link Email now')}
              </button>
            </div>
          )}

          {activateOpen && !activeAccount.email && (
            <form
              onSubmit={handleConfirmActivate}
              className="px-4 sm:px-5 py-4 bg-[#F8FAFA] border-b border-[#DCEAEA] space-y-3 text-xs"
            >
              {actError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-ueh-danger font-semibold rounded-[1.5px]">
                  {actError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="friends-activate-email" className="block font-semibold mb-1">
                    {tr('Email đăng nhập', 'Sign-in email')}
                  </label>
                  <input
                    id="friends-activate-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={actEmail}
                    onChange={(e) => setActEmail(e.target.value)}
                    placeholder="email@gmail.com"
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="friends-activate-password" className="block font-semibold mb-1">
                    {tr('Mật khẩu tối thiểu 6 ký tự', 'Password min 6 chars')}
                  </label>
                  <input
                    id="friends-activate-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={actPassword}
                    onChange={(e) => setActPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="friends-activate-confirm" className="block font-semibold mb-1">
                    {tr('Nhập lại mật khẩu', 'Confirm password')}
                  </label>
                  <input
                    id="friends-activate-confirm"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={actConfirm}
                    onChange={(e) => setActConfirm(e.target.value)}
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActivateOpen(false)}
                  className="px-3.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] hover:border-[#005F69] hover:text-[#005F69] font-semibold transition-colors cursor-pointer"
                >
                  {tr('Hủy', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-bold transition-colors cursor-pointer"
                >
                  {tr('Lưu thông tin đăng nhập', 'Save credentials')}
                </button>
              </div>
            </form>
          )}

          {/* Sub-navigation Dropdown Bar */}
          <div className="px-4 sm:px-5 py-3 border-b border-[#EAEAEA] flex flex-wrap items-center gap-2 text-xs">
            <MoodleDropdown
              value={subTab}
              onChange={(val) => setSubTab(val as 'directory' | 'inbox' | 'code')}
              ariaLabel={tr('Chọn mục bạn bè và chia sẻ', 'Select friends and sharing section')}
              icon={<Users className="w-3.5 h-3.5" />}
              options={[
                {
                  value: 'directory',
                  label: `${tr('Tìm bạn bè theo MSSV', 'Find Friends by ID')}${
                    incomingRequests.length > 0 ? ` (${incomingRequests.length})` : ''
                  }`,
                },
                {
                  value: 'inbox',
                  label: `${tr('Hộp thư Chia sẻ', 'Shared Inbox')}${
                    unreadShareCount > 0 ? ` (${unreadShareCount})` : ''
                  }`,
                },
                {
                  value: 'code',
                  label: tr('Nhập Mã chia sẻ', 'Import Share Code'),
                },
              ]}
            />
          </div>

          {/* BODY CONTENT */}
          <div className="p-4 sm:p-5 space-y-6 text-xs">
            {/* TAB 1: SEARCH MSSV & FRIENDS */}
            {subTab === 'directory' && (
              <>
                {/* Search by MSSV */}
                <div className="space-y-3">
                  <div className="font-bold text-sm text-[#333333]">
                    {tr('Tìm bạn học theo Mã số sinh viên', 'Find classmates by Student ID')}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[230px]">
                      <Search className="w-4 h-4 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="friends-mssv-query"
                        name="mssvQuery"
                        type="text"
                        autoComplete="off"
                        value={mssvQuery}
                        onChange={(e) => setMssvQuery(e.target.value)}
                        placeholder={tr(
                          'Nhập MSSV (VD: 31241023456), họ tên hoặc ngành học...',
                          'Enter Student ID, full name, or major...'
                        )}
                        aria-label={tr('Tìm bạn học theo MSSV, họ tên hoặc ngành học', 'Find classmates by Student ID, name, or major')}
                        className="w-full pl-9 pr-3 py-2.5 rounded-[1.5px] border border-[#CCCCCC] bg-white text-xs focus:border-[#005F69] focus:outline-none"
                      />
                    </div>
                    {mssvQuery && (
                      <button
                        type="button"
                        onClick={() => setMssvQuery('')}
                        className="px-3.5 py-2 rounded-[1.5px] border border-[#CCCCCC] hover:border-[#005F69] hover:text-[#005F69] font-semibold transition-colors cursor-pointer"
                      >
                        {tr('Xóa lọc', 'Clear')}
                      </button>
                    )}
                  </div>

                  {otherAccounts.length === 0 ? (
                    <div className="p-5 border border-dashed border-[#CCCCCC] bg-[#FAFAFA] space-y-2.5 rounded-[1.5px]">
                      <div className="font-bold text-sm text-[#333333]">
                        {tr(
                          'Chưa có tài khoản sinh viên nào khác đăng ký trên trình duyệt này',
                          'No other student accounts registered in this browser yet'
                        )}
                      </div>
                      <p className="text-[#666666] leading-relaxed">
                        {tr(
                          'Bạn có thể đăng ký thêm một tài khoản bạn bè với Email và MSSV khác ngay tại đây để trải nghiệm tìm MSSV, gửi lời mời kết bạn, chuyển tài khoản chấp nhận và chia sẻ tài liệu hoặc bài kiểm tra cho nhau.',
                          'You can register an extra friend account with another Email and Student ID here to test finding IDs, sending friend requests, switching accounts, and sharing materials or exams.'
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => setAddAccModalOpen(true)}
                        className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-bold transition-colors cursor-pointer"
                      >
                        {tr('Đăng ký thêm tài khoản bạn bè ngay', 'Register a friend account')}
                      </button>
                    </div>
                  ) : searchMatches.length === 0 ? (
                    <div className="p-4 border border-[#EAEAEA] text-center text-[#777777] rounded-[1.5px]">
                      {tr(
                        `Không tìm thấy sinh viên nào có MSSV hoặc tên khớp "${mssvQuery}".`,
                        `No students matching "${mssvQuery}".`
                      )}
                    </div>
                  ) : (
                    <div className="border border-[#E5E5E5] divide-y divide-[#EAEAEA] rounded-[1.5px]">
                      {searchMatches.map((acc) => {
                        const rel = getRelationWith(acc.accountId);
                        const isFriend = rel?.status === 'accepted';
                        const isOutgoingPending =
                          rel?.status === 'pending' && rel.fromAccountId === activeAccount.accountId;
                        const isIncomingPending =
                          rel?.status === 'pending' && rel.toAccountId === activeAccount.accountId;

                        return (
                          <div
                            key={acc.accountId}
                            className="p-3.5 bg-white transition-colors flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-[1.5px] bg-[#005F69] text-white font-bold text-xs flex items-center justify-center shrink-0">
                                {getInitials(acc.profile.fullName)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-[13px] text-[#333333] truncate">
                                  {acc.profile.studentId} - {acc.profile.fullName}
                                </div>
                                <div className="text-[11px] text-[#666666] truncate">
                                  {acc.profile.major}
                                  {acc.profile.className ? ` · ${acc.profile.className}` : ''}
                                  {acc.profile.cohort ? ` · ${acc.profile.cohort}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {isFriend ? (
                                <>
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#EDF6F5] text-[#005F69] font-bold rounded-[1.5px]">
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>{tr('Đã kết bạn', 'Friends')}</span>
                                  </span>
                                  {onOpenChatWithFriend && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenChatWithFriend(acc)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      <span>{tr('Nhắn tin', 'Message')}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onSwitchAccount(acc.accountId)}
                                    className="px-2.5 py-1 rounded-[1.5px] border border-[#CCCCCC] hover:border-[#005F69] hover:text-[#005F69] text-[11px] font-semibold transition-colors cursor-pointer"
                                    title={tr('Chuyển sang tài khoản này', 'Switch to this account')}
                                  >
                                    {tr('Đổi sang tài khoản này', 'Switch to this account')}
                                  </button>
                                </>
                              ) : isOutgoingPending && rel ? (
                                <>
                                  <span className="px-2.5 py-1 bg-[#FFF8F4] text-[#F26522] font-semibold rounded-[1.5px]">
                                    {tr('Đã gửi lời mời', 'Request sent')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onRemoveFriendOrRequest(rel.id)}
                                    className="px-2.5 py-1 rounded-[1.5px] border border-[#CCCCCC] hover:border-ueh-danger hover:text-ueh-danger font-semibold transition-colors cursor-pointer"
                                  >
                                    {tr('Thu hồi', 'Cancel')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onSwitchAccount(acc.accountId)}
                                    className="px-2.5 py-1 rounded-[1.5px] border border-[#CCCCCC] hover:border-[#005F69] hover:text-[#005F69] text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    {tr('Chuyển sang để duyệt', 'Switch to accept')}
                                  </button>
                                </>
                              ) : isIncomingPending && rel ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onRespondFriendRequest(rel.id, 'accepted')}
                                    className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white font-bold transition-colors cursor-pointer"
                                  >
                                    {tr('Chấp nhận', 'Accept')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRespondFriendRequest(rel.id, 'declined')}
                                    className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] hover:border-ueh-danger hover:text-ueh-danger font-semibold transition-colors cursor-pointer"
                                  >
                                    {tr('Từ chối', 'Decline')}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onSendFriendRequest(acc)}
                                    className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white font-semibold transition-colors cursor-pointer"
                                  >
                                    {tr('Kết bạn', 'Add friend')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onSwitchAccount(acc.accountId)}
                                    className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] hover:border-[#005F69] hover:text-[#005F69] text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    {tr('Đổi sang tài khoản này', 'Switch to this account')}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Incoming Friend Requests */}
                {incomingRequests.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="font-bold text-sm text-[#333333]">
                      {tr('Lời mời kết bạn đến', 'Incoming friend requests')} ({incomingRequests.length})
                    </div>
                    <div className="border border-[#EAEAEA] divide-y divide-[#EAEAEA] rounded-[1.5px]">
                      {incomingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-3.5 bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#333333]">
                              {req.fromStudentId} - {req.fromName}
                            </div>
                            <div className="text-[11px] text-[#666666]">
                              {req.fromMajor} · {tr('Gửi lúc', 'Sent')} {formatDateTimeVN(req.createdAt, lang)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onRespondFriendRequest(req.id, 'accepted')}
                              className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white font-bold transition-colors cursor-pointer"
                            >
                              {tr('Chấp nhận', 'Accept')}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRespondFriendRequest(req.id, 'declined')}
                              className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] hover:border-ueh-danger hover:text-ueh-danger font-semibold transition-colors cursor-pointer"
                            >
                              {tr('Từ chối', 'Decline')}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Outgoing Requests */}
                {outgoingRequests.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="font-bold text-sm text-[#333333]">
                      {tr('Lời mời đang chờ xác nhận', 'Pending sent requests')} ({outgoingRequests.length})
                    </div>
                    <div className="border border-[#E5E5E5] divide-y divide-[#EAEAEA] rounded-[1.5px]">
                      {outgoingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-3 bg-white flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold text-[#333333]">
                              {req.toStudentId} - {req.toName}
                            </span>
                            <span className="text-[#777777] ml-2">({req.toMajor})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveFriendOrRequest(req.id)}
                            className="px-3 py-1 rounded-[1.5px] border border-[#CCCCCC] hover:border-ueh-danger hover:text-ueh-danger font-semibold transition-colors cursor-pointer"
                          >
                            {tr('Thu hồi lời mời', 'Withdraw request')}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Connected Friends List */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-[#333333]">
                      {tr('Danh sách Bạn bè', 'Friends List')} ({friendsList.length})
                    </div>
                    {friendsList.length > 0 && (
                      <button
                        type="button"
                        onClick={onOpenCourses}
                        className="text-xs font-semibold text-[#005F69] hover:text-[#F26522] transition-colors cursor-pointer"
                      >
                        {tr('Mở khóa học để chọn tài liệu / đề thi chia sẻ →', 'Open courses to share materials / quizzes →')}
                      </button>
                    )}
                  </div>

                  {friendsList.length === 0 ? (
                    <div className="p-5 border border-[#EAEAEA] text-center text-[#777777] rounded-[1.5px]">
                      {tr(
                        'Chưa có bạn bè nào. Hãy tìm MSSV ở ô phía trên để kết nối và chia sẻ tài liệu, đề thi.',
                        'No friends yet. Search by Student ID above to connect and share materials or exams.'
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {friendsList.map(({ request, friend }) => {
                        return (
                          <div
                            key={friend.accountId}
                            className="p-3.5 border border-[#DCDCDC] bg-white flex items-start justify-between gap-3 rounded-[1.5px]"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-[1.5px] bg-[#F26522] text-white font-bold text-xs flex items-center justify-center shrink-0">
                                {getInitials(friend.profile.fullName)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-[13px] text-[#333333] truncate">
                                  {friend.profile.studentId} - {friend.profile.fullName}
                                </div>
                                <div className="text-[11px] text-[#666666] truncate">
                                  {friend.profile.major}
                                </div>
                                <div className="text-[11px] text-[#888888] mt-0.5 truncate">
                                  {friend.email || tr('Chưa gắn email', 'No email linked')}
                                </div>
                              </div>
                            </div>

                            <FloatingMenu
                              title={tr('Tùy chọn bạn bè', 'Friend options')}
                              menuWidthClass="w-52"
                            >
                              {(close) => (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onSwitchAccount(friend.accountId);
                                    }}
                                    className="w-full text-left px-3 py-2 flex items-center gap-2 hover:text-[#005F69] transition-colors cursor-pointer"
                                  >
                                    <Users className="w-3.5 h-3.5 text-[#005F69]" />
                                    <span>{tr('Đổi sang tài khoản này', 'Switch to this account')}</span>
                                  </button>
                                  <div className="my-1 border-t border-[#EAEAEA]" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onRemoveFriendOrRequest(request.id);
                                    }}
                                    className="w-full text-left px-3 py-2 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] transition-colors cursor-pointer"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                    <span>{tr('Hủy kết bạn', 'Unfriend')}</span>
                                  </button>
                                </>
                              )}
                            </FloatingMenu>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* TAB 2: INBOX / SENT SHARES */}
            {subTab === 'inbox' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <MoodleDropdown
                    value={inboxMode}
                    onChange={(val) => setInboxMode(val as 'received' | 'sent')}
                    ariaLabel={tr('Lọc hộp thư chia sẻ', 'Filter shared inbox')}
                    icon={<Inbox className="w-3.5 h-3.5" />}
                    options={[
                      { value: 'received', label: `${tr('Đã nhận', 'Received')} (${incomingShares.length})` },
                      { value: 'sent', label: `${tr('Đã chia sẻ đi', 'Sent')} (${outgoingShares.length})` },
                    ]}
                  />

                  <button
                    type="button"
                    onClick={onOpenCourses}
                    className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] hover:border-[#005F69] hover:text-[#005F69] font-semibold transition-colors cursor-pointer"
                  >
                    {tr('Vào khóa học để chia sẻ thêm', 'Open courses to share more')}
                  </button>
                </div>

                {inboxMode === 'received' ? (
                  incomingShares.length === 0 ? (
                    <div className="p-8 text-center border border-dashed border-[#CCCCCC] text-[#777777] rounded-[1.5px]">
                      {tr(
                        'Chưa có tài liệu hoặc đề thi nào được chia sẻ tới tài khoản của bạn.',
                        'No materials or quizzes shared with your account yet.'
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {incomingShares.map((item) => {
                        const iconType =
                          item.kind === 'quiz'
                            ? 'quiz'
                            : item.kind === 'course'
                            ? 'announcement'
                            : item.material?.Material_Type || 'note';
                        const isPickerOpen = importTargetShareId === item.shareId;

                        return (
                          <div
                            key={item.shareId}
                            className={`rounded-[1.5px] p-4 border transition-colors ${
                              item.status === 'unread'
                                ? 'border-[#F5D6C3] bg-[#FFFBF8]'
                                : 'border-[#DCDCDC] bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <div className="mt-0.5">
                                  <MoodleActivityIcon type={iconType} className="w-6 h-6" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-[14px] text-[#333333]">
                                      {item.title}
                                    </span>
                                    <span
                                      className={`text-[11px] font-bold ${
                                        item.status === 'unread' ? 'text-[#F26522]' : 'text-[#198754]'
                                      }`}
                                    >
                                      {item.status === 'unread'
                                        ? tr('· Mới nhận', '· New')
                                        : tr('· Đã lưu vào khóa học', '· Saved to course')}
                                    </span>
                                  </div>
                                  <div className="text-[11.5px] text-[#555555] mt-0.5">
                                    {item.subtitle}
                                  </div>
                                  <div className="text-[11px] text-[#777777] mt-1">
                                    {tr('Từ:', 'From:')} <strong>{item.fromStudentId} - {item.fromName}</strong> ·{' '}
                                    {formatDateTimeVN(item.createdAt, lang)}
                                  </div>
                                  {item.message && (
                                    <div className="mt-2 px-3 py-2 bg-white border border-[#EAEAEA] text-[#444444] italic rounded-[1.5px]">
                                      &ldquo;{item.message}&rdquo;
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openImportPicker(item)}
                                  className="px-3.5 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-bold transition-colors cursor-pointer"
                                >
                                  {item.status === 'imported'
                                    ? tr('Lưu thêm lần nữa', 'Save again')
                                    : tr('Lưu vào khóa học', 'Save to course')}
                                </button>

                                <FloatingMenu
                                  title={tr('Tùy chọn', 'Options')}
                                  buttonClassName="p-1.5 rounded-[1.5px] text-[#666666] hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                                >
                                  {(close) => (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        close();
                                        onDeleteShareRecord(item.shareId);
                                      }}
                                      className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>{tr('Xóa khỏi hộp thư', 'Remove from inbox')}</span>
                                    </button>
                                  )}
                                </FloatingMenu>
                              </div>
                            </div>

                            {isPickerOpen &&
                              renderDestinationPicker(
                                {
                                  v: 1,
                                  kind: item.kind,
                                  title: item.title,
                                  subtitle: item.subtitle,
                                  message: item.message,
                                  fromStudentId: item.fromStudentId,
                                  fromName: item.fromName,
                                  courseCodeHint: item.courseCodeHint,
                                  courseNameHint: item.courseNameHint,
                                  material: item.material,
                                  quiz: item.quiz,
                                  quizQuestions: item.quizQuestions,
                                  courseBundle: item.courseBundle,
                                },
                                item.shareId
                              )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : outgoingShares.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-[#CCCCCC] text-[#777777] rounded-[1.5px]">
                    {tr(
                      'Bạn chưa chia sẻ tài liệu hay bài thi nào cho bạn bè. Hãy bấm biểu tượng 3 chấm ở tài liệu, bài kiểm tra hoặc khóa học để gửi cho bạn bè.',
                      'You have not shared any materials or exams yet. Click the 3-dot menu on a material, exam, or course to share.'
                    )}
                  </div>
                ) : (
                  <div className="border border-[#E5E5E5] divide-y divide-[#EAEAEA] rounded-[1.5px]">
                    {outgoingShares.map((item) => (
                      <div
                        key={item.shareId}
                        className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <MoodleActivityIcon
                            type={
                              item.kind === 'quiz'
                                ? 'quiz'
                                : item.kind === 'course'
                                ? 'announcement'
                                : item.material?.Material_Type || 'note'
                            }
                            className="w-5 h-5 mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-[#333333] truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#666666]">
                              {tr('Đã gửi tới', 'Sent to')} <strong>{item.toStudentId} - {item.toName}</strong> ·{' '}
                              {formatDateTimeVN(item.createdAt, lang)}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            item.status === 'imported' ? 'text-[#198754]' : 'text-[#666666]'
                          }`}
                        >
                          {item.status === 'imported'
                            ? tr('Bạn bè đã lưu', 'Saved by recipient')
                            : tr('Đã gửi', 'Sent')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: IMPORT PORTABLE SHARE CODE */}
            {subTab === 'code' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-[#333333]">
                    {tr('Nhập học liệu hoặc Bài kiểm tra từ Mã chia sẻ', 'Import Material or Exam via Share Code')}
                  </h2>
                  <p className="text-[#666666] mt-0.5">
                    {tr(
                      'Dán mã bắt đầu bằng UEHSHARE1:... nhận được từ bạn bè để xem trước và lưu thẳng vào khóa học của bạn.',
                      'Paste a code starting with UEHSHARE1:... from a friend to preview and save directly into your course.'
                    )}
                  </p>
                </div>

                <textarea
                  id="friends-share-code-input"
                  name="shareCodeInput"
                  rows={4}
                  value={rawCodeInput}
                  onChange={(e) => setRawCodeInput(e.target.value)}
                  placeholder={tr('Dán mã UEHSHARE1:... vào đây', 'Paste UEHSHARE1:... code here')}
                  aria-label={tr('Mã chia sẻ học liệu UEHSHARE1', 'Share code UEHSHARE1')}
                  className="w-full px-3 py-2.5 rounded-[1.5px] border border-[#CCCCCC] bg-white font-mono text-[11px] focus:border-[#005F69] focus:outline-none"
                />

                {codeError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-ueh-danger font-semibold rounded-[1.5px]">
                    {codeError}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleDecodeCode}
                    className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-bold transition-colors cursor-pointer"
                  >
                    {tr('Kiểm tra mã chia sẻ', 'Validate Share Code')}
                  </button>
                </div>

                {decodedCode && (
                  <div className="p-4 border border-[#005F69] bg-white rounded-[1.5px]">
                    <div className="flex items-start gap-3">
                      <MoodleActivityIcon
                        type={
                          decodedCode.kind === 'quiz'
                            ? 'quiz'
                            : decodedCode.kind === 'course'
                            ? 'announcement'
                            : decodedCode.material?.Material_Type || 'note'
                        }
                        className="w-6 h-6 mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm text-[#333333]">
                          {decodedCode.title}
                        </div>
                        <div className="text-[#555555] mt-0.5">
                          {decodedCode.subtitle}
                        </div>
                        {decodedCode.fromName && (
                          <div className="text-[11px] text-[#777777] mt-1">
                            {tr('Người tạo mã:', 'Created by:')} {decodedCode.fromStudentId ? `${decodedCode.fromStudentId} - ` : ''}
                            {decodedCode.fromName}
                          </div>
                        )}
                      </div>
                    </div>

                    {importTargetShareId === '__CODE__' && renderDestinationPicker(decodedCode)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT 3 COLS: MOODLE NAVIGATION BLOCK */}
      <MoodleNavigationBlock
        courses={data.courses}
        quizzes={data.quizzes || []}
        courseTopics={data.courseTopics || []}
        courseMaterials={data.courseMaterials || []}
        onGoDashboard={onGoDashboard}
        onOpenCourses={onOpenCourses}
        onOpenCourse={onOpenCourse}
        onOpenCourseGrades={onOpenCourseGrades}
        onSelectCourseSection={onOpenCourseSection}
        onSelectQuiz={onOpenQuiz}
        onOpenSchedule={onOpenSchedule}
        onOpenMaterials={onOpenMaterials}
        onOpenLecturers={onOpenLecturers}
        onOpenSettings={onOpenSettings}
      />

      {/* QUICK REGISTER ANOTHER ACCOUNT MODAL */}
      {addAccModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setAddAccModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateOtherAccount}
            className="bg-white border border-[#CCCCCC] rounded-[1.5px] w-full max-w-lg shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3 bg-[#F2F2F2] border-b border-[#DCDCDC] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#333333]">
                {tr('Đăng ký thêm tài khoản sinh viên', 'Register another student account')}
              </h3>
              <button
                type="button"
                onClick={() => setAddAccModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {newAccError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-ueh-danger font-semibold rounded-[1.5px]">
                  {newAccError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="friends-new-acc-email" className="block font-semibold mb-1">
                    Email <span className="text-ueh-danger">*</span>
                  </label>
                  <input
                    id="friends-new-acc-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={newAccEmail}
                    onChange={(e) => setNewAccEmail(e.target.value)}
                    placeholder="banbe@gmail.com"
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="friends-new-acc-password" className="block font-semibold mb-1">
                    {tr('Mật khẩu tối thiểu 6 ký tự', 'Password min 6 chars')} <span className="text-ueh-danger">*</span>
                  </label>
                  <input
                    id="friends-new-acc-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={newAccPassword}
                    onChange={(e) => setNewAccPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="friends-new-acc-name" className="block font-semibold mb-1">
                    {tr('Họ và tên', 'Full name')} <span className="text-ueh-danger">*</span>
                  </label>
                  <input
                    id="friends-new-acc-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    required
                    value={newAccName}
                    onChange={(e) => setNewAccName(e.target.value)}
                    placeholder="Trần Minh Khoa"
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="friends-new-acc-mssv" className="block font-semibold mb-1">
                    {tr('MSSV', 'Student ID')} <span className="text-ueh-danger">*</span>
                  </label>
                  <input
                    id="friends-new-acc-mssv"
                    name="studentId"
                    type="text"
                    autoComplete="off"
                    required
                    value={newAccMssv}
                    onChange={(e) => setNewAccMssv(e.target.value)}
                    placeholder="31241099888"
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white tabular-nums focus:border-[#005F69] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="friends-new-acc-major" className="block font-semibold mb-1">
                    {tr('Ngành học', 'Major')} <span className="text-ueh-danger">*</span>
                  </label>
                  <input
                    id="friends-new-acc-major"
                    name="major"
                    type="text"
                    autoComplete="off"
                    required
                    value={newAccMajor}
                    onChange={(e) => setNewAccMajor(e.target.value)}
                    placeholder={tr('Kế toán doanh nghiệp', 'Corporate Accounting')}
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label htmlFor="friends-new-acc-class" className="block font-semibold mb-1">{tr('Lớp', 'Class')}</label>
                    <input
                      id="friends-new-acc-class"
                      name="className"
                      type="text"
                      autoComplete="off"
                      value={newAccClass}
                      onChange={(e) => setNewAccClass(e.target.value)}
                      placeholder="AC001"
                      className="w-full px-2 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="friends-new-acc-cohort" className="block font-semibold mb-1">{tr('Khóa', 'Cohort')}</label>
                    <input
                      id="friends-new-acc-cohort"
                      name="cohort"
                      type="text"
                      autoComplete="off"
                      value={newAccCohort}
                      onChange={(e) => setNewAccCohort(e.target.value)}
                      placeholder="K50"
                      className="w-full px-2 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white focus:border-[#005F69] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <label
                htmlFor="friends-new-acc-switch"
                className="inline-flex items-center gap-2 pt-1 font-semibold text-[#333333] cursor-pointer"
              >
                <input
                  id="friends-new-acc-switch"
                  name="switchToNewAccount"
                  type="checkbox"
                  checked={newAccSwitch}
                  onChange={(e) => setNewAccSwitch(e.target.checked)}
                  className="accent-[#0075FF] cursor-pointer"
                />
                <span>{tr('Chuyển ngay sang tài khoản vừa tạo sau khi đăng ký', 'Switch to this new account immediately')}</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddAccModalOpen(false)}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white font-semibold transition-colors cursor-pointer"
                >
                  {tr('Hủy', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-semibold transition-colors cursor-pointer"
                >
                  {tr('Tạo tài khoản', 'Create account')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
