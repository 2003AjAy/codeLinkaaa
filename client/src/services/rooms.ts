import { Room, RoomSummary } from '../types/room';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

/** An error from the server, with its HTTP status (404 = no such room, 410 = ended, ...). */
export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include', // send the login cookie
      headers: { 'Content-Type': 'application/json', ...options.headers },
    });
  } catch {
    throw new ApiError('Could not reach the server. Make sure it is running.', 0);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) {
    throw new ApiError(body.error || `Server error (${response.status})`, response.status);
  }
  return body.data as T;
}

/** Room codes are 6 letters/digits; accept lower case, spaces and dashes. */
export const normalizeRoomCode = (input: string): string =>
  input.toUpperCase().replace(/[\s-]/g, '');

export const isValidRoomCode = (code: string): boolean =>
  /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code);

export const roomLink = (roomCode: string): string =>
  `${window.location.origin}/room/${roomCode}`;

export const createRoom = (title: string) =>
  request<Room>('/api/sessions', { method: 'POST', body: JSON.stringify({ title }) });

export const getMyRooms = () => request<RoomSummary[]>('/api/sessions/mine');

export const getRoom = (roomCode: string) =>
  request<Room>(`/api/sessions/${encodeURIComponent(roomCode)}`);

export const joinRoom = (roomCode: string) =>
  request<Room>(`/api/sessions/${encodeURIComponent(roomCode)}/join`, { method: 'POST' });

export const leaveRoom = (roomCode: string) =>
  request<void>(`/api/sessions/${encodeURIComponent(roomCode)}/leave`, { method: 'POST' });

export const endRoom = (roomCode: string) =>
  request<Room>(`/api/sessions/${encodeURIComponent(roomCode)}/end`, { method: 'POST' });
