import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Paperclip,
  Search,
  Send,
  Share2,
  Users,
  X,
} from 'lucide-react';
import {
  Course,
  CourseMaterial,
  CourseTopic,
  Quiz,
  QuizQuestion,
  RegisteredAccount,
  SharedCourseBundle,
  StudentProfile,
} from '../types/academic';
import { useAppLanguage } from '../utils/i18n';
import { isGasEnvironment } from '../utils/gasBridge';
import { PortableSharePayload } from '../utils/socialStore';
import { formatCourseDisplayName, getInitials } from '../utils/uehGrading';
import { ImportShareDestination } from './FriendsShareView';
import { MoodleChatIcon } from './MoodleIcons';

export interface ChatMessage {
  id: string;
  roomId: string;
  senderKey: string;
  senderAccountId: string;
  senderStudentId: string;
  senderName: string;
  text: string;
  attachment?: PortableSharePayload;
  createdAt: string;
}

export interface ChatRoomDescriptor {
  roomId: string;
  title: string;
  subtitle: string;
  avatarText: string;
  targetAccount: RegisteredAccount;
}

export function getChatIdentityKey(profile: StudentProfile, account?: RegisteredAccount | null): string {
  const sid = (account?.profile?.studentId || profile.studentId || '').trim().toUpperCase();
  if (sid) return `SID:${sid}`;
  const mail = (account?.email || profile.email || '').trim().toLowerCase();
  if (mail) return `MAIL:${mail}`;
  return account?.accountId ? `ACC:${account.accountId}` : 'LOCAL_USER';
}

export function buildDmRoomId(identityKeyA: string, identityKeyB: string): string {
  const sorted = [identityKeyA, identityKeyB].sort((a, b) => a.localeCompare(b));
  return `dm:${sorted[0]}__${sorted[1]}`;
}

function formatMessageTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function SolidChatBubbleIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 3C6.477 3 2 6.866 2 11.635c0 2.548 1.28 4.835 3.318 6.416-.17 1.258-.74 2.382-1.564 3.168a.5.5 0 0 0 .37.86c1.693-.1 3.38-.663 4.663-1.454A11.4 11.4 0 0 0 12 20.27c5.523 0 10-3.866 10-8.635C22 6.866 17.523 3 12 3Z"
        fill="currentColor"
      />
      <circle cx="8" cy="11.75" r="1.15" fill="#005F69" />
      <circle cx="12" cy="11.75" r="1.15" fill="#005F69" />
      <circle cx="16" cy="11.75" r="1.15" fill="#005F69" />
    </svg>
  );
}

interface ChatWidgetProps {
  profile: StudentProfile;
  activeAccount: RegisteredAccount | null;
  friends: RegisteredAccount[];
  courses: Course[];
  courseTopics: CourseTopic[];
  courseMaterials: CourseMaterial[];
  quizzes: Quiz[];
  quizQuestions: QuizQuestion[];
  isOpen: boolean;
  requestedRoomId?: string | null;
  onToggleOpen: (open: boolean) => void;
  onClearRequestedRoom?: () => void;
  onOpenFriends: () => void;
  onImportSharedItem: (payload: PortableSharePayload, dest: ImportShareDestination) => void;
}

export function ChatWidget({
  profile,
  activeAccount,
  friends,
  courses,
  courseTopics,
  courseMaterials,
  quizzes,
  quizQuestions,
  isOpen,
  requestedRoomId = null,
  onToggleOpen,
  onClearRequestedRoom,
  onOpenFriends,
  onImportSharedItem,
}: ChatWidgetProps) {
  const { tr } = useAppLanguage();
  const selfIdentityKey = useMemo(
    () => getChatIdentityKey(profile, activeAccount),
    [profile, activeAccount]
  );
  const selfName = (activeAccount?.profile?.fullName || profile.fullName || tr('Sinh viên', 'Student')).trim();
  const selfStudentId = (activeAccount?.profile?.studentId || profile.studentId || '').trim();
  const selfAccountId = activeAccount?.accountId || '';

  // Build DM rooms strictly from connected friends
  const rooms = useMemo<ChatRoomDescriptor[]>(() => {
    return friends.map((f) => {
      const friendKey = getChatIdentityKey(f.profile, f);
      return {
        roomId: buildDmRoomId(selfIdentityKey, friendKey),
        title: f.profile.fullName,
        subtitle: [f.profile.studentId, f.profile.major].filter(Boolean).join(' · '),
        avatarText: getInitials(f.profile.fullName),
        targetAccount: f,
      };
    });
  }, [friends, selfIdentityKey]);

  const [activeRoomId, setActiveRoomId] = useState<string>('');
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(false);
  const [roomSearch, setRoomSearch] = useState<string>('');
  const [draftText, setDraftText] = useState<string>('');
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, ChatMessage[]>>({});
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [lastPreviewByRoom, setLastPreviewByRoom] = useState<Record<string, ChatMessage | null>>({});
  const [onlineKeys, setOnlineKeys] = useState<Set<string>>(() => new Set());
  const [typingByRoom, setTypingByRoom] = useState<Record<string, { senderKey: string; senderName: string } | null>>({});
  const [wsConnected, setWsConnected] = useState<boolean>(false);

  // In-chat share picker state
  const [sharePickerOpen, setSharePickerOpen] = useState<boolean>(false);
  const [shareCategory, setShareCategory] = useState<'course' | 'material' | 'quiz'>('course');
  const [shareSearch, setShareSearch] = useState<string>('');
  const [shareNote, setShareNote] = useState<string>('');

  // In-chat received attachment import state
  const [importingMsgId, setImportingMsgId] = useState<string | null>(null);
  const [importedMsgIds, setImportedMsgIds] = useState<Record<string, boolean>>({});
  const [destMode, setDestMode] = useState<'existing_course' | 'new_course'>(
    courses.length > 0 ? 'existing_course' : 'new_course'
  );
  const [destCourseId, setDestCourseId] = useState<string>(courses[0]?.Course_ID || '');
  const [destSectionName, setDestSectionName] = useState<string>('Chung');
  const [destNewCode, setDestNewCode] = useState<string>('');
  const [destNewName, setDestNewName] = useState<string>('');

  const panelRef = useRef<HTMLElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const hasEverConnectedRef = useRef<boolean>(false);
  const activeRoomRef = useRef<string>(activeRoomId);
  activeRoomRef.current = activeRoomId;
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;
  const selfKeyRef = useRef<string>(selfIdentityKey);
  selfKeyRef.current = selfIdentityKey;
  const identityPayloadRef = useRef({
    identityKey: selfIdentityKey,
    accountId: selfAccountId,
    studentId: selfStudentId,
    fullName: selfName,
    major: profile.major,
  });
  identityPayloadRef.current = {
    identityKey: selfIdentityKey,
    accountId: selfAccountId,
    studentId: selfStudentId,
    fullName: selfName,
    major: profile.major,
  };
  const allowedRoomIdsRef = useRef<Set<string>>(new Set());
  allowedRoomIdsRef.current = new Set(rooms.map((r) => r.roomId));
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  const prevIdentityKeyRef = useRef<string>(selfIdentityKey);

  // Reset transient chat state cleanly on logout or account switch
  useEffect(() => {
    if (prevIdentityKeyRef.current === selfIdentityKey) return;
    prevIdentityKeyRef.current = selfIdentityKey;
    setActiveRoomId('');
    setMobileShowThread(false);
    setRoomSearch('');
    setDraftText('');
    setMessagesByRoom({});
    setUnreadByRoom({});
    setLastPreviewByRoom({});
    setOnlineKeys(new Set());
    setTypingByRoom({});
    setSharePickerOpen(false);
    setShareSearch('');
    setShareNote('');
    setImportingMsgId(null);
    setImportedMsgIds({});
  }, [selfIdentityKey]);

  // Keep activeRoomId synced to valid friend rooms
  useEffect(() => {
    if (rooms.length === 0) {
      if (activeRoomId) setActiveRoomId('');
      return;
    }
    if (!rooms.some((r) => r.roomId === activeRoomId)) {
      setActiveRoomId(rooms[0].roomId);
    }
  }, [rooms, activeRoomId]);

  // Keep destination course default in sync
  useEffect(() => {
    if (courses.length > 0 && !courses.some((c) => c.Course_ID === destCourseId)) {
      setDestCourseId(courses[0].Course_ID);
    }
  }, [courses, destCourseId]);

  // Close chat automatically when clicking anywhere outside the open drawer
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (!panelRef.current) return;
      if (!panelRef.current.contains(event.target as Node)) {
        setSharePickerOpen(false);
        setImportingMsgId(null);
        onToggleOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (sharePickerOpen) {
          setSharePickerOpen(false);
        } else if (importingMsgId) {
          setImportingMsgId(null);
        } else {
          onToggleOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onToggleOpen, sharePickerOpen, importingMsgId]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter(
      (r) => r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q)
    );
  }, [rooms, roomSearch]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.roomId === activeRoomId) ?? null,
    [rooms, activeRoomId]
  );

  const totalUnread = useMemo(
    () =>
      Object.entries(unreadByRoom).reduce(
        (sum, [rid, count]) => (rooms.some((r) => r.roomId === rid) ? sum + count : sum),
        0
      ),
    [unreadByRoom, rooms]
  );

  // Switch room when requested externally (e.g. "Nhắn tin" button in FriendsShareView)
  useEffect(() => {
    if (!requestedRoomId) return;
    setActiveRoomId(requestedRoomId);
    setMobileShowThread(true);
    setSharePickerOpen(false);
    setImportingMsgId(null);
    setUnreadByRoom((prev) => {
      if (!prev[requestedRoomId]) return prev;
      const next = { ...prev };
      delete next[requestedRoomId];
      return next;
    });
    onClearRequestedRoom?.();
  }, [requestedRoomId, onClearRequestedRoom]);

  // Clear unread count for active room when panel opens
  useEffect(() => {
    if (!isOpen || !activeRoomId) return;
    setUnreadByRoom((prev) => {
      if (!prev[activeRoomId]) return prev;
      const next = { ...prev };
      delete next[activeRoomId];
      return next;
    });
  }, [isOpen, activeRoomId]);

  const mergeRoomMessages = useCallback((roomId: string, incoming: ChatMessage[]) => {
    setMessagesByRoom((prev) => {
      const existing = prev[roomId] || [];
      const seen = new Set(existing.map((m) => m.id));
      const merged = [...existing];
      let changed = false;
      for (const msg of incoming) {
        if (!seen.has(msg.id)) {
          seen.add(msg.id);
          merged.push(msg);
          changed = true;
        }
      }
      if (!changed && existing.length === incoming.length) return prev;
      merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { ...prev, [roomId]: merged };
    });
    if (incoming.length > 0) {
      const latest = incoming[incoming.length - 1];
      setLastPreviewByRoom((prev) => ({ ...prev, [roomId]: latest }));
    }
  }, []);

  // Load room summaries via REST for friend DMs
  useEffect(() => {
    if (isGasEnvironment()) return;
    const ids = rooms.map((r) => r.roomId);
    if (ids.length === 0) return;
    let cancelled = false;
    fetch('/api/chat/rooms/summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomIds: ids }),
    })
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        return res.ok && ct.includes('application/json') ? res.json() : null;
      })
      .then((json: { summaries?: Record<string, { lastMessage: ChatMessage | null }> } | null) => {
        if (cancelled || !json?.summaries) return;
        setLastPreviewByRoom((prev) => {
          const next = { ...prev };
          for (const [rid, item] of Object.entries(json.summaries || {})) {
            if (item?.lastMessage) {
              next[rid] = item.lastMessage;
            }
          }
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [rooms]);

  // Persistent WebSocket connection with automatic reconnect and clean CONNECTING-safe disposal
  useEffect(() => {
    if (isGasEnvironment()) return;
    let disposed = false;

    const connect = async () => {
      if (disposed) return;

      try {
        const healthRes = await fetch('/api/chat/health', { cache: 'no-store' });
        const ct = healthRes.headers.get('content-type') || '';
        if (!healthRes.ok || !ct.includes('application/json')) {
          return;
        }
      } catch {
        return;
      }

      if (disposed) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/chat`;
      let socket: WebSocket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        return;
      }
      wsRef.current = socket;

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        hasEverConnectedRef.current = true;
        reconnectAttemptRef.current = 0;
        setWsConnected(true);
        const ident = identityPayloadRef.current;
        socket.send(
          JSON.stringify({
            type: 'auth:identify',
            identityKey: ident.identityKey,
            accountId: ident.accountId,
            studentId: ident.studentId,
            fullName: ident.fullName,
            major: ident.major,
          })
        );
        if (activeRoomRef.current) {
          socket.send(
            JSON.stringify({
              type: 'room:join',
              roomId: activeRoomRef.current,
            })
          );
        }
      };

      socket.onmessage = (event) => {
        let payload: Record<string, unknown> | null = null;
        try {
          payload = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        if (!payload || typeof payload.type !== 'string') return;

        if (payload.type === 'presence:list') {
          const keys = Array.isArray(payload.onlineKeys) ? (payload.onlineKeys as string[]) : [];
          setOnlineKeys(new Set(keys));
          return;
        }

        if (payload.type === 'room:history' && typeof payload.roomId === 'string') {
          if (!allowedRoomIdsRef.current.has(payload.roomId)) return;
          const msgs = Array.isArray(payload.messages) ? (payload.messages as ChatMessage[]) : [];
          mergeRoomMessages(payload.roomId, msgs);
          return;
        }

        if (payload.type === 'message:new' && typeof payload.roomId === 'string') {
          if (!allowedRoomIdsRef.current.has(payload.roomId)) return;
          const msg = payload.message as ChatMessage | undefined;
          if (!msg || !msg.id) return;
          mergeRoomMessages(payload.roomId, [msg]);
          setTypingByRoom((prev) => ({ ...prev, [payload.roomId as string]: null }));
          const isViewing = isOpenRef.current && activeRoomRef.current === payload.roomId;
          if (!isViewing && msg.senderKey !== selfKeyRef.current) {
            setUnreadByRoom((prev) => ({
              ...prev,
              [payload.roomId as string]: (prev[payload.roomId as string] || 0) + 1,
            }));
          }
          return;
        }

        if (payload.type === 'room:notify' && typeof payload.roomId === 'string') {
          if (!allowedRoomIdsRef.current.has(payload.roomId)) return;
          const msg = payload.message as ChatMessage | undefined;
          if (!msg || !msg.id) return;
          setLastPreviewByRoom((prev) => ({ ...prev, [payload.roomId as string]: msg }));
          if (msg.senderKey !== selfKeyRef.current) {
            setUnreadByRoom((prev) => ({
              ...prev,
              [payload.roomId as string]: (prev[payload.roomId as string] || 0) + 1,
            }));
          }
          return;
        }

        if (payload.type === 'typing:update' && typeof payload.roomId === 'string') {
          if (!allowedRoomIdsRef.current.has(payload.roomId)) return;
          const senderKey = typeof payload.senderKey === 'string' ? payload.senderKey : '';
          const senderName = typeof payload.senderName === 'string' ? payload.senderName : '';
          if (!senderKey || senderKey === selfKeyRef.current) return;
          const isTyping = Boolean(payload.isTyping);
          setTypingByRoom((prev) => ({
            ...prev,
            [payload.roomId as string]: isTyping ? { senderKey, senderName } : null,
          }));
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        // Stop retrying silently if initial WS handshake never succeeded (e.g. proxy without WS upgrade)
        if (!hasEverConnectedRef.current && reconnectAttemptRef.current >= 1) {
          return;
        }
        const attempt = Math.min(reconnectAttemptRef.current, 4);
        reconnectAttemptRef.current += 1;
        const delay = 1500 * Math.pow(1.6, attempt);
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.close();
        }
      };
    };

    void connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      const activeWs = wsRef.current;
      // Only close immediately if already OPEN; CONNECTING sockets close inside onopen once established
      if (activeWs && activeWs.readyState === WebSocket.OPEN) {
        activeWs.close();
      }
      wsRef.current = null;
    };
  }, [mergeRoomMessages]);

  // Re-identify on the active WebSocket when user profile/account changes without tearing down the socket
  useEffect(() => {
    if (!wsConnected || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'auth:identify',
        identityKey: selfIdentityKey,
        accountId: selfAccountId,
        studentId: selfStudentId,
        fullName: selfName,
        major: profile.major,
      })
    );
  }, [wsConnected, selfIdentityKey, selfAccountId, selfStudentId, selfName, profile.major]);

  // Join active friend DM & fetch history
  useEffect(() => {
    if (!activeRoomId || !allowedRoomIdsRef.current.has(activeRoomId)) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:join', roomId: activeRoomId }));
    }
    if (isGasEnvironment()) return;
    fetch(`/api/chat/rooms/${encodeURIComponent(activeRoomId)}/messages`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        return res.ok && ct.includes('application/json') ? res.json() : null;
      })
      .then((json: { messages?: ChatMessage[] } | null) => {
        if (json?.messages) {
          mergeRoomMessages(activeRoomId, json.messages);
        }
      })
      .catch(() => {});
  }, [activeRoomId, isOpen, mergeRoomMessages]);

  const activeMessages = activeRoomId ? messagesByRoom[activeRoomId] || [] : [];

  useEffect(() => {
    if (!isOpen || !activeRoomId) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, isOpen, activeRoomId]);

  const sendTypingSignal = (isTyping: boolean) => {
    if (!activeRoomId || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'typing:set',
        roomId: activeRoomId,
        senderKey: selfIdentityKey,
        senderName: selfName,
        isTyping,
      })
    );
  };

  const handleDraftChange = (value: string) => {
    setDraftText(value);
    const now = Date.now();
    if (value.trim() && now - lastTypingSentRef.current > 1500) {
      lastTypingSentRef.current = now;
      sendTypingSignal(true);
    }
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      sendTypingSignal(false);
    }, 2000);
  };

  const dispatchChatMessage = (text: string, attachment?: PortableSharePayload) => {
    if (!activeRoomId || (!text && !attachment)) return;
    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      roomId: activeRoomId,
      senderKey: selfIdentityKey,
      senderAccountId: selfAccountId,
      senderStudentId: selfStudentId,
      senderName: selfName,
      text,
      ...(attachment ? { attachment } : {}),
      createdAt: new Date().toISOString(),
    };

    mergeRoomMessages(activeRoomId, [newMsg]);
    sendTypingSignal(false);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'message:send',
          ...newMsg,
        })
      );
    }
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draftText.trim();
    if (!text || !activeRoomId) return;
    dispatchChatMessage(text);
    setDraftText('');
  };

  const buildCourseAttachment = (course: Course): PortableSharePayload => {
    const topics = courseTopics
      .filter((t) => t.Course_ID === course.Course_ID)
      .sort((a, b) => a.Order_Index - b.Order_Index)
      .map(({ Title, Order_Index }) => ({ Title, Order_Index }));
    const materials = courseMaterials
      .filter((m) => m.Course_ID === course.Course_ID)
      .map(({ Material_ID: _mid, Course_ID: _cid, Created_At: _cat, Is_Completed: _done, ...rest }) => rest);
    const quizzesBundle = quizzes
      .filter((q) => q.Course_ID === course.Course_ID)
      .map((qz) => {
        const {
          Quiz_ID: _qid,
          Course_ID: _cid,
          Created_At: _cat,
          Target_Grade_Item_ID: _tgid,
          Is_Done: _done,
          ...qRest
        } = qz;
        const qs = quizQuestions
          .filter((qq) => qq.Quiz_ID === qz.Quiz_ID)
          .sort((a, b) => a.Order_Index - b.Order_Index)
          .map(({ Question_ID: _qsid, Quiz_ID: _qqid, ...qqRest }) => qqRest);
        return { quiz: qRest, questions: qs };
      });
    const bundle: SharedCourseBundle = {
      courseCode: course.Course_Code,
      courseName: course.Course_Name,
      credits: course.Credits,
      topics,
      materials,
      quizzes: quizzesBundle,
    };
    return {
      v: 1,
      kind: 'course',
      title: formatCourseDisplayName(course),
      subtitle: `${topics.length} ${tr('chủ đề', 'topics')} · ${materials.length} ${tr('tài liệu', 'materials')} · ${quizzesBundle.length} ${tr('bài kiểm tra', 'exams')}`,
      message: shareNote.trim() || undefined,
      fromStudentId: selfStudentId,
      fromName: selfName,
      courseCodeHint: course.Course_Code,
      courseNameHint: course.Course_Name,
      courseBundle: bundle,
    };
  };

  const buildMaterialAttachment = (mat: CourseMaterial): PortableSharePayload => {
    const course = courses.find((c) => c.Course_ID === mat.Course_ID);
    const { Material_ID: _mid, Course_ID: _cid, Created_At: _cat, Is_Completed: _done, ...rest } = mat;
    const topicLabel = !mat.Topic_Name || mat.Topic_Name === 'Chung' ? tr('Chung', 'General') : mat.Topic_Name;
    return {
      v: 1,
      kind: 'material',
      title: mat.Title,
      subtitle: `${course ? formatCourseDisplayName(course) : tr('Học liệu', 'Material')} · ${tr('Mục', 'Section')} ${topicLabel}`,
      message: shareNote.trim() || undefined,
      fromStudentId: selfStudentId,
      fromName: selfName,
      courseCodeHint: course?.Course_Code,
      courseNameHint: course?.Course_Name,
      material: rest,
    };
  };

  const buildQuizAttachment = (qz: Quiz): PortableSharePayload => {
    const course = courses.find((c) => c.Course_ID === qz.Course_ID);
    const {
      Quiz_ID: _qid,
      Course_ID: _cid,
      Created_At: _cat,
      Target_Grade_Item_ID: _tgid,
      Is_Done: _done,
      ...quizRest
    } = qz;
    const questions = quizQuestions
      .filter((qq) => qq.Quiz_ID === qz.Quiz_ID)
      .sort((a, b) => a.Order_Index - b.Order_Index)
      .map(({ Question_ID: _qsid, Quiz_ID: _qqid, ...qRest }) => qRest);
    return {
      v: 1,
      kind: 'quiz',
      title: qz.Title,
      subtitle: `${course ? formatCourseDisplayName(course) : tr('Bài kiểm tra', 'Online Exam')} · ${questions.length} ${tr('câu hỏi', 'questions')}`,
      message: shareNote.trim() || undefined,
      fromStudentId: selfStudentId,
      fromName: selfName,
      courseCodeHint: course?.Course_Code,
      courseNameHint: course?.Course_Name,
      quiz: quizRest,
      quizQuestions: questions,
    };
  };

  const handleSendSharePayload = (payload: PortableSharePayload) => {
    const note = shareNote.trim();
    const defaultLine =
      payload.kind === 'course'
        ? tr(`Đã chia sẻ khóa học: ${payload.title}`, `Shared course: ${payload.title}`)
        : payload.kind === 'quiz'
        ? tr(`Đã chia sẻ bài kiểm tra: ${payload.title}`, `Shared exam: ${payload.title}`)
        : tr(`Đã chia sẻ tài liệu: ${payload.title}`, `Shared document: ${payload.title}`);
    dispatchChatMessage(note || defaultLine, payload);
    setShareNote('');
    setShareSearch('');
    setSharePickerOpen(false);
  };

  const openImportDrawerForMsg = (msg: ChatMessage) => {
    const att = msg.attachment;
    if (!att) return;
    if (att.kind === 'course') {
      setDestMode('new_course');
      setDestNewCode(att.courseBundle?.courseCode || att.courseCodeHint || '');
      setDestNewName(att.courseBundle?.courseName || att.courseNameHint || att.title);
    } else {
      const matched = courses.find(
        (c) =>
          (att.courseCodeHint && c.Course_Code.toLowerCase() === att.courseCodeHint.toLowerCase()) ||
          (att.courseNameHint && c.Course_Name.toLowerCase() === att.courseNameHint.toLowerCase())
      );
      if (matched) {
        setDestMode('existing_course');
        setDestCourseId(matched.Course_ID);
      } else if (courses.length > 0) {
        setDestMode('existing_course');
        setDestCourseId(courses[0].Course_ID);
      } else {
        setDestMode('new_course');
      }
      setDestSectionName(att.material?.Topic_Name || att.quiz?.Section_Name || 'Chung');
      setDestNewCode(att.courseCodeHint || '');
      setDestNewName(att.courseNameHint || att.title);
    }
    setImportingMsgId(msg.id);
  };

  const getCourseSections = (courseId: string): string[] => {
    const set = new Set<string>(['Chung']);
    courseTopics
      .filter((t) => t.Course_ID === courseId)
      .forEach((t) => set.add(t.Title));
    courseMaterials
      .filter((m) => m.Course_ID === courseId && m.Topic_Name)
      .forEach((m) => set.add(m.Topic_Name));
    quizzes
      .filter((q) => q.Course_ID === courseId && q.Section_Name)
      .forEach((q) => set.add(q.Section_Name));
    return Array.from(set);
  };

  const filteredShareCourses = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.Course_Name.toLowerCase().includes(q) ||
        c.Course_Code.toLowerCase().includes(q)
    );
  }, [courses, shareSearch]);

  const filteredShareMaterials = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    if (!q) return courseMaterials;
    return courseMaterials.filter(
      (m) =>
        m.Title.toLowerCase().includes(q) ||
        (m.Topic_Name || '').toLowerCase().includes(q)
    );
  }, [courseMaterials, shareSearch]);

  const filteredShareQuizzes = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    if (!q) return quizzes;
    return quizzes.filter((qz) => qz.Title.toLowerCase().includes(q));
  }, [quizzes, shareSearch]);

  const activeTyping = activeRoomId ? typingByRoom[activeRoomId] : null;

  const getAttachmentKindLabel = (kind: PortableSharePayload['kind']) => {
    if (kind === 'course') return tr('Khóa học', 'Course');
    if (kind === 'quiz') return tr('Bài kiểm tra', 'Online Exam');
    return tr('Tài liệu', 'Document');
  };

  const getAttachmentAccentClass = (kind: PortableSharePayload['kind']) => {
    if (kind === 'course') return 'border-l-[3px] border-l-[#7AB800] text-[#558B00]';
    if (kind === 'quiz') return 'border-l-[3px] border-l-[#F26522] text-[#D95314]';
    return 'border-l-[3px] border-l-[#005F69] text-[#005F69]';
  };

  const formatRoomPreview = (preview: ChatMessage | null | undefined, fallback: string) => {
    if (!preview) return fallback;
    if (preview.attachment) {
      return `[${getAttachmentKindLabel(preview.attachment.kind)}] ${preview.attachment.title}`;
    }
    return preview.text;
  };

  return (
    <>
      {/* Chat Drawer Panel */}
      {isOpen && (
        <section
          ref={panelRef}
          aria-label={tr('Hộp thoại Chat', 'Chat panel')}
          className="fixed bottom-4 right-4 sm:right-5 z-40 w-[calc(100vw-2rem)] sm:w-[460px] md:w-[700px] h-[545px] max-h-[calc(100vh-84px)] bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-[0_14px_38px_rgba(0,35,45,0.22)] flex flex-col overflow-hidden"
        >
          {/* Top 3px UEH Orange Accent Stripe */}
          <div className="h-[3px] w-full bg-[#F26522] shrink-0" />

          {/* Drawer Teal Header matching Navbar (#005F69) */}
          <div className="px-4 py-2.5 bg-[#005F69] text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <SolidChatBubbleIcon className="w-5 h-5 text-white shrink-0" />
              <div className="min-w-0 leading-tight">
                <div className="text-[14px] font-bold truncate flex items-center gap-2">
                  <span>{tr('Chat bạn bè', 'Friends Chat')}</span>
                  {friends.length > 0 && (
                    <span className="text-[11px] font-semibold text-[#A7E648] tabular-nums">
                      ({friends.length})
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-white/85 truncate flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                      wsConnected ? 'bg-[#7AB800]' : 'bg-[#DC2626]'
                    }`}
                  />
                  <span>
                    {wsConnected
                      ? tr('Trực tuyến thời gian thực', 'Live connected')
                      : tr('Đang kết nối lại...', 'Reconnecting...')}
                  </span>
                  {selfStudentId ? <span>· {selfStudentId}</span> : null}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleOpen(false)}
              className="p-1 text-white hover:text-[#F26522] transition-colors cursor-pointer shrink-0"
              title={tr('Đóng khung chat', 'Close chat')}
              aria-label={tr('Đóng khung chat', 'Close chat')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Body */}
          {friends.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#FAFAFA] space-y-3.5">
              <MoodleChatIcon className="w-11 h-11" />
              <div className="space-y-1.5 max-w-sm">
                <div className="text-sm font-bold text-[#333333]">
                  {tr('Chỉ trò chuyện với bạn bè đã kết bạn', 'Chat with connected friends only')}
                </div>
                <p className="text-xs text-[#666666] leading-relaxed">
                  {tr(
                    'Bạn chưa có bạn bè kết nối. Hãy kết bạn theo MSSV để nhắn tin trực tiếp và chia sẻ học liệu, bài kiểm tra.',
                    'You have no connected friends yet. Connect with classmates by Student ID to message and share materials.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleOpen(false);
                  onOpenFriends();
                }}
                className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>{tr('Tìm bạn bè theo MSSV', 'Find Friends by ID')}</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex">
              {/* Left Connected Friends List */}
              <aside
                className={`${
                  mobileShowThread ? 'hidden md:flex' : 'flex'
                } w-full md:w-[235px] border-r border-[#E5E5E5] bg-[#F8FAFB] flex-col shrink-0 min-h-0`}
              >
                <div className="p-2.5 border-b border-[#E5E5E5] bg-white space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#888888] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="chat-room-search"
                      name="chatRoomSearch"
                      type="text"
                      autoComplete="off"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder={tr('Tìm bạn bè, MSSV...', 'Search friends, ID...')}
                      aria-label={tr('Tìm bạn bè, MSSV', 'Search friends or student ID')}
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-[1.5px] border border-[#DCDCDC] bg-white text-xs text-[#333333] focus:border-[#F26522] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#666666] px-0.5">
                    <span>
                      {tr('Bạn bè', 'Friends')} ({friends.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleOpen(false);
                        onOpenFriends();
                      }}
                      className="text-[#F26522] hover:text-[#d95314] font-semibold cursor-pointer"
                    >
                      {tr('Kết bạn thêm', 'Add friends')}
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#EAEAEA]">
                  {filteredRooms.length === 0 ? (
                    <div className="p-4 text-center text-xs text-[#888888]">
                      {tr('Không tìm thấy bạn bè phù hợp.', 'No matching friends found.')}
                    </div>
                  ) : (
                    filteredRooms.map((room) => {
                      const selected = room.roomId === activeRoomId;
                      const unread = unreadByRoom[room.roomId] || 0;
                      const preview = lastPreviewByRoom[room.roomId];
                      const targetKey = getChatIdentityKey(
                        room.targetAccount.profile,
                        room.targetAccount
                      );
                      const isOnline = Boolean(targetKey && onlineKeys.has(targetKey));

                      return (
                        <button
                          key={room.roomId}
                          type="button"
                          onClick={() => {
                            setActiveRoomId(room.roomId);
                            setMobileShowThread(true);
                            setSharePickerOpen(false);
                            setImportingMsgId(null);
                            setUnreadByRoom((prev) => {
                              if (!prev[room.roomId]) return prev;
                              const next = { ...prev };
                              delete next[room.roomId];
                              return next;
                            });
                          }}
                          className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[#FFF5EE] border-l-[3px] border-l-[#F26522] text-[#005F69]'
                              : 'text-[#333333] hover:text-[#005F69] border-l-[3px] border-l-transparent'
                          }`}
                        >
                          <div
                            className={`relative w-8 h-8 rounded-[1.5px] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5 ${
                              selected
                                ? 'bg-[#F26522] text-white'
                                : 'bg-[#005F69] text-white'
                            }`}
                          >
                            {room.avatarText}
                            {isOnline && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#7AB800] ring-2 ring-white"
                                title={tr('Đang trực tuyến', 'Online')}
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold truncate">{room.title}</span>
                              {unread > 0 && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#C9302C] text-white tabular-nums shrink-0 rounded-[1.5px]">
                                  {unread}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#666666] truncate mt-0.5">
                              {formatRoomPreview(preview, room.subtitle)}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Right Active Friend Conversation Thread */}
              <div
                className={`${
                  mobileShowThread ? 'flex' : 'hidden md:flex'
                } flex-1 flex-col min-w-0 min-h-0 bg-white relative`}
              >
                {/* Thread Sub-header */}
                <div className="px-3.5 py-2.5 bg-[#F2F2F2] border-b border-[#E5E5E5] flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      className="md:hidden p-1 -ml-1 text-[#005F69] hover:text-[#F26522] transition-colors cursor-pointer shrink-0"
                      aria-label={tr('Quay lại danh sách bạn bè', 'Back to friends list')}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0 leading-tight">
                      <div className="text-[13px] font-bold text-[#333333] truncate flex items-center gap-2">
                        <span>{activeRoom?.title}</span>
                        {activeRoom &&
                          onlineKeys.has(
                            getChatIdentityKey(
                              activeRoom.targetAccount.profile,
                              activeRoom.targetAccount
                            )
                          ) && (
                            <span className="text-[10.5px] font-semibold text-[#558B00]">
                              {tr('Đang trực tuyến', 'Online')}
                            </span>
                          )}
                      </div>
                      <div className="text-[11px] text-[#666666] truncate">
                        {activeRoom?.subtitle}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSharePickerOpen((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-[1.5px] text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                      sharePickerOpen
                        ? 'bg-[#C9302C] hover:bg-[#AC2925] text-white'
                        : 'bg-[#7AB800] hover:bg-[#669900] text-white'
                    }`}
                    title={tr('Chia sẻ khóa học, tài liệu, bài thi', 'Share course, document, or quiz')}
                  >
                    {sharePickerOpen ? (
                      <>
                        <X className="w-3.5 h-3.5 shrink-0" />
                        <span>{tr('Đóng chia sẻ', 'Close')}</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{tr('Chia sẻ học liệu', 'Share item')}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Inline Share Picker Drawer (stays cleanly inside panelRef) */}
                {sharePickerOpen && (
                  <div className="flex-1 min-h-0 flex flex-col bg-[#FAFAFA] border-b border-[#E5E5E5]">
                    <div className="grid grid-cols-3 border-b border-[#DCDCDC] bg-white text-xs shrink-0">
                      {(
                        [
                          { id: 'course' as const, label: tr('Khóa học', 'Courses') },
                          { id: 'material' as const, label: tr('Tài liệu', 'Documents') },
                          { id: 'quiz' as const, label: tr('Bài kiểm tra', 'Exams') },
                        ]
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setShareCategory(tab.id)}
                          className={`py-2 px-2 font-bold text-center transition-colors cursor-pointer ${
                            shareCategory === tab.id
                              ? 'bg-[#FFF5EE] text-[#F26522] border-b-2 border-b-[#F26522]'
                              : 'text-[#555555] hover:text-[#005F69]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div className="p-2.5 bg-white border-b border-[#EAEAEA] space-y-2 shrink-0">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#888888] absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="chat-share-search"
                          name="chatShareSearch"
                          type="text"
                          autoComplete="off"
                          value={shareSearch}
                          onChange={(e) => setShareSearch(e.target.value)}
                          placeholder={tr('Lọc theo tên...', 'Filter by title...')}
                          aria-label={tr('Lọc học liệu theo tên', 'Filter study resources by title')}
                          className="w-full pl-8 pr-2.5 py-1.5 rounded-[1.5px] border border-[#DCDCDC] bg-white text-xs text-[#333333] focus:border-[#F26522] focus:outline-none"
                        />
                      </div>
                      <input
                        id="chat-share-note"
                        name="chatShareNote"
                        type="text"
                        autoComplete="off"
                        value={shareNote}
                        onChange={(e) => setShareNote(e.target.value)}
                        placeholder={tr('Lời nhắn kèm theo khi gửi...', 'Optional message...')}
                        aria-label={tr('Lời nhắn kèm theo khi gửi', 'Optional message when sharing')}
                        className="w-full px-2.5 py-1.5 rounded-[1.5px] border border-[#DCDCDC] bg-white text-xs text-[#333333] focus:border-[#7AB800] focus:outline-none"
                      />
                    </div>

                    <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                      {shareCategory === 'course' &&
                        (filteredShareCourses.length === 0 ? (
                          <div className="p-4 text-center text-xs text-[#888888]">
                            {tr('Không có khóa học phù hợp.', 'No matching courses.')}
                          </div>
                        ) : (
                          filteredShareCourses.map((c) => {
                            const matCount = courseMaterials.filter(
                              (m) => m.Course_ID === c.Course_ID
                            ).length;
                            const qCount = quizzes.filter((q) => q.Course_ID === c.Course_ID).length;
                            return (
                              <div
                                key={c.Course_ID}
                                className="p-2.5 bg-white border border-[#DCDCDC] flex items-center justify-between gap-2.5 rounded-[1.5px]"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#333333] truncate">
                                    {formatCourseDisplayName(c)}
                                  </div>
                                  <div className="text-[11px] text-[#666666] truncate mt-0.5">
                                    {c.Credits} {tr('TC', 'cr')} · {matCount}{' '}
                                    {tr('tài liệu', 'docs')} · {qCount} {tr('đề thi', 'quizzes')}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSendSharePayload(buildCourseAttachment(c))}
                                  className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
                                >
                                  {tr('Gửi', 'Send')}
                                </button>
                              </div>
                            );
                          })
                        ))}

                      {shareCategory === 'material' &&
                        (filteredShareMaterials.length === 0 ? (
                          <div className="p-4 text-center text-xs text-[#888888]">
                            {tr('Không có tài liệu phù hợp.', 'No matching documents.')}
                          </div>
                        ) : (
                          filteredShareMaterials.map((mat) => {
                            const course = courses.find((c) => c.Course_ID === mat.Course_ID);
                            return (
                              <div
                                key={mat.Material_ID}
                                className="p-2.5 bg-white border border-[#DCDCDC] flex items-center justify-between gap-2.5 rounded-[1.5px]"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#333333] truncate">
                                    {mat.Title}
                                  </div>
                                  <div className="text-[11px] text-[#666666] truncate mt-0.5">
                                    {course ? formatCourseDisplayName(course) : ''} ·{' '}
                                    {mat.Topic_Name || tr('Chung', 'General')}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSendSharePayload(buildMaterialAttachment(mat))}
                                  className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
                                >
                                  {tr('Gửi', 'Send')}
                                </button>
                              </div>
                            );
                          })
                        ))}

                      {shareCategory === 'quiz' &&
                        (filteredShareQuizzes.length === 0 ? (
                          <div className="p-4 text-center text-xs text-[#888888]">
                            {tr('Không có bài kiểm tra phù hợp.', 'No matching exams.')}
                          </div>
                        ) : (
                          filteredShareQuizzes.map((qz) => {
                            const course = courses.find((c) => c.Course_ID === qz.Course_ID);
                            const qCount = quizQuestions.filter(
                              (qq) => qq.Quiz_ID === qz.Quiz_ID
                            ).length;
                            return (
                              <div
                                key={qz.Quiz_ID}
                                className="p-2.5 bg-white border border-[#DCDCDC] flex items-center justify-between gap-2.5 rounded-[1.5px]"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#333333] truncate">
                                    {qz.Title}
                                  </div>
                                  <div className="text-[11px] text-[#666666] truncate mt-0.5">
                                    {course ? formatCourseDisplayName(course) : ''} · {qCount}{' '}
                                    {tr('câu hỏi', 'questions')}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSendSharePayload(buildQuizAttachment(qz))}
                                  className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
                                >
                                  {tr('Gửi', 'Send')}
                                </button>
                              </div>
                            );
                          })
                        ))}
                    </div>
                  </div>
                )}

                {/* Message Feed */}
                {!sharePickerOpen && (
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAFAFA]">
                    {activeMessages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-[#666666] space-y-2">
                        <MoodleChatIcon className="w-9 h-9 opacity-85" />
                        <p className="max-w-[260px] leading-relaxed">
                          {tr(
                            'Chưa có tin nhắn nào. Hãy bắt đầu trò chuyện hoặc chia sẻ tài liệu học tập với bạn bè!',
                            'No messages yet. Start chatting or share study resources with your friend!'
                          )}
                        </p>
                      </div>
                    ) : (
                      activeMessages.map((msg) => {
                        const isOwn = msg.senderKey === selfIdentityKey;
                        const att = msg.attachment;
                        const isSaved = Boolean(importedMsgIds[msg.id]);
                        const isImportingThis = importingMsgId === msg.id;

                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                          >
                            {!isOwn && (
                              <div className="text-[11px] font-semibold text-[#005F69] mb-0.5 px-0.5">
                                {msg.senderName}
                                {msg.senderStudentId ? ` · ${msg.senderStudentId}` : ''}
                              </div>
                            )}

                            <div
                              className={`rounded-[1.5px] max-w-[86%] px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-wrap break-words ${
                                isOwn
                                  ? 'bg-[#005F69] text-white border-r-[3px] border-r-[#F26522]'
                                  : 'bg-white border border-[#DCDCDC] text-[#333333]'
                              }`}
                            >
                              {msg.text && <div>{msg.text}</div>}

                              {att && (
                                <div
                                  className={`rounded-[1.5px] mt-2 p-2.5 bg-white text-[#333333] border border-[#DCDCDC] ${getAttachmentAccentClass(
                                    att.kind
                                  )}`}
                                >
                                  <div className="text-[10.5px] font-bold uppercase tracking-wide">
                                    {getAttachmentKindLabel(att.kind)}
                                  </div>
                                  <div className="text-xs font-bold text-[#333333] mt-0.5">
                                    {att.title}
                                  </div>
                                  <div className="text-[11px] text-[#666666] mt-0.5">
                                    {att.subtitle}
                                  </div>

                                  {!isOwn && (
                                    <div className="mt-2 pt-2 border-t border-[#EEEEEE] flex items-center justify-between gap-2">
                                      {isSaved ? (
                                        <span className="text-[11px] font-bold text-[#558B00]">
                                          {tr('Đã lưu vào học phần', 'Saved to course')}
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => openImportDrawerForMsg(msg)}
                                          className="px-2.5 py-1 rounded-[1.5px] bg-[#7AB800] hover:bg-[#669900] text-white text-[11px] font-bold transition-colors cursor-pointer"
                                        >
                                          {tr('Lưu vào học phần', 'Save to course')}
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {isImportingThis && !isSaved && (
                                    <div className="mt-2 pt-2 border-t border-[#E5E5E5] space-y-2 text-[11px]">
                                      <div className="flex flex-wrap gap-3 font-semibold text-[#333333]">
                                        {courses.length > 0 && (
                                          <label
                                            htmlFor={`chat-dest-existing-${msg.id}`}
                                            className="inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <input
                                              id={`chat-dest-existing-${msg.id}`}
                                              name={`chat-dest-mode-${msg.id}`}
                                              type="radio"
                                              checked={destMode === 'existing_course'}
                                              onChange={() => setDestMode('existing_course')}
                                              className="accent-[#F26522] cursor-pointer"
                                            />
                                            <span>{tr('Khóa học có sẵn', 'Existing course')}</span>
                                          </label>
                                        )}
                                        <label
                                          htmlFor={`chat-dest-new-${msg.id}`}
                                          className="inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <input
                                            id={`chat-dest-new-${msg.id}`}
                                            name={`chat-dest-mode-${msg.id}`}
                                            type="radio"
                                            checked={destMode === 'new_course'}
                                            onChange={() => setDestMode('new_course')}
                                            className="accent-[#F26522] cursor-pointer"
                                          />
                                          <span>{tr('Tạo khóa học mới', 'New course')}</span>
                                        </label>
                                      </div>

                                      {destMode === 'existing_course' && courses.length > 0 ? (
                                        <div className="space-y-1.5">
                                          <select
                                            id={`chat-dest-course-${msg.id}`}
                                            name="chatDestCourseId"
                                            value={destCourseId}
                                            onChange={(e) => setDestCourseId(e.target.value)}
                                            aria-label={tr('Chọn học phần đích', 'Select destination course')}
                                            className="w-full px-2 py-1.5 rounded-[1.5px] border border-[#CCCCCC] bg-white text-[11px] text-[#333333] focus:border-[#005F69] focus:outline-none"
                                          >
                                            {courses.map((c) => (
                                              <option key={c.Course_ID} value={c.Course_ID}>
                                                {formatCourseDisplayName(c)}
                                              </option>
                                            ))}
                                          </select>
                                          <input
                                            id={`chat-dest-section-${msg.id}`}
                                            name="chatDestSectionName"
                                            type="text"
                                            autoComplete="off"
                                            list={`chat-sec-${msg.id}`}
                                            value={destSectionName}
                                            onChange={(e) => setDestSectionName(e.target.value)}
                                            placeholder={tr('Chương hoặc Mục, VD: Chung', 'Section, e.g. General')}
                                            aria-label={tr('Chương hoặc mục lưu tài liệu', 'Section name')}
                                            className="w-full px-2 py-1.5 rounded-[1.5px] border border-[#CCCCCC] bg-white text-[11px] text-[#333333] focus:border-[#005F69] focus:outline-none"
                                          />
                                          <datalist id={`chat-sec-${msg.id}`}>
                                            {getCourseSections(destCourseId).map((sec) => (
                                              <option key={sec} value={sec} />
                                            ))}
                                          </datalist>
                                        </div>
                                      ) : (
                                        <div className="space-y-1.5">
                                          <input
                                            id={`chat-dest-new-code-${msg.id}`}
                                            name="chatDestNewCode"
                                            type="text"
                                            autoComplete="off"
                                            value={destNewCode}
                                            onChange={(e) => setDestNewCode(e.target.value)}
                                            placeholder={tr('Mã học phần', 'Course code')}
                                            aria-label={tr('Mã học phần mới', 'New course code')}
                                            className="w-full px-2 py-1.5 rounded-[1.5px] border border-[#CCCCCC] bg-white text-[11px] text-[#333333] focus:border-[#005F69] focus:outline-none"
                                          />
                                          <input
                                            id={`chat-dest-new-name-${msg.id}`}
                                            name="chatDestNewName"
                                            type="text"
                                            autoComplete="off"
                                            value={destNewName}
                                            onChange={(e) => setDestNewName(e.target.value)}
                                            placeholder={tr('Tên khóa học mới', 'New course name')}
                                            aria-label={tr('Tên khóa học mới', 'New course name')}
                                            className="w-full px-2 py-1.5 rounded-[1.5px] border border-[#CCCCCC] bg-white text-[11px] text-[#333333] focus:border-[#005F69] focus:outline-none"
                                          />
                                        </div>
                                      )}

                                      <div className="flex items-center justify-end gap-1.5 pt-1">
                                        <button
                                          type="button"
                                          onClick={() => setImportingMsgId(null)}
                                          className="px-2.5 py-1 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white font-semibold cursor-pointer"
                                        >
                                          {tr('Hủy', 'Cancel')}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onImportSharedItem(att, {
                                              mode: destMode,
                                              courseId: destCourseId,
                                              sectionName: destSectionName.trim() || 'Chung',
                                              newCourseCode: destNewCode.trim(),
                                              newCourseName:
                                                destNewName.trim() ||
                                                att.courseNameHint ||
                                                att.title,
                                            });
                                            setImportedMsgIds((prev) => ({
                                              ...prev,
                                              [msg.id]: true,
                                            }));
                                            setImportingMsgId(null);
                                          }}
                                          className="px-3 py-1 rounded-[1.5px] bg-[#7AB800] hover:bg-[#669900] text-white font-bold cursor-pointer"
                                        >
                                          {tr('Xác nhận lưu', 'Confirm')}
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                              <div
                                className={`text-[10px] mt-1 tabular-nums text-right ${
                                  isOwn ? 'text-white/75' : 'text-[#888888]'
                                }`}
                              >
                                {formatMessageTime(msg.createdAt)}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                )}

                {/* Typing Status */}
                {activeTyping && !sharePickerOpen && (
                  <div className="px-3.5 py-1 bg-[#FAFAFA] text-[11px] text-[#F26522] font-medium shrink-0">
                    {activeTyping.senderName} {tr('đang nhập...', 'is typing...')}
                  </div>
                )}

                {/* Message Composer with Orange Send Button (#F26522) */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-2.5 border-t border-[#E5E5E5] bg-white flex items-end gap-2 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setSharePickerOpen((v) => !v)}
                    className={`p-2 rounded-[1.5px] border transition-colors cursor-pointer shrink-0 ${
                      sharePickerOpen
                        ? 'bg-[#7AB800] border-[#7AB800] text-white'
                        : 'border-[#DCDCDC] bg-[#FAFAFA] hover:border-[#7AB800] hover:text-[#558B00] text-[#555555]'
                    }`}
                    title={tr('Đính kèm khóa học, tài liệu, bài thi', 'Attach course, document, or quiz')}
                    aria-label={tr('Đính kèm học liệu', 'Attach study resource')}
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  <textarea
                    id="chat-message-draft"
                    name="chatMessageDraft"
                    rows={1}
                    value={draftText}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={tr('Nhập tin nhắn, nhấn Enter để gửi...', 'Type a message, press Enter to send...')}
                    aria-label={tr('Nội dung tin nhắn', 'Chat message')}
                    className="flex-1 px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] bg-white text-xs text-[#333333] focus:border-[#F26522] focus:outline-none resize-none max-h-24"
                  />

                  <button
                    type="submit"
                    disabled={!draftText.trim() || !activeRoomId}
                    className="px-3.5 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] disabled:bg-[#D5D5D5] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0" />
                    <span>{tr('Gửi', 'Send')}</span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Floating Action Button (FAB) — Teal matching Navbar (#005F69) with Solid Full-Color Chat Icon */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          className="fixed bottom-4 right-5 z-40 h-11 px-5 rounded-full bg-[#005F69] hover:bg-[#004c54] text-white shadow-[0_4px_14px_rgba(0,95,105,0.36)] flex items-center gap-2.5 text-[14.5px] font-bold transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
          title={tr('Mở trò chuyện bạn bè', 'Open friends chat')}
          aria-label={tr('Mở Chat', 'Open Chat')}
        >
          <SolidChatBubbleIcon className="w-5 h-5 text-white shrink-0" />
          <span className="whitespace-nowrap leading-none">{tr('Chat', 'Chat')}</span>
          {totalUnread > 0 && (
            <span className="absolute -top-1.5 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#F26522] text-white text-[11px] font-bold flex items-center justify-center tabular-nums shadow">
              {totalUnread > 99 ? '99+' : totalUnread}
            </span>
          )}
        </button>
      )}
    </>
  );
}
