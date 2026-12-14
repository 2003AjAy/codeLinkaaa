import { type JSX } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LandingPage } from './components/LandingPage';
import { JoinRoom } from './pages/JoinRoom';
import { StartSession } from './pages/StartSession';
import { RoomPage } from './pages/RoomPage';
import './App.css';

function App(): JSX.Element {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />

          {/* Hosts: create a room or reopen one of theirs */}
          <Route
            path="/teaching"
            element={
              <ProtectedRoute allowedRoles={['teacher']}>
                <StartSession mode="teaching" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/interview"
            element={
              <ProtectedRoute allowedRoles={['interviewer']}>
                <StartSession mode="interview" />
              </ProtectedRoute>
            }
          />

          {/* Anyone logged in can join a room by its code */}
          <Route
            path="/join"
            element={
              <ProtectedRoute>
                <JoinRoom />
              </ProtectedRoute>
            }
          />

          {/* Not wrapped in ProtectedRoute: a logged-out visitor with an invite
              link gets a "Log in to join" screen instead of losing the link. */}
          <Route path="/room/:roomCode" element={<RoomPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
