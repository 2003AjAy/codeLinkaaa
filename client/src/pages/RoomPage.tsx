import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useEditor } from '../hooks/useEditor';
import { InterviewEditor } from '../components/InterviewEditor';
import {
  ApiError,
  endRoom,
  getRoom,
  isValidRoomCode,
  joinRoom,
  leaveRoom,
  normalizeRoomCode,
} from '../services/rooms';
import { Room } from '../types/room';
import './JoinRoom.css';

// How often to re-check the room (participants, whether the host ended it).
// Real-time sync will replace this polling.
const POLL_INTERVAL_MS = 10_000;

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; room: Room }
  | { status: 'error'; title: string; message: string };

function describeError(err: unknown): { title: string; message: string } {
  if (err instanceof ApiError) {
    if (err.status === 404) {
      return { title: 'Room not found', message: 'Check the room code and try again.' };
    }
    if (err.status === 410) {
      return { title: 'This session has ended', message: 'The host has closed this room.' };
    }
    return { title: 'Could not open the room', message: err.message };
  }
  return { title: 'Could not open the room', message: 'Something went wrong. Please try again.' };
}

export const RoomPage: React.FC = () => {
  const params = useParams<{ roomCode: string }>();
  const roomCode = normalizeRoomCode(params.roomCode || '');
  const navigate = useNavigate();
  const { user, isLoading: authLoading, isAuthenticated, login } = useAuth();
  const editor = useEditor();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const homePath =
    user?.role === 'teacher' ? '/teaching' : user?.role === 'interviewer' ? '/interview' : '/join';

  // Join (or rejoin) the room once we know who the user is.
  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    if (!isValidRoomCode(roomCode)) {
      setState({
        status: 'error',
        title: 'That room code is not valid',
        message: 'Room codes are 6 letters and numbers, like K7P2QX.',
      });
      return;
    }
    localStorage.removeItem('pendingRoomId');
    let cancelled = false;
    joinRoom(roomCode)
      .then((room) => !cancelled && setState({ status: 'ready', room }))
      .catch((err) => !cancelled && setState({ status: 'error', ...describeError(err) }));
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, roomCode]);

  // Keep participants and the room's status up to date.
  const isReady = state.status === 'ready';
  useEffect(() => {
    if (!isReady) return;
    const timer = setInterval(async () => {
      try {
        const room = await getRoom(roomCode);
        if (!room.isActive) {
          setState({
            status: 'error',
            title: 'This session has ended',
            message: room.isHost ? 'You ended this room.' : 'The host has closed this room.',
          });
        } else {
          setState({ status: 'ready', room });
        }
      } catch {
        // A missed poll is fine; try again next time.
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isReady, roomCode]);

  const handleEnd = useCallback(async () => {
    if (!window.confirm('End this session for everyone? Nobody will be able to rejoin.')) return;
    try {
      await endRoom(roomCode);
      navigate(homePath);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not end the session');
    }
  }, [roomCode, navigate, homePath]);

  const handleLeave = useCallback(async () => {
    try {
      await leaveRoom(roomCode);
    } catch {
      // Leaving should never trap the user in the room.
    }
    navigate(homePath);
  }, [roomCode, navigate, homePath]);

  if (authLoading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading...</p>
      </div>
    );
  }

  // Opened an invite link while logged out: log in, then come straight back here.
  if (!isAuthenticated) {
    return (
      <RoomMessage
        title="Join this room"
        message={
          <>
            You've been invited to room <code className="room-code-inline">{roomCode}</code>. Log in
            to join.
          </>
        }
        actionLabel="Log in to join"
        onAction={() => login('user', roomCode)}
      />
    );
  }

  if (state.status === 'loading') {
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Joining room {roomCode}...</p>
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <RoomMessage
        title={state.title}
        message={state.message}
        actionLabel="Back"
        onAction={() => navigate(homePath)}
      />
    );
  }

  const { room } = state;
  return (
    <InterviewEditor
      code={editor.code}
      language={editor.language}
      theme={editor.theme}
      output={editor.output}
      isRunning={editor.isRunning}
      onCodeChange={editor.setCode}
      onLanguageChange={editor.setLanguage}
      onThemeChange={editor.setTheme}
      onRun={editor.runCode}
      onClearCode={editor.clearCode}
      onClearOutput={editor.clearOutput}
      mode={room.mode}
      room={{
        roomCode: room.roomCode,
        title: room.title,
        isHost: room.isHost,
        startedAt: room.startedAt,
        hostName: room.host?.name ?? 'Host',
        participantNames: room.participants.map((p) => p.user?.name ?? 'Guest'),
      }}
      onEndSession={handleEnd}
      onLeaveSession={handleLeave}
    />
  );
};

interface RoomMessageProps {
  title: string;
  message: React.ReactNode;
  actionLabel: string;
  onAction: () => void;
}

const RoomMessage: React.FC<RoomMessageProps> = ({ title, message, actionLabel, onAction }) => (
  <div className="join-room-page">
    <div className="join-room-container">
      <div className="join-room-header">
        <img src="/codeLinkaLogo.png" alt="CodeLinka" className="join-logo" />
        <h1>{title}</h1>
        <p className="welcome-text">{message}</p>
      </div>
      <button className="join-button room-message-btn" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  </div>
);

export default RoomPage;
