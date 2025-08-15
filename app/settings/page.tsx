'use client'

import { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Save, Clock, MapPin, Users } from 'lucide-react'

interface WorkHours {
  [day: string]: {
    start: string
    end: string
  }
}

interface Buffers {
  before: number
  after: number
}

interface Preferences {
  workHours: WorkHours
  buffers: Buffers
  considerTravelTime: boolean
  autoConfirm: boolean
  defaultDuration: number
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

export default function SettingsPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [preferences, setPreferences] = useState<Preferences | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (session?.user?.id) {
      fetchPreferences()
    }
  }, [session])

  const fetchPreferences = async () => {
    try {
      const response = await fetch('/api/user/preferences')
      if (response.ok) {
        const prefs = await response.json()
        setPreferences(prefs)
      }
    } catch (error) {
      console.error('Error fetching preferences:', error)
    }
  }

  const handleSave = async () => {
    if (!preferences) return

    setIsSaving(true)
    try {
      const response = await fetch('/api/user/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preferences),
      })

      if (response.ok) {
        alert('Settings saved successfully!')
      } else {
        alert('Failed to save settings')
      }
    } catch (error) {
      console.error('Error saving preferences:', error)
      alert('Failed to save settings')
    } finally {
      setIsSaving(false)
    }
  }

  const updateWorkHours = (day: string, field: 'start' | 'end', value: string) => {
    if (!preferences) return

    setPreferences(prev => ({
      ...prev!,
      workHours: {
        ...prev!.workHours,
        [day]: {
          ...prev!.workHours[day],
          [field]: value,
        },
      },
    }))
  }

  const updateBuffers = (field: 'before' | 'after', value: number) => {
    if (!preferences) return

    setPreferences(prev => ({
      ...prev!,
      buffers: {
        ...prev!.buffers,
        [field]: value,
      },
    }))
  }

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  if (!session) {
    router.push('/')
    return null
  }

  if (!preferences) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading settings...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/')}
              className="p-2 text-gray-500 hover:text-gray-700 rounded"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-semibold text-gray-900">Settings</h1>
          </div>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-6">
        <div className="space-y-6">
          {/* Work Hours */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Work Hours</h2>
            </div>
            <p className="text-gray-600 mb-4">
              Define your available hours for each day of the week. The agent will only suggest times within these hours.
            </p>
            
            <div className="space-y-3">
              {DAYS.map((day) => (
                <div key={day} className="flex items-center gap-4">
                  <div className="w-24 text-sm font-medium text-gray-700 capitalize">
                    {day}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={preferences.workHours[day]?.start || ''}
                      onChange={(e) => updateWorkHours(day, 'start', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <span className="text-gray-500">to</span>
                    <input
                      type="time"
                      value={preferences.workHours[day]?.end || ''}
                      onChange={(e) => updateWorkHours(day, 'end', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Buffers */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Time Buffers</h2>
            </div>
            <p className="text-gray-600 mb-4">
              Set buffer times before and after events to allow for preparation and travel.
            </p>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Buffer before events (minutes)
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={preferences.buffers.before}
                  onChange={(e) => updateBuffers('before', parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Buffer after events (minutes)
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={preferences.buffers.after}
                  onChange={(e) => updateBuffers('after', parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Travel Time */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <MapPin className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Travel Time</h2>
            </div>
            <p className="text-gray-600 mb-4">
              When enabled, the agent will consider travel time between events with locations and suggest alternative times if needed.
            </p>
            
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={preferences.considerTravelTime}
                onChange={(e) => setPreferences(prev => ({
                  ...prev!,
                  considerTravelTime: e.target.checked,
                }))}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-700">
                Consider travel time between events
              </span>
            </label>
          </div>

          {/* Default Duration */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Default Duration</h2>
            </div>
            <p className="text-gray-600 mb-4">
              Set the default duration for events when not specified.
            </p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Default event duration (minutes)
              </label>
              <input
                type="number"
                min="15"
                max="480"
                step="15"
                value={preferences.defaultDuration}
                onChange={(e) => setPreferences(prev => ({
                  ...prev!,
                  defaultDuration: parseInt(e.target.value) || 60,
                }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Auto Confirm */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Users className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Auto Confirm</h2>
            </div>
            <p className="text-gray-600 mb-4">
              When enabled, events will be automatically confirmed without requiring manual approval.
            </p>
            
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={preferences.autoConfirm}
                onChange={(e) => setPreferences(prev => ({
                  ...prev!,
                  autoConfirm: e.target.checked,
                }))}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-700">
                Automatically confirm events
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}
