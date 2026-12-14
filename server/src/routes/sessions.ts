import { Router, Request, Response } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import {
  db,
  sessions,
  sessionParticipants,
  users,
  questions,
  sessionNotes,
  codeExecutions,
} from '../db';
import { authenticateToken, requireRole, AuthRequest } from '../middleware/auth';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '../utils/roomCode';

const router = Router();

// Every session route needs a logged-in user. Who the user is always comes
// from the JWT, never from the request body.
router.use(authenticateToken);

type Session = typeof sessions.$inferSelect;

const currentUser = (req: Request) => (req as AuthRequest).user!;

/** Reads :roomCode, normalizes it, and loads the session. Sends 400/404 itself when it can't. */
async function loadSession(req: Request, res: Response): Promise<Session | null> {
  const roomCode = normalizeRoomCode(String(req.params.roomCode || ''));
  if (!isValidRoomCode(roomCode)) {
    res.status(400).json({ success: false, error: 'That room code is not valid' });
    return null;
  }
  const found = await db.select().from(sessions).where(eq(sessions.roomCode, roomCode)).limit(1);
  if (found.length === 0) {
    res.status(404).json({ success: false, error: 'Room not found' });
    return null;
  }
  return found[0];
}

/** The room as the client sees it: session fields, host, participants and the caller's place in it. */
async function roomView(session: Session, userId: string) {
  const [host] = await db
    .select({ id: users.id, name: users.name, avatarUrl: users.avatarUrl })
    .from(users)
    .where(eq(users.id, session.hostId))
    .limit(1);

  const participants = await db
    .select({
      id: sessionParticipants.id,
      role: sessionParticipants.role,
      joinedAt: sessionParticipants.joinedAt,
      leftAt: sessionParticipants.leftAt,
      user: { id: users.id, name: users.name, avatarUrl: users.avatarUrl },
    })
    .from(sessionParticipants)
    .leftJoin(users, eq(sessionParticipants.userId, users.id))
    .where(eq(sessionParticipants.sessionId, session.id));

  const isHost = session.hostId === userId;
  const isParticipant = participants.some(
    (p) => p.user?.id === userId && p.role === 'participant' && !p.leftAt
  );

  return {
    id: session.id,
    roomCode: session.roomCode,
    title: session.title,
    mode: session.mode,
    language: session.language,
    isActive: session.isActive,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    host,
    participants: participants.filter((p) => p.role === 'participant' && !p.leftAt),
    isHost,
    isParticipant,
  };
}

const fail = (res: Response, error: unknown, message: string) => {
  console.error(`${message}:`, error);
  res.status(500).json({ success: false, error: message });
};

// GET /api/sessions/mine - active rooms the current user hosts
router.get('/mine', async (req, res) => {
  try {
    const mine = await db
      .select({
        id: sessions.id,
        roomCode: sessions.roomCode,
        title: sessions.title,
        mode: sessions.mode,
        startedAt: sessions.startedAt,
      })
      .from(sessions)
      .where(and(eq(sessions.hostId, currentUser(req).userId), eq(sessions.isActive, true)))
      .orderBy(desc(sessions.startedAt));
    res.json({ success: true, data: mine });
  } catch (error) {
    fail(res, error, 'Failed to load your rooms');
  }
});

// POST /api/sessions - create a room. Teachers get teaching rooms, interviewers get interview rooms.
router.post('/', requireRole('teacher', 'interviewer'), async (req, res) => {
  try {
    const user = currentUser(req);
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ success: false, error: 'Give the room a title' });
    }
    if (title.length > 100) {
      return res.status(400).json({ success: false, error: 'Title must be 100 characters or fewer' });
    }
    const mode = user.role === 'teacher' ? 'teaching' : 'interview';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'javascript';

    // Codes are random, so a clash is very unlikely; retry a few times if one happens.
    let created: Session | undefined;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      const roomCode = generateRoomCode();
      const rows = await db
        .insert(sessions)
        .values({ roomCode, title, mode, hostId: user.userId, language })
        .onConflictDoNothing({ target: sessions.roomCode })
        .returning();
      created = rows[0];
    }
    if (!created) {
      return fail(res, 'room code collisions', 'Could not create a room, please try again');
    }

    await db.insert(sessionParticipants).values({
      sessionId: created.id,
      userId: user.userId,
      role: 'host',
    });

    res.status(201).json({ success: true, data: await roomView(created, user.userId) });
  } catch (error) {
    fail(res, error, 'Failed to create room');
  }
});

// GET /api/sessions/:roomCode - room details for anyone logged in who has the code
router.get('/:roomCode', async (req, res) => {
  try {
    const session = await loadSession(req, res);
    if (!session) return;
    res.json({ success: true, data: await roomView(session, currentUser(req).userId) });
  } catch (error) {
    fail(res, error, 'Failed to load room');
  }
});

// POST /api/sessions/:roomCode/join - safe to call again; rejoining just works
router.post('/:roomCode/join', async (req, res) => {
  try {
    const session = await loadSession(req, res);
    if (!session) return;
    const { userId } = currentUser(req);

    if (!session.isActive) {
      return res.status(410).json({ success: false, error: 'This session has ended' });
    }

    if (session.hostId !== userId) {
      const existing = await db
        .select()
        .from(sessionParticipants)
        .where(
          and(
            eq(sessionParticipants.sessionId, session.id),
            eq(sessionParticipants.userId, userId),
            eq(sessionParticipants.role, 'participant')
          )
        )
        .limit(1);

      if (existing.length === 0) {
        await db
          .insert(sessionParticipants)
          .values({ sessionId: session.id, userId, role: 'participant' });
      } else if (existing[0].leftAt) {
        await db
          .update(sessionParticipants)
          .set({ leftAt: null, joinedAt: new Date() })
          .where(eq(sessionParticipants.id, existing[0].id));
      }
    }

    res.json({ success: true, data: await roomView(session, userId) });
  } catch (error) {
    fail(res, error, 'Failed to join room');
  }
});

// POST /api/sessions/:roomCode/leave
router.post('/:roomCode/leave', async (req, res) => {
  try {
    const session = await loadSession(req, res);
    if (!session) return;
    await db
      .update(sessionParticipants)
      .set({ leftAt: new Date() })
      .where(
        and(
          eq(sessionParticipants.sessionId, session.id),
          eq(sessionParticipants.userId, currentUser(req).userId),
          eq(sessionParticipants.role, 'participant'),
          isNull(sessionParticipants.leftAt)
        )
      );
    res.json({ success: true });
  } catch (error) {
    fail(res, error, 'Failed to leave room');
  }
});

// Host-only routes below.
function requireHost(session: Session, req: Request, res: Response): boolean {
  if (session.hostId !== currentUser(req).userId) {
    res.status(403).json({ success: false, error: 'Only the host can do that' });
    return false;
  }
  return true;
}

// PUT /api/sessions/:roomCode - update title, code or language (host only)
router.put('/:roomCode', async (req, res) => {
  try {
    const session = await loadSession(req, res);
    if (!session || !requireHost(session, req, res)) return;

    const { title, code, language } = req.body ?? {};
    const updateData: Partial<typeof sessions.$inferInsert> = { updatedAt: new Date() };
    if (typeof title === 'string' && title.trim()) updateData.title = title.trim().slice(0, 100);
    if (typeof code === 'string') updateData.code = code;
    if (typeof language === 'string') updateData.language = language;

    const [updated] = await db
      .update(sessions)
      .set(updateData)
      .where(eq(sessions.id, session.id))
      .returning();
    res.json({ success: true, data: await roomView(updated, currentUser(req).userId) });
  } catch (error) {
    fail(res, error, 'Failed to update room');
  }
});

// POST /api/sessions/:roomCode/end - end the session for everyone (host only)
router.post('/:roomCode/end', async (req, res) => {
  try {
    const session = await loadSession(req, res);
    if (!session || !requireHost(session, req, res)) return;

    const now = new Date();
    const [ended] = await db
      .update(sessions)
      .set({ isActive: false, endedAt: now, updatedAt: now })
      .where(eq(sessions.id, session.id))
      .returning();
    await db
      .update(sessionParticipants)
      .set({ leftAt: now })
      .where(and(eq(sessionParticipants.sessionId, session.id), isNull(sessionParticipants.leftAt)));

    res.json({ success: true, data: await roomView(ended, currentUser(req).userId) });
  } catch (error) {
    fail(res, error, 'Failed to end room');
  }
});

// DELETE /api/sessions/:roomCode - delete the room and everything in it (host only)
router.delete('/:roomCode', async (req, res) => {
  try {
    const session = await loadSession(req, res);
    if (!session || !requireHost(session, req, res)) return;

    // One batch, so it either all goes or none of it does.
    await db.batch([
      db.delete(codeExecutions).where(eq(codeExecutions.sessionId, session.id)),
      db.delete(sessionNotes).where(eq(sessionNotes.sessionId, session.id)),
      db.delete(questions).where(eq(questions.sessionId, session.id)),
      db.delete(sessionParticipants).where(eq(sessionParticipants.sessionId, session.id)),
      db.delete(sessions).where(eq(sessions.id, session.id)),
    ]);
    res.json({ success: true });
  } catch (error) {
    fail(res, error, 'Failed to delete room');
  }
});

export default router;
