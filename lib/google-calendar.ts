import { google } from 'googleapis'
import { decrypt } from './utils'
import { prisma } from './db'
import type { GoogleCalendarEvent, TravelTimeResponse } from './types'

export class GoogleCalendarService {
  private userId: string
  private accessToken: string

  constructor(userId: string, accessToken: string) {
    this.userId = userId
    this.accessToken = accessToken
  }

  private getCalendar() {
    const oauth2Client = new google.auth.OAuth2()
    oauth2Client.setCredentials({
      access_token: this.accessToken,
    })

    return google.calendar({ version: 'v3', auth: oauth2Client })
  }

  async checkFreeBusy(start: string, end: string) {
    try {
      const calendar = this.getCalendar()
      const response = await calendar.freebusy.query({
        requestBody: {
          timeMin: start,
          timeMax: end,
          items: [{ id: 'primary' }],
        },
      })

      return response.data.calendars?.primary?.busy || []
    } catch (error) {
      console.error('Error checking free/busy:', error)
      throw new Error('Failed to check calendar availability')
    }
  }

  async suggestSlots(
    durationMinutes: number,
    start: string,
    end: string,
    workHours: any,
    buffers: any,
    considerTravelTime: boolean = false
  ) {
    try {
      const busy = await this.checkFreeBusy(start, end)
      const slots: Array<{ start: string; end: string; travelOk?: boolean }> = []
      
      let currentTime = new Date(start)
      const endTime = new Date(end)

      while (currentTime < endTime) {
        const slotEnd = new Date(currentTime.getTime() + durationMinutes * 60000)
        
        if (slotEnd > endTime) break

        // Check if slot conflicts with busy times
        const conflicts = busy.filter((busySlot: any) => {
          const busyStart = new Date(busySlot.start)
          const busyEnd = new Date(busySlot.end)
          return (
            (currentTime >= busyStart && currentTime < busyEnd) ||
            (slotEnd > busyStart && slotEnd <= busyEnd) ||
            (currentTime <= busyStart && slotEnd >= busyEnd)
          )
        })

        if (conflicts.length === 0) {
          // Check work hours
          const dayOfWeek = currentTime.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
          const timeStr = currentTime.toLocaleTimeString('en-US', { 
            hour12: false, 
            hour: '2-digit', 
            minute: '2-digit' 
          })
          
          const dayHours = workHours[dayOfWeek]
          const isWorkHours = dayHours && timeStr >= dayHours.start && timeStr <= dayHours.end

          if (isWorkHours) {
            let travelOk = true
            
            if (considerTravelTime) {
              // Check travel time with adjacent events
              const adjacentEvents = await this.getAdjacentEvents(currentTime.toISOString())
              if (adjacentEvents.previous || adjacentEvents.next) {
                travelOk = await this.checkTravelTime(
                  adjacentEvents.previous,
                  adjacentEvents.next,
                  currentTime.toISOString(),
                  slotEnd.toISOString()
                )
              }
            }

            slots.push({
              start: currentTime.toISOString(),
              end: slotEnd.toISOString(),
              travelOk,
            })
          }
        }

        // Move to next potential slot (with buffer consideration)
        currentTime = new Date(currentTime.getTime() + (buffers.before + buffers.after + 30) * 60000)
      }

      return slots.slice(0, 3) // Return top 3 slots
    } catch (error) {
      console.error('Error suggesting slots:', error)
      throw new Error('Failed to suggest available slots')
    }
  }

  async getAdjacentEvents(eventStart: string) {
    try {
      const calendar = this.getCalendar()
      const startOfDay = new Date(eventStart)
      startOfDay.setHours(0, 0, 0, 0)
      
      const endOfDay = new Date(eventStart)
      endOfDay.setHours(23, 59, 59, 999)

      const response = await calendar.events.list({
        calendarId: 'primary',
        timeMin: startOfDay.toISOString(),
        timeMax: endOfDay.toISOString(),
        singleEvents: true,
        orderBy: 'startTime',
      })

      const events = response.data.items || []
      const eventTime = new Date(eventStart)
      
      const previous = events
        .filter((event: any) => new Date(event.end.dateTime || event.end.date) <= eventTime)
        .pop()
      
      const next = events
        .filter((event: any) => new Date(event.start.dateTime || event.start.date) >= eventTime)
        .shift()

      return { previous, next }
    } catch (error) {
      console.error('Error getting adjacent events:', error)
      return { previous: null, next: null }
    }
  }

  async checkTravelTime(
    previousEvent: any,
    nextEvent: any,
    proposedStart: string,
    proposedEnd: string
  ): Promise<boolean> {
    // This is a simplified implementation
    // In a real app, you'd call Google Maps Distance Matrix API
    if (!previousEvent?.location || !nextEvent?.location) {
      return true
    }

    // For MVP, assume travel time is 30 minutes if locations are different
    const gap = new Date(proposedStart).getTime() - new Date(previousEvent.end.dateTime).getTime()
    const gapMinutes = gap / (1000 * 60)
    
    return gapMinutes >= 45 // 30 min travel + 15 min buffer
  }

  async createEvent(eventSpec: any): Promise<GoogleCalendarEvent> {
    try {
      const calendar = this.getCalendar()
      
      const eventData: any = {
        summary: eventSpec.title,
        description: eventSpec.description,
        location: eventSpec.location,
        start: {
          dateTime: eventSpec.start,
          timeZone: 'UTC',
        },
        end: {
          dateTime: eventSpec.end || new Date(new Date(eventSpec.start).getTime() + (eventSpec.duration || 60) * 60000).toISOString(),
          timeZone: 'UTC',
        },
        attendees: eventSpec.attendees?.map((email: string) => ({ email })),
      }

      if (eventSpec.addMeetLink) {
        eventData.conferenceData = {
          createRequest: {
            requestId: `meet_${Date.now()}`,
            conferenceSolutionKey: {
              type: 'hangoutsMeet',
            },
          },
        }
      }

      const response = await calendar.events.insert({
        calendarId: 'primary',
        requestBody: eventData,
        conferenceDataVersion: eventSpec.addMeetLink ? 1 : 0,
      })

      return response.data as GoogleCalendarEvent
    } catch (error) {
      console.error('Error creating event:', error)
      throw new Error('Failed to create calendar event')
    }
  }

  async updateEvent(eventId: string, updates: any): Promise<GoogleCalendarEvent> {
    try {
      const calendar = this.getCalendar()
      
      const eventData: any = {}
      if (updates.title) eventData.summary = updates.title
      if (updates.description) eventData.description = updates.description
      if (updates.location) eventData.location = updates.location
      if (updates.start) eventData.start = { dateTime: updates.start, timeZone: 'UTC' }
      if (updates.end) eventData.end = { dateTime: updates.end, timeZone: 'UTC' }
      if (updates.attendees) eventData.attendees = updates.attendees.map((email: string) => ({ email }))

      const response = await calendar.events.patch({
        calendarId: 'primary',
        eventId,
        requestBody: eventData,
      })

      return response.data as GoogleCalendarEvent
    } catch (error) {
      console.error('Error updating event:', error)
      throw new Error('Failed to update calendar event')
    }
  }

  async deleteEvent(eventId: string): Promise<void> {
    try {
      const calendar = this.getCalendar()
      await calendar.events.delete({
        calendarId: 'primary',
        eventId,
      })
    } catch (error) {
      console.error('Error deleting event:', error)
      throw new Error('Failed to delete calendar event')
    }
  }

  async findEvents(query: string, startDate?: string, endDate?: string): Promise<GoogleCalendarEvent[]> {
    try {
      const calendar = this.getCalendar()
      
      const response = await calendar.events.list({
        calendarId: 'primary',
        q: query,
        timeMin: startDate,
        timeMax: endDate,
        singleEvents: true,
        orderBy: 'startTime',
        maxResults: 10,
      })

      return (response.data.items || []) as GoogleCalendarEvent[]
    } catch (error) {
      console.error('Error finding events:', error)
      throw new Error('Failed to search calendar events')
    }
  }

  async getEvent(eventId: string): Promise<GoogleCalendarEvent> {
    try {
      const calendar = this.getCalendar()
      const response = await calendar.events.get({
        calendarId: 'primary',
        eventId,
      })

      return response.data as GoogleCalendarEvent
    } catch (error) {
      console.error('Error getting event:', error)
      throw new Error('Failed to get calendar event')
    }
  }
}

export async function getGoogleCalendarService(userId: string): Promise<GoogleCalendarService> {
  const account = await prisma.account.findFirst({
    where: { userId },
  })

  if (!account?.access_token) {
    throw new Error('No access token available')
  }

  const accessToken = decrypt(account.access_token, process.env.NEXTAUTH_SECRET!)
  return new GoogleCalendarService(userId, accessToken)
}
