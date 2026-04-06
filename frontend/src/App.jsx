import { Navigate, Route, Routes } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'
import HomePage from './pages/HomePage'
import AiInputPage from './pages/AiInputPage'
import AiResultPage from './pages/AiResultPage'
import ThreeDViewPage from './pages/ThreeDViewPage'

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/home" element={<HomePage />} />
      <Route path="/ai-input" element={<AiInputPage />} />
      <Route path="/ai-result" element={<AiResultPage />} />
      <Route path="/3d-view" element={<ThreeDViewPage />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}

export default App
