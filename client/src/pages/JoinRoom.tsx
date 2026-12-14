import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError, isValidRoomCode, joinRoom, normalizeRoomCode } from '../services/rooms';
import './JoinRoom.css';

function joinErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 404) return 'No room has that code. Check it and try again.';
    if (err.status === 410) return 'That session has ended.';
    return err.message;
  }
  return 'Could not join the room. Please try again.';
}

export const JoinRoom: React.FC = () => {
  const { user, logout, pendingRoomId, clearPendingRoom } = useAuth();
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const autoJoinTried = useRef(false);

  const handleJoinRoom = useCallback(
    async (input: string) => {
      const code = normalizeRoomCode(input);
      setError('');
      if (!isValidRoomCode(code)) {
        setError('Room codes are 6 letters and numbers, like K7P2QX.');
        return;
      }
      setIsJoining(true);
      try {
        // Ask the server first so a wrong or ended code shows an error here.
        await joinRoom(code);
        clearPendingRoom();
        navigate(`/room/${code}`);
      } catch (err) {
        clearPendingRoom();
        setError(joinErrorMessage(err));
        setIsJoining(false);
      }
    },
    [clearPendingRoom, navigate]
  );

  // Came back from login with a room code typed before logging in: join it.
  useEffect(() => {
    if (pendingRoomId && !autoJoinTried.current) {
      autoJoinTried.current = true;
      setRoomCode(pendingRoomId);
      handleJoinRoom(pendingRoomId);
    }
  }, [pendingRoomId, handleJoinRoom]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    handleJoinRoom(roomCode);
  };

  return (
    <div className="join-room-page">
      <div className="join-room-container">
        <div className="join-room-header">
          <img src="/codeLinkaLogo.png" alt="CodeLinka" className="join-logo" />
          <h1>Join a Room</h1>
          {user && (
            <p className="welcome-text">
              Welcome, <strong>{user.name}</strong>
            </p>
          )}
        </div>

        <form onSubmit={handleJoin} className="join-room-form">
          <div className="form-group">
            <label htmlFor="roomCode">Room code</label>
            <input
              type="text"
              id="roomCode"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="e.g. K7P2QX"
              maxLength={12}
              autoComplete="off"
              autoFocus
            />
            <p className="join-room-hint">Ask your host for the 6-character code, or open their invite link.</p>
          </div>

          {error && <p className="error-message">{error}</p>}

          <button type="submit" className="join-button" disabled={isJoining}>
            {isJoining ? 'Joining...' : 'Join Room'}
          </button>
        </form>

        <div className="join-room-footer">
          <button onClick={logout} className="logout-link">
            Logout
          </button>
        </div>
      </div>
    </div>
  );
};
