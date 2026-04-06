import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import Input from '../components/Input'
import { saveDesignContext } from '../utils/storage'

const BUDGET_LIMIT = 50000

function AiInputPage() {
  const navigate = useNavigate()
  const [roomType, setRoomType] = useState('')
  const [roomSizeSqFt, setRoomSizeSqFt] = useState('')
  const [roomLengthFt, setRoomLengthFt] = useState('')
  const [roomBreadthFt, setRoomBreadthFt] = useState('')
  const [targetBudget, setTargetBudget] = useState('')
  const [aesthetic, setAesthetic] = useState('')
  const [colorTheme, setColorTheme] = useState('')
  const [qualityProfile, setQualityProfile] = useState('balanced')
  const [imageFile, setImageFile] = useState(null)

  const handleSubmit = (event) => {
    event.preventDefault()

    const numericTargetBudget = Number(targetBudget)
    if (numericTargetBudget > BUDGET_LIMIT) {
      window.alert(`Budget exceeded. Keep it within ${BUDGET_LIMIT.toLocaleString()} for this flow.`)
    }

    const previewUrl = imageFile ? URL.createObjectURL(imageFile) : ''

    const payload = {
      roomType,
      roomSizeSqFt: Number(roomSizeSqFt || 0),
      roomLengthFt: Number(roomLengthFt || 0),
      roomBreadthFt: Number(roomBreadthFt || 0),
      targetBudget: numericTargetBudget,
      aesthetic,
      colorTheme,
      qualityProfile,
      imagePreview: previewUrl,
      imageFile,
    }

    saveDesignContext({ payload, result: null, updatedAt: Date.now() })
    navigate('/ai-result', { state: payload })
  }

  return (
    <main className="app-shell page-enter">
      <Card>
        <h1 className="font-display text-2xl font-semibold text-slate-900">AI Design Input</h1>
        <p className="mt-1 text-sm text-slate-500">Share your space details and let AI craft your concept.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Input
            id="roomType"
            label="Room Type"
            placeholder="Living Room, Bedroom, Kitchen..."
            value={roomType}
            onChange={(e) => setRoomType(e.target.value)}
            required
          />
          <Input
            id="roomSizeSqFt"
            label="Room Size (Square Feet)"
            type="number"
            placeholder="e.g. 320"
            value={roomSizeSqFt}
            onChange={(e) => setRoomSizeSqFt(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="roomLengthFt"
              label="Length (ft)"
              type="number"
              placeholder="e.g. 20"
              value={roomLengthFt}
              onChange={(e) => setRoomLengthFt(e.target.value)}
              required
            />
            <Input
              id="roomBreadthFt"
              label="Breadth (ft)"
              type="number"
              placeholder="e.g. 16"
              value={roomBreadthFt}
              onChange={(e) => setRoomBreadthFt(e.target.value)}
              required
            />
          </div>
          <Input
            id="targetBudget"
            label="Target Budget"
            type="number"
            placeholder="e.g. 25000"
            value={targetBudget}
            onChange={(e) => setTargetBudget(e.target.value)}
            required
          />
          <Input
            id="aesthetic"
            label="Aesthetic"
            placeholder="Scandinavian, Japandi, Modern Rustic..."
            value={aesthetic}
            onChange={(e) => setAesthetic(e.target.value)}
            required
          />
          <Input
            id="colorTheme"
            label="Color Theme"
            placeholder="Warm Earth, Sage & Oak, Monochrome..."
            value={colorTheme}
            onChange={(e) => setColorTheme(e.target.value)}
            required
          />

          <div className="space-y-2">
            <label htmlFor="qualityProfile" className="block text-sm font-medium text-slate-700">
              Generation Mode
            </label>
            <select
              id="qualityProfile"
              value={qualityProfile}
              onChange={(e) => setQualityProfile(e.target.value)}
              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm"
            >
              <option value="fast">Fast (quicker, lower detail)</option>
              <option value="balanced">Balanced (recommended)</option>
              <option value="quality">Quality (slowest, sharpest)</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="image" className="block text-sm font-medium text-slate-700">
              Upload Image
            </label>
            <input
              id="image"
              type="file"
              accept="image/*"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
            />
          </div>

          <Button type="submit">Generate AI Design</Button>
        </form>
      </Card>
    </main>
  )
}

export default AiInputPage