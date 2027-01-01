import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

interface ChatMessageRecord {
  id: string;
  roomId: string;
  senderKey: string;
  senderAccountId: string;
  senderStudentId: string;
  senderName: string;
  text: string;
  attachment?: Record<string, unknown>;
  createdAt: string;
}

interface ChatStoreFile {
  rooms: Record<string, ChatMessageRecord[]>;
}

interface ClientSession {
  ws: WebSocket;
  identityKey: string;
  accountId: string;
  studentId: string;
  fullName: string;
  major: string;
  joinedRooms: Set<string>;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'chat-store.json');
const PORT = Number(process.env.PORT || 3000);
const MAX_MESSAGES_PER_ROOM = 200;
const MAX_MESSAGE_LENGTH = 2000;

function loadStore(): ChatStoreFile {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { rooms: {} };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ChatStoreFile>;
    if (parsed && parsed.rooms && typeof parsed.rooms === 'object') {
      return { rooms: parsed.rooms };
    }
  } catch {
    // Fallback to clean store if unreadable
  }
  return { rooms: {} };
}

let chatStore: ChatStoreFile = loadStore();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(chatStore, null, 2), 'utf8');
    } catch {
      // Ignore disk write issues in constrained containers
    }
  }, 200);
}

function getRoomMessages(roomId: string): ChatMessageRecord[] {
  const list = chatStore.rooms[roomId];
  return Array.isArray(list) ? list : [];
}

function appendRoomMessage(msg: ChatMessageRecord): boolean {
  const current = getRoomMessages(msg.roomId);
  if (current.some((existing) => existing.id === msg.id)) {
    return false;
  }
  const next = [...current, msg].slice(-MAX_MESSAGES_PER_ROOM);
  chatStore.rooms[msg.roomId] = next;
  schedulePersist();
  return true;
}

function sanitizeRoomId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 140);
}

function extractDmParticipants(roomId: string): [string, string] | null {
  if (!roomId.startsWith('dm:')) return null;
  const parts = roomId.slice(3).split('__');
  if (parts.length !== 2) return null;
  const first = parts[0].trim();
  const second = parts[1].trim();
  if (!first || !second) return null;
  return [first, second];
}

function sessionMatchesKey(peer: ClientSession, key: string): boolean {
  if (!key) return false;
  if (peer.identityKey && peer.identityKey === key) return true;
  if (key.startsWith('SID:') && peer.studentId && peer.studentId.toUpperCase() === key.slice(4).toUpperCase()) {
    return true;
  }
  if (key.startsWith('ACC:') && peer.accountId && peer.accountId === key.slice(4)) {
    return true;
  }
  return false;
}

function canSessionAccessRoom(peer: ClientSession, roomId: string): boolean {
  const participants = extractDmParticipants(roomId);
  if (!participants) return true;
  if (!peer.identityKey && !peer.accountId && !peer.studentId) return false;
  return sessionMatchesKey(peer, participants[0]) || sessionMatchesKey(peer, participants[1]);
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/chat/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/chat/rooms/:roomId/messages', (req, res) => {
    const roomId = sanitizeRoomId(req.params.roomId);
    if (!roomId) {
      res.status(400).json({ error: 'Invalid roomId' });
      return;
    }
    res.json({ roomId, messages: getRoomMessages(roomId) });
  });

  app.post('/api/chat/rooms/summary', (req, res) => {
    const rawIds = Array.isArray(req.body?.roomIds) ? (req.body.roomIds as unknown[]) : [];
    const summaries: Record<string, { lastMessage: ChatMessageRecord | null; count: number }> = {};
    for (const raw of rawIds.slice(0, 60)) {
      const roomId = sanitizeRoomId(raw);
      if (!roomId) continue;
      const list = getRoomMessages(roomId);
      summaries[roomId] = {
        lastMessage: list.length > 0 ? list[list.length - 1] : null,
        count: list.length,
      };
    }
    res.json({ summaries });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/chat',
    maxPayload: 15 * 1024 * 1024,
  });
  const clients = new Map<WebSocket, ClientSession>();

  const broadcastPresence = () => {
    const onlineKeys = new Set<string>();
    const onlineAccountIds = new Set<string>();
    const onlineStudentIds = new Set<string>();
    for (const session of clients.values()) {
      if (session.identityKey) onlineKeys.add(session.identityKey);
      if (session.accountId) onlineAccountIds.add(session.accountId);
      if (session.studentId) onlineStudentIds.add(session.studentId.toUpperCase());
    }
    const payload = {
      type: 'presence:list',
      onlineKeys: Array.from(onlineKeys),
      onlineAccountIds: Array.from(onlineAccountIds),
      onlineStudentIds: Array.from(onlineStudentIds),
    };
    for (const session of clients.values()) {
      sendJson(session.ws, payload);
    }
  };

  wss.on('connection', (ws) => {
    const session: ClientSession = {
      ws,
      identityKey: '',
      accountId: '',
      studentId: '',
      fullName: '',
      major: '',
      joinedRooms: new Set<string>(),
    };
    clients.set(ws, session);

    ws.on('message', (rawData) => {
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!parsed || typeof parsed.type !== 'string') return;

      if (parsed.type === 'auth:identify') {
        const nextIdentityKey = typeof parsed.identityKey === 'string' ? parsed.identityKey.trim() : '';
        if (session.identityKey && session.identityKey !== nextIdentityKey) {
          session.joinedRooms.clear();
        }
        session.identityKey = nextIdentityKey;
        session.accountId = typeof parsed.accountId === 'string' ? parsed.accountId.trim() : '';
        session.studentId = typeof parsed.studentId === 'string' ? parsed.studentId.trim() : '';
        session.fullName = typeof parsed.fullName === 'string' ? parsed.fullName.trim() : '';
        session.major = typeof parsed.major === 'string' ? parsed.major.trim() : '';
        broadcastPresence();
        return;
      }

      if (parsed.type === 'room:join') {
        const roomId = sanitizeRoomId(parsed.roomId);
        if (!roomId || !canSessionAccessRoom(session, roomId)) return;
        session.joinedRooms.add(roomId);
        sendJson(ws, {
          type: 'room:history',
          roomId,
          messages: getRoomMessages(roomId),
        });
        return;
      }

      if (parsed.type === 'typing:set') {
        const roomId = sanitizeRoomId(parsed.roomId);
        if (!roomId || !canSessionAccessRoom(session, roomId)) return;
        const payload = {
          type: 'typing:update',
          roomId,
          senderKey: session.identityKey || (typeof parsed.senderKey === 'string' ? parsed.senderKey : ''),
          senderName: session.fullName || (typeof parsed.senderName === 'string' ? parsed.senderName : ''),
          isTyping: Boolean(parsed.isTyping),
        };
        for (const peer of clients.values()) {
          if (peer.ws !== ws && peer.joinedRooms.has(roomId) && canSessionAccessRoom(peer, roomId)) {
            sendJson(peer.ws, payload);
          }
        }
        return;
      }

      if (parsed.type === 'message:send') {
        const roomId = sanitizeRoomId(parsed.roomId);
        const text = typeof parsed.text === 'string' ? parsed.text.trim().slice(0, MAX_MESSAGE_LENGTH) : '';
        const rawAttachment = parsed.attachment;
        const validAttachment =
          rawAttachment &&
          typeof rawAttachment === 'object' &&
          !Array.isArray(rawAttachment) &&
          typeof (rawAttachment as Record<string, unknown>).kind === 'string' &&
          typeof (rawAttachment as Record<string, unknown>).title === 'string'
            ? (rawAttachment as Record<string, unknown>)
            : undefined;
        if (!roomId || (!text && !validAttachment) || !canSessionAccessRoom(session, roomId)) return;

        const id =
          typeof parsed.id === 'string' && parsed.id.trim()
            ? parsed.id.trim().slice(0, 80)
            : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

        const message: ChatMessageRecord = {
          id,
          roomId,
          senderKey:
            typeof parsed.senderKey === 'string' && parsed.senderKey.trim()
              ? parsed.senderKey.trim()
              : session.identityKey,
          senderAccountId:
            typeof parsed.senderAccountId === 'string' && parsed.senderAccountId.trim()
              ? parsed.senderAccountId.trim()
              : session.accountId,
          senderStudentId:
            typeof parsed.senderStudentId === 'string' && parsed.senderStudentId.trim()
              ? parsed.senderStudentId.trim()
              : session.studentId,
          senderName:
            typeof parsed.senderName === 'string' && parsed.senderName.trim()
              ? parsed.senderName.trim()
              : session.fullName || 'Sinh viên',
          text,
          ...(validAttachment ? { attachment: validAttachment } : {}),
          createdAt:
            typeof parsed.createdAt === 'string' && parsed.createdAt.trim()
              ? parsed.createdAt.trim()
              : new Date().toISOString(),
        };

        const inserted = appendRoomMessage(message);
        if (!inserted) return;

        session.joinedRooms.add(roomId);
        for (const peer of clients.values()) {
          if (!canSessionAccessRoom(peer, roomId)) continue;
          if (peer.joinedRooms.has(roomId)) {
            sendJson(peer.ws, {
              type: 'message:new',
              roomId,
              message,
            });
          } else {
            sendJson(peer.ws, {
              type: 'room:notify',
              roomId,
              message,
            });
          }
        }
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      broadcastPresence();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
