import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Briefcase, Copy, Check, LogIn, Square } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createRoom, endRoom, getMyRooms, roomLink } from '../services/rooms';
import { RoomMode, RoomSummary } from '../types/room';
import './JoinRoom.css';
import './StartSession.css';

interface StartSessionProps {
  mode: RoomMode;
}

export const StartSession: React.FC<StartSessionProps> = ({ mode }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const isTeaching = mode === 'teaching';
  const ModeIcon = isTeaching ? BookOpen : Briefcase;

  const loadRooms = useCallback(async () => {
    try {
      setRooms(await getMyRooms());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your rooms');
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Give the room a title');
      return;
    }
    setIsCreating(true);
    try {
      const room = await createRoom(title.trim());
      navigate(`/room/${room.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the room');
      setIsCreating(false);
    }
  };

  const handleEnd = async (roomCode: string) => {
    if (!window.confirm(`End room ${roomCode}? Nobody will be able to join it again.`)) return;
    try {
      await endRoom(roomCode);
      setRooms((prev) => prev.filter((r) => r.roomCode !== roomCode));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not end the room');
    }
  };

  const handleCopy = async (roomCode: string) => {
    try {
      await navigator.clipboard.writeText(roomLink(roomCode));
      setCopiedCode(roomCode);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      window.prompt('Copy this link:', roomLink(roomCode));
    }
  };

  return (
    <div className="join-room-page">
      <div className="join-room-container start-session-container">
        <div className="join-room-header">
          <img src="/codeLinkaLogo.png" alt="CodeLinka" className="join-logo" />
          <div className={`start-session-mode ${isTeaching ? 'teaching' : ''}`}>
            <ModeIcon size={14} />
            <span>{isTeaching ? 'TEACHING' : 'INTERVIEW'}</span>
          </div>
          <h1>{isTeaching ? 'Start a class' : 'Start an interview'}</h1>
          {user && (
            <p className="welcome-text">
              Welcome, <strong>{user.name}</strong>
            </p>
          )}
        </div>

        <form onSubmit={handleCreate} className="join-room-form">
          <div className="form-group">
            <label htmlFor="roomTitle">Room title</label>
            <input
              type="text"
              id="roomTitle"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isTeaching ? 'e.g. Arrays and pointers, lesson 3' : 'e.g. Frontend interview with Priya'}
              maxLength={100}
              autoFocus
            />
          </div>

          {error && <p className="error-message">{error}</p>}

          <button type="submit" className="join-button" disabled={isCreating}>
            {isCreating ? 'Creating...' : 'Create room'}
          </button>
        </form>

        <div className="my-rooms">
          <h2 className="my-rooms-title">Your active rooms</h2>
          {roomsLoading ? (
            <p className="my-rooms-empty">Loading...</p>
          ) : rooms.length === 0 ? (
            <p className="my-rooms-empty">No active rooms yet. Create one above.</p>
          ) : (
            <ul className="my-rooms-list">
              {rooms.map((room) => (
                <li key={room.id} className="my-room">
                  <div className="my-room-info">
                    <span className="my-room-title">{room.title}</span>
                    <span className="my-room-meta">
                      <code>{room.roomCode}</code> · started{' '}
                      {new Date(room.startedAt).toLocaleString([], {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                  <div className="my-room-actions">
                    <button
                      className="my-room-btn"
                      onClick={() => handleCopy(room.roomCode)}
                      title="Copy invite link"
                    >
                      {copiedCode === room.roomCode ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                    <button
                      className="my-room-btn"
                      onClick={() => navigate(`/room/${room.roomCode}`)}
                      title="Open room"
                    >
                      <LogIn size={16} />
                    </button>
                    <button
                      className="my-room-btn danger"
                      onClick={() => handleEnd(room.roomCode)}
                      title="End room"
                    >
                      <Square size={16} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="join-room-footer">
          <button onClick={logout} className="logout-link">
            Logout
          </button>
        </div>
      </div>
    </div>
  );
};

export default StartSession;
