import React, { useMemo, useState } from 'react';
import { Search, Share2, X } from 'lucide-react';
import {
  RegisteredAccount,
  SharedCourseBundle,
  SharedItemRecord,
  SharedPayloadKind,
} from '../types/academic';
import { encodeShareCode } from '../utils/socialStore';
import { useAppLanguage } from '../utils/i18n';

export interface ShareDraftPayload {
  kind: SharedPayloadKind;
  title: string;
  subtitle: string;
  courseCodeHint?: string;
  courseNameHint?: string;
  material?: SharedItemRecord['material'];
  quiz?: SharedItemRecord['quiz'];
  quizQuestions?: SharedItemRecord['quizQuestions'];
  courseBundle?: SharedCourseBundle;
}

interface ShareItemModalProps {
  draft: ShareDraftPayload;
  senderAccount: RegisteredAccount;
  friends: RegisteredAccount[];
  onSendToFriends: (friendAccounts: RegisteredAccount[], message: string) => void;
  onGoToFriends: () => void;
  onClose: () => void;
}

export function ShareItemModal({
  draft,
  senderAccount,
  friends,
  onSendToFriends,
  onGoToFriends,
  onClose,
}: ShareItemModalProps) {
  const { tr } = useAppLanguage();
  const [tab, setTab] = useState<'friends' | 'code'>('friends');
  const [searchFriend, setSearchFriend] = useState('');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredFriends = useMemo(() => {
    const q = searchFriend.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.profile.studentId.toLowerCase().includes(q) ||
        f.profile.fullName.toLowerCase().includes(q) ||
        f.profile.major.toLowerCase().includes(q)
    );
  }, [friends, searchFriend]);

  const selectedFriends = useMemo(
    () => friends.filter((f) => selectedIds[f.accountId]),
    [friends, selectedIds]
  );

  const shareCode = useMemo(() => {
    return encodeShareCode({
      v: 1,
      kind: draft.kind,
      title: draft.title,
      subtitle: draft.subtitle,
      message: message.trim() || undefined,
      fromStudentId: senderAccount.profile.studentId,
      fromName: senderAccount.profile.fullName,
      courseCodeHint: draft.courseCodeHint,
      courseNameHint: draft.courseNameHint,
      material: draft.material,
      quiz: draft.quiz,
      quizQuestions: draft.quizQuestions,
      courseBundle: draft.courseBundle,
    });
  }, [draft, message, senderAccount]);

  const kindLabel =
    draft.kind === 'quiz'
      ? tr('Bài kiểm tra', 'Exam')
      : draft.kind === 'course'
      ? tr('Trọn gói học phần', 'Full Course Package')
      : tr('Tài liệu / Ghi chú', 'Document / Note');

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] w-full max-w-xl shadow-xl max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 text-sm font-bold text-[#333333] dark:text-white">
            <Share2 className="w-4 h-4 text-[#F26522]" />
            <span>{tr('Chia sẻ với bạn bè', 'Share with friends')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            aria-label={tr('Đóng hộp thoại chia sẻ', 'Close share dialog')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Item preview strip */}
        <div className="px-5 py-3 bg-[#F8FAFA] dark:bg-slate-800/40 border-b border-[#EAEAEA] dark:border-slate-800 text-xs shrink-0">
          <div className="text-[11px] font-bold text-[#005F69] dark:text-teal-300 uppercase">
            {kindLabel}
          </div>
          <div className="font-bold text-sm text-[#333333] dark:text-white mt-0.5 truncate">
            {draft.title}
          </div>
          <div className="text-[#666666] dark:text-slate-400 mt-0.5 truncate">{draft.subtitle}</div>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 border-b border-[#DCDCDC] dark:border-slate-800 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`py-2.5 px-4 font-bold flex items-center justify-center transition-colors cursor-pointer ${
              tab === 'friends'
                ? 'bg-white dark:bg-slate-900 text-[#005F69] dark:text-teal-300 border-b-2 border-b-[#F26522]'
                : 'bg-[#F5F5F5] dark:bg-slate-800/60 text-[#555555] dark:text-slate-400 hover:text-[#005F69] dark:hover:text-white'
            }`}
          >
            {tr('Gửi cho Bạn bè', 'Send to Friends')} ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`py-2.5 px-4 font-bold flex items-center justify-center border-l border-[#DCDCDC] dark:border-slate-800 transition-colors cursor-pointer ${
              tab === 'code'
                ? 'bg-white dark:bg-slate-900 text-[#005F69] dark:text-teal-300 border-b-2 border-b-[#F26522]'
                : 'bg-[#F5F5F5] dark:bg-slate-800/60 text-[#555555] dark:text-slate-400 hover:text-[#005F69] dark:hover:text-white'
            }`}
          >
            {tr('Tạo Mã chia sẻ', 'Generate Share Code')}
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {tab === 'friends' ? (
            friends.length === 0 ? (
              <div className="p-6 text-center border border-dashed border-[#CCCCCC] dark:border-slate-700 space-y-3 rounded-[1.5px]">
                <div className="text-sm font-bold text-[#333333] dark:text-white">
                  {tr('Bạn chưa có bạn bè kết nối', 'No connected friends yet')}
                </div>
                <p className="text-[#666666] dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  {tr(
                    'Tìm kiếm MSSV của bạn học để kết bạn và gửi tài liệu hoặc bài kiểm tra trực tiếp, hoặc chuyển sang tab',
                    'Search classmates by Student ID to add friends and send items directly, or switch to'
                  )}{' '}
                  <strong className="text-[#333333] dark:text-slate-200">{tr('Tạo Mã chia sẻ', 'Generate Share Code')}</strong>{' '}
                  {tr('để gửi qua Zalo/Messenger.', 'to send via messaging apps.')}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToFriends();
                    }}
                    className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-semibold transition-colors cursor-pointer"
                  >
                    {tr('Tìm bạn bè theo MSSV', 'Find Friends by ID')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('code')}
                    className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 font-semibold transition-colors cursor-pointer"
                  >
                    {tr('Lấy Mã chia sẻ', 'Get Share Code')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="share-item-friend-search"
                      name="shareItemFriendSearch"
                      type="text"
                      autoComplete="off"
                      value={searchFriend}
                      onChange={(e) => setSearchFriend(e.target.value)}
                      placeholder={tr('Lọc theo MSSV hoặc tên bạn bè...', 'Filter by Student ID or name...')}
                      aria-label={tr('Lọc theo MSSV hoặc tên bạn bè', 'Filter by Student ID or name')}
                      className="w-full pl-8 pr-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const allSelected = filteredFriends.every((f) => selectedIds[f.accountId]);
                      const next = { ...selectedIds };
                      filteredFriends.forEach((f) => {
                        next[f.accountId] = !allSelected;
                      });
                      setSelectedIds(next);
                    }}
                    className="px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 font-semibold whitespace-nowrap transition-colors cursor-pointer"
                  >
                    {tr('Chọn tất cả', 'Select all')}
                  </button>
                </div>

                <div className="border border-[#E5E5E5] dark:border-slate-700 divide-y divide-[#EAEAEA] dark:divide-slate-800 max-h-52 overflow-y-auto rounded-[1.5px]">
                  {filteredFriends.length === 0 ? (
                    <div className="p-4 text-center text-[#888888]">
                      {tr('Không có bạn bè phù hợp từ khóa.', 'No friends match your search.')}
                    </div>
                  ) : (
                    filteredFriends.map((f) => {
                      const checked = Boolean(selectedIds[f.accountId]);
                      return (
                        <label
                          key={f.accountId}
                          htmlFor={`share-friend-${f.accountId}`}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#EDF6F5] dark:bg-teal-950/40'
                              : 'bg-white dark:bg-slate-900 hover:text-[#005F69] dark:hover:text-teal-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              id={`share-friend-${f.accountId}`}
                              name={`shareFriend_${f.accountId}`}
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedIds((prev) => ({
                                  ...prev,
                                  [f.accountId]: e.target.checked,
                                }))
                              }
                              className="accent-[#0075FF] cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-[#333333] dark:text-white truncate">
                                {f.profile.studentId} - {f.profile.fullName}
                              </div>
                              <div className="text-[11px] text-[#666666] dark:text-slate-400 truncate">
                                {f.profile.major}
                              </div>
                            </div>
                          </div>
                          {checked && (
                            <span className="text-[11px] font-bold text-[#005F69] dark:text-teal-300 shrink-0">
                              {tr('Đã chọn', 'Selected')}
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>

                <div>
                  <label
                    htmlFor="share-item-direct-message"
                    className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {tr('Lời nhắn gửi kèm', 'Message')}
                  </label>
                  <input
                    id="share-item-direct-message"
                    name="shareDirectMessage"
                    type="text"
                    autoComplete="off"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={tr('VD: Gửi bạn bộ đề ôn giữa kỳ chương 1-3 nhé!', 'e.g., Sending you the midterm review pack!')}
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
                  />
                </div>
              </>
            )
          ) : (
            <div className="space-y-3">
              <p className="text-[#555555] dark:text-slate-300 leading-relaxed">
                {tr(
                  'Sao chép mã bên dưới và gửi cho bạn bè qua Zalo/Messenger. Bạn của bạn chỉ cần vào mục',
                  'Copy the code below and send it to friends. They just need to open'
                )}{' '}
                <strong>{tr('Bạn bè → Nhập Mã chia sẻ', 'Friends → Import Share Code')}</strong>{' '}
                {tr('để lưu thẳng vào khóa học.', 'to save it straight into their course.')}
              </p>

              <div>
                <label
                  htmlFor="share-item-code-message"
                  className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {tr('Lời nhắn đính kèm trong mã', 'Message embedded in code')}
                </label>
                <input
                  id="share-item-code-message"
                  name="shareCodeMessage"
                  type="text"
                  autoComplete="off"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={tr('VD: Tài liệu ôn tập buổi 5...', 'e.g., Session 5 review materials...')}
                  className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="share-item-code-output"
                  className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {tr('Mã chia sẻ học liệu UEHSHARE1', 'Share Code UEHSHARE1')}
                </label>
                <textarea
                  id="share-item-code-output"
                  name="shareCodeOutput"
                  readOnly
                  rows={4}
                  value={shareCode}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-950 font-mono text-[11px] text-[#333333] dark:text-slate-200 focus:border-[#005F69] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-bold transition-colors cursor-pointer"
                >
                  {copied ? tr('Đã sao chép mã chia sẻ!', 'Share code copied!') : tr('Sao chép mã chia sẻ', 'Copy share code')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#F7F7F7] dark:bg-slate-800/60 border-t border-[#E5E5E5] dark:border-slate-800 flex items-center justify-end gap-2 shrink-0 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white transition-colors font-semibold cursor-pointer"
          >
            {tr('Đóng', 'Close')}
          </button>
          {tab === 'friends' && friends.length > 0 && (
            <button
              type="button"
              disabled={selectedFriends.length === 0}
              onClick={() => onSendToFriends(selectedFriends, message)}
              className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] disabled:opacity-45 text-white font-semibold transition-colors cursor-pointer"
            >
              {tr('Gửi chia sẻ', 'Send')} ({selectedFriends.length})
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
