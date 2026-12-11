import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import Home from './pages/Home';
import Room from './pages/Room';

const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

function App() {
  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <Router>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/room/:roomCode" element={<Room />} />
        </Routes>
      </Router>
    </GoogleOAuthProvider>
  );
}

export default App;