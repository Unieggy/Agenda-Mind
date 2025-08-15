import OpenAI from 'openai'
import { parse } from 'chrono-node'
import { parseDuration, formatDuration } from './utils'
import type { 
  EventSpec, 
  EventUpdate, 
  PreviewCard, 
  Question, 
  AgentResponse,
  WorkHours,
  Buffers 
} from './types'

export class LLMService {
  private openai: OpenAI

  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    })
  }

  async handleUserInput(
    text: string,
    calendarService: any,
    preferences: { workHours: WorkHours; buffers: Buffers; considerTravelTime: boolean; defaultDuration: number }
  ): Promise<AgentResponse> {
    try {
      // First, try to parse the intent using the LLM
      const intent = await this.parseIntent(text)
      
      if ('type' in intent && intent.type === 'question') {
        return intent
      }

      // Handle different operations
      if ('operation' in intent) {
        switch (intent.operation) {
          case 'create':
            return await this.handleCreateEvent(text, intent, calendarService, preferences)
          case 'update':
            return await this.handleUpdateEvent(text, intent, calendarService, preferences)
          case 'cancel':
            return await this.handleCancelEvent(text, intent, calendarService)
          case 'find':
            return await this.handleFindEvents(text, intent, calendarService)
          default:
            return {
              type: 'question',
              message: 'I\'m not sure what you\'d like me to do. Could you please clarify?',
            }
        }
      }
      
      return {
        type: 'question',
        message: 'I\'m not sure what you\'d like me to do. Could you please clarify?',
      }
    } catch (error) {
      console.error('Error handling user input:', error)
      return {
        type: 'question',
        message: 'I encountered an error processing your request. Please try again.',
      }
    }
  }

  private async parseIntent(text: string): Promise<{ operation: string; details?: any } | Question> {
    const prompt = `
You are an AI calendar assistant. Analyze the user's request and determine the operation they want to perform.

Operations:
- create: User wants to create a new event
- update: User wants to modify an existing event (reschedule, change details)
- cancel: User wants to cancel/delete an event
- find: User wants to find or see events

User request: "${text}"

Respond with JSON only:
{
  "operation": "create|update|cancel|find",
  "details": {
    // Additional parsed information if available
  }
}
`

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.1,
      })

      const content = response.choices[0]?.message?.content
      if (!content) {
        return {
          type: 'question',
          message: 'I couldn\'t understand your request. Could you please rephrase it?',
        }
      }

      const parsed = JSON.parse(content)
      return parsed
    } catch (error) {
      console.error('Error parsing intent:', error)
      return {
        type: 'question',
        message: 'I couldn\'t understand your request. Could you please rephrase it?',
      }
    }
  }

  private async handleCreateEvent(
    text: string,
    intent: any,
    calendarService: any,
    preferences: { workHours: WorkHours; buffers: Buffers; considerTravelTime: boolean; defaultDuration: number }
  ): Promise<PreviewCard | Question> {
    // Parse event details using chrono-node as fallback
    const parsed = parse(text)
    if (parsed.length === 0) {
      return {
        type: 'question',
        message: 'I couldn\'t determine when you want to schedule this event. Could you please specify a date and time?',
      }
    }

    const dateInfo = parsed[0]
    const startDate = dateInfo.start.date()
    const duration = dateInfo.end ? 
      Math.round((dateInfo.end.date().getTime() - startDate.getTime()) / 60000) : 
      preferences.defaultDuration

    // Extract title and other details
    const title = this.extractTitle(text, dateInfo.text)
    const location = this.extractLocation(text)
    const attendees = this.extractAttendees(text)
    const addMeetLink = text.toLowerCase().includes('meet') || text.toLowerCase().includes('link')

    // Check for conflicts
    const endDate = new Date(startDate.getTime() + duration * 60000)
    const conflicts = await calendarService.checkFreeBusy(startDate.toISOString(), endDate.toISOString())

    if (conflicts.length > 0) {
      // Suggest alternatives
      const alternatives = await calendarService.suggestSlots(
        duration,
        startDate.toISOString(),
        new Date(startDate.getTime() + 24 * 60 * 60 * 1000).toISOString(), // Next 24 hours
        preferences.workHours,
        preferences.buffers,
        preferences.considerTravelTime
      )

      return {
        type: 'preview',
        operation: 'create',
        eventSpec: {
          title,
          start: startDate.toISOString(),
          duration: `PT${duration}M`,
          location,
          attendees,
          addMeetLink,
        },
        conflicts: conflicts.map((c: any) => ({
          start: c.start,
          end: c.end,
          title: 'Existing event',
        })),
        alternatives,
      }
    }

    return {
      type: 'preview',
      operation: 'create',
      eventSpec: {
        title,
        start: startDate.toISOString(),
        duration: `PT${duration}M`,
        location,
        attendees,
        addMeetLink,
      },
    }
  }

  private async handleUpdateEvent(
    text: string,
    intent: any,
    calendarService: any,
    preferences: { workHours: WorkHours; buffers: Buffers; considerTravelTime: boolean; defaultDuration: number }
  ): Promise<PreviewCard | Question> {
    // Find the event to update
    const eventTitle = this.extractEventTitle(text)
    const events = await calendarService.findEvents(eventTitle)

    if (events.length === 0) {
      return {
        type: 'question',
        message: `I couldn't find any events matching "${eventTitle}". Could you please be more specific?`,
      }
    }

    if (events.length > 1) {
      return {
        type: 'question',
        message: `I found multiple events matching "${eventTitle}". Please specify which one you'd like to update.`,
      }
    }

    const event = events[0]
    const parsed = parse(text)
    
    if (parsed.length === 0) {
      return {
        type: 'question',
        message: 'I couldn\'t determine the new time for this event. Could you please specify when you want to reschedule it?',
      }
    }

    const newStart = parsed[0].start.date()
    const duration = parsed[0].end ? 
      Math.round((parsed[0].end.date().getTime() - newStart.getTime()) / 60000) : 
      Math.round((new Date(event.end.dateTime).getTime() - new Date(event.start.dateTime).getTime()) / 60000)

    const newEnd = new Date(newStart.getTime() + duration * 60000)

    // Check for conflicts
    const conflicts = await calendarService.checkFreeBusy(newStart.toISOString(), newEnd.toISOString())

    if (conflicts.length > 0) {
      const alternatives = await calendarService.suggestSlots(
        duration,
        newStart.toISOString(),
        new Date(newStart.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        preferences.workHours,
        preferences.buffers,
        preferences.considerTravelTime
      )

      return {
        type: 'preview',
        operation: 'update',
        eventId: event.id,
        eventUpdate: {
          eventId: event.id,
          start: newStart.toISOString(),
          end: newEnd.toISOString(),
        },
        conflicts: conflicts.map((c: any) => ({
          start: c.start,
          end: c.end,
          title: 'Existing event',
        })),
        alternatives,
      }
    }

    return {
      type: 'preview',
      operation: 'update',
      eventId: event.id,
      eventUpdate: {
        eventId: event.id,
        start: newStart.toISOString(),
        end: newEnd.toISOString(),
      },
    }
  }

  private async handleCancelEvent(
    text: string,
    intent: any,
    calendarService: any
  ): Promise<PreviewCard | Question> {
    const eventTitle = this.extractEventTitle(text)
    const events = await calendarService.findEvents(eventTitle)

    if (events.length === 0) {
      return {
        type: 'question',
        message: `I couldn't find any events matching "${eventTitle}". Could you please be more specific?`,
      }
    }

    if (events.length > 1) {
      return {
        type: 'question',
        message: `I found multiple events matching "${eventTitle}". Please specify which one you'd like to cancel.`,
      }
    }

    const event = events[0]

    return {
      type: 'preview',
      operation: 'cancel',
      eventId: event.id,
    }
  }

  private async handleFindEvents(
    text: string,
    intent: any,
    calendarService: any
  ): Promise<PreviewCard | Question> {
    const query = this.extractSearchQuery(text)
    const events = await calendarService.findEvents(query)

    if (events.length === 0) {
      return {
        type: 'question',
        message: `I couldn't find any events matching "${query}".`,
      }
    }

    // For find operations, we'll return a summary instead of a preview
    return {
      type: 'question',
      message: `I found ${events.length} events: ${events.map((e: any) => e.summary).join(', ')}`,
    }
  }

  private extractTitle(text: string, dateText: string): string {
    // Remove date/time information and common words to extract title
    let title = text
      .replace(dateText, '')
      .replace(/\b(meeting|appointment|call|event)\b/gi, '')
      .replace(/\b(with|at|for|on)\b/gi, '')
      .trim()

    // If title is too short, use a default
    if (title.length < 3) {
      title = 'Meeting'
    }

    return title
  }

  private extractLocation(text: string): string | undefined {
    const locationMatch = text.match(/\b(at|in)\s+([^,]+?)(?:\s|$)/i)
    return locationMatch ? locationMatch[2].trim() : undefined
  }

  private extractAttendees(text: string): string[] {
    const emailMatches = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g)
    return emailMatches || []
  }

  private extractEventTitle(text: string): string {
    // Extract the event title from reschedule/cancel requests
    const patterns = [
      /(?:move|reschedule|cancel)\s+(.+?)\s+(?:to|for|on)/i,
      /(?:cancel)\s+(.+?)\s+(?:tomorrow|today|next)/i,
    ]

    for (const pattern of patterns) {
      const match = text.match(pattern)
      if (match) return match[1].trim()
    }

    // Fallback: extract words that might be the event title
    const words = text.split(/\s+/)
    const skipWords = ['move', 'reschedule', 'cancel', 'to', 'for', 'on', 'at', 'with', 'tomorrow', 'today', 'next']
    const titleWords = words.filter(word => !skipWords.includes(word.toLowerCase()))
    
    return titleWords.slice(0, 3).join(' ')
  }

  private extractSearchQuery(text: string): string {
    // Extract search terms from "what's my Thursday afternoon look like" type queries
    const patterns = [
      /what'?s?\s+(?:my\s+)?(.+?)\s+(?:look\s+like|schedule)/i,
      /show\s+me\s+(.+)/i,
      /find\s+(.+)/i,
    ]

    for (const pattern of patterns) {
      const match = text.match(pattern)
      if (match) return match[1].trim()
    }

    return text
  }
}
