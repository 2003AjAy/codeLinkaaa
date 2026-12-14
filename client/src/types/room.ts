export type RoomMode = 'teaching' | 'interview';

export interface RoomUser {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface RoomParticipant {
  id: string;
  role: 'host' | 'participant';
  joinedAt: string;
  leftAt: string | null;
  user: RoomUser | null;
}

export interface Room {
  id: string;
  roomCode: string;
  title: string;
  mode: RoomMode;
  language: string | null;
  isActive: boolean;
  startedAt: string;
  endedAt: string | null;
  host: RoomUser | undefined;
  participants: RoomParticipant[];
  isHost: boolean;
  isParticipant: boolean;
}

export interface RoomSummary {
  id: string;
  roomCode: string;
  title: string;
  mode: RoomMode;
  startedAt: string;
}
