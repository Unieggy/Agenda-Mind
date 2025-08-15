'use client'

import { useState, useEffect, useRef } from 'react'
import { useSession, signIn, signOut } from 'next-auth/react'
import { Calendar, Settings, LogOut, Send, Clock, MapPin, Users, Video } from 'lucide-react'
import { formatDateTime, formatDuration, parseDuration } from '@/lib/utils'
import type { PreviewCard, Question, AgentResponse } from '@/lib/types'

interface Message {
  id: string
  text: string
  type: 'user' | 'agent'
  timestamp: Date
  response?: AgentResponse
}

export default function Home() {
  const { data: session, status } = useSession()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [preferences, setPreferences] = useState<any>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (session?.user?.id) {
      fetchPreferences()
    }
  }, [session])

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      text: input,
      type: 'user',
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    try {
      const response = await fetch('/api/agent/handle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: input,
          considerTravelTime: preferences?.considerTravelTime || false,
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to process request')
      }

      const agentResponse: AgentResponse = await response.json()

      const agentMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: agentResponse.type === 'question' ? agentResponse.message : 'Here\'s what I found:',
        type: 'agent',
        timestamp: new Date(),
        response: agentResponse,
      }

      setMessages(prev => [...prev, agentMessage])
    } catch (error) {
      console.error('Error:', error)
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        text: 'Sorry, I encountered an error. Please try again.',
        type: 'agent',
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirm = async (response: AgentResponse) => {
    if (response.type !== 'preview') return

    setIsLoading(true)

    try {
      const commitResponse = await fetch('/api/calendar/commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operation: response.operation,
          eventSpec: response.eventSpec,
          eventUpdate: response.eventUpdate,
          eventId: response.eventId,
          idempotencyKey: response.idempotencyKey,
        }),
      })

      if (!commitResponse.ok) {
        throw new Error('Failed to commit changes')
      }

      const result = await commitResponse.json()

      const successMessage: Message = {
        id: Date.now().toString(),
        text: `Successfully ${response.operation}d the event!`,
        type: 'agent',
        timestamp: new Date(),
      }

      setMessages(prev => [...prev, successMessage])
    } catch (error) {
      console.error('Error committing:', error)
      const errorMessage: Message = {
        id: Date.now().toString(),
        text: 'Failed to commit changes. Please try again.',
        type: 'agent',
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const renderPreviewCard = (response: PreviewCard) => {
    const eventSpec = response.eventSpec || response.eventUpdate

    return (
      <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Calendar className="w-5 h-5 text-blue-600" />
          <h3 className="font-semibold text-gray-900">
            {response.operation === 'create' ? 'Create Event' : 
             response.operation === 'update' ? 'Update Event' : 'Cancel Event'}
          </h3>
        </div>

        {eventSpec && (
          <div className="space-y-2 mb-4">
            <div className="flex items-center gap-2">
              <span className="font-medium">Title:</span>
              <span>{eventSpec.title}</span>
            </div>
            
            {eventSpec.start && (
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-500" />
                <span>{formatDateTime(eventSpec.start, session?.user?.timezone || 'UTC')}</span>
                {eventSpec.duration && (
                  <span className="text-gray-500">
                    ({formatDuration(parseDuration(eventSpec.duration))})
                  </span>
                )}
              </div>
            )}

            {eventSpec.location && (
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-gray-500" />
                <span>{eventSpec.location}</span>
              </div>
            )}

            {eventSpec.attendees && eventSpec.attendees.length > 0 && (
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-gray-500" />
                <span>{eventSpec.attendees.join(', ')}</span>
              </div>
            )}

            {eventSpec.addMeetLink && (
              <div className="flex items-center gap-2 text-blue-600">
                <Video className="w-4 h-4" />
                <span>Google Meet link will be added</span>
              </div>
            )}
          </div>
        )}

        {response.conflicts && response.conflicts.length > 0 && (
          <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded">
            <p className="text-yellow-800 text-sm font-medium mb-2">⚠️ Time conflict detected</p>
            <p className="text-yellow-700 text-sm">
              This time conflicts with an existing event. Consider the alternatives below.
            </p>
          </div>
        )}

        {response.alternatives && response.alternatives.length > 0 && (
          <div className="mb-4">
            <p className="text-sm font-medium text-gray-700 mb-2">Alternative times:</p>
            <div className="space-y-1">
              {response.alternatives.map((alt, index) => (
                <div key={index} className="text-sm text-gray-600">
                  {formatDateTime(alt.start, session?.user?.timezone || 'UTC')}
                  {alt.travelOk === false && (
                    <span className="ml-2 text-red-600 text-xs">⚠️ Travel time too tight</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={() => handleConfirm(response)}
            disabled={isLoading}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {isLoading ? 'Processing...' : 'Confirm'}
          </button>
          <button
            onClick={() => setMessages(prev => prev.slice(0, -1))}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full bg-white rounded-lg shadow-md p-8">
          <div className="text-center">
            <Calendar className="w-16 h-16 text-blue-600 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Calendar Agent</h1>
            <p className="text-gray-600 mb-6">
              AI-powered scheduling assistant for Google Calendar
            </p>
            <button
              onClick={() => signIn('google')}
              className="w-full bg-blue-600 text-white py-3 px-4 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Sign in with Google
            </button>
          </div>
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
            <Calendar className="w-8 h-8 text-blue-600" />
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Calendar Agent</h1>
              <p className="text-sm text-gray-500">
                {session.user?.email} • {session.user?.timezone || 'UTC'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.location.href = '/settings'}
              className="p-2 text-gray-500 hover:text-gray-700 rounded"
            >
              <Settings className="w-5 h-5" />
            </button>
            <button
              onClick={() => signOut()}
              className="p-2 text-gray-500 hover:text-gray-700 rounded"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Chat Interface */}
      <div className="max-w-4xl mx-auto px-4 py-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 h-[600px] flex flex-col">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && (
              <div className="text-center text-gray-500 mt-8">
                <Calendar className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                <p>Start by asking me to schedule something!</p>
                <p className="text-sm mt-2">Try: "meeting with John tomorrow at 2pm for 1 hour"</p>
              </div>
            )}
            
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] p-3 rounded-lg ${
                    message.type === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-900'
                  }`}
                >
                  <p className="text-sm">{message.text}</p>
                  {message.response?.type === 'preview' && (
                    <div className="mt-3">
                      {renderPreviewCard(message.response)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-gray-100 p-3 rounded-lg">
                  <div className="flex items-center gap-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                    <span className="text-sm text-gray-600">Thinking...</span>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t border-gray-200 p-4">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tell me what you'd like to schedule..."
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isLoading}
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
