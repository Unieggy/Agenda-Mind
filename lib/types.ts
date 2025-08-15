import { z } from 'zod'

// Event schemas
export const EventSpecSchema = z.object({
  title: z.string().min(1),
  start: z.string().datetime(),
  end: z.string().datetime().optional(),
  duration: z.string().optional(), // ISO 8601 duration
  location: z.string().optional(),
  attendees: z.array(z.string().email()).optional(),
  description: z.string().optional(),
  addMeetLink: z.boolean().default(false),
})

export const EventUpdateSchema = z.object({
  eventId: z.string(),
  title: z.string().optional(),
  start: z.string().datetime().optional(),
  end: z.string().datetime().optional(),
  duration: z.string().optional(),
  location: z.string().optional(),
  attendees: z.array(z.string().email()).optional(),
  description: z.string().optional(),
  addMeetLink: z.boolean().optional(),
})

// LLM Tool schemas
export const CheckFreeBusySchema = z.object({
  window: z.object({
    start: z.string().datetime(),
    end: z.string().datetime(),
  }),
})

export const SuggestSlotsSchema = z.object({
  durationIso: z.string(), // ISO 8601 duration
  window: z.object({
    start: z.string().datetime(),
    end: z.string().datetime(),
  }),
  constraints: z.object({
    workHours: z.boolean().default(true),
    travelTime: z.boolean().default(false),
  }).optional(),
})

export const GetTravelTimeSchema = z.object({
  origin: z.string(),
  destination: z.string(),
  departureIso: z.string().datetime(),
})

export const FindEventsSchema = z.object({
  query: z.string(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

// Preview and Response schemas
export const PreviewCardSchema = z.object({
  type: z.literal('preview'),
  operation: z.enum(['create', 'update', 'cancel']),
  eventSpec: EventSpecSchema.optional(),
  eventUpdate: EventUpdateSchema.optional(),
  eventId: z.string().optional(),
  conflicts: z.array(z.object({
    start: z.string().datetime(),
    end: z.string().datetime(),
    title: z.string(),
  })).optional(),
  alternatives: z.array(z.object({
    start: z.string().datetime(),
    end: z.string().datetime(),
    travelOk: z.boolean().optional(),
  })).optional(),
  travelInfo: z.object({
    origin: z.string().optional(),
    destination: z.string().optional(),
    duration: z.number().optional(), // minutes
    travelOk: z.boolean(),
  }).optional(),
})

export const QuestionSchema = z.object({
  type: z.literal('question'),
  message: z.string(),
  field: z.string().optional(),
})

export const AgentResponseSchema = z.union([
  PreviewCardSchema.extend({
    idempotencyKey: z.string().optional(),
  }),
  QuestionSchema.extend({
    idempotencyKey: z.string().optional(),
  })
])

// API Response schemas
export const HandleRequestSchema = z.object({
  text: z.string(),
  considerTravelTime: z.boolean().default(false),
})

export const CommitRequestSchema = z.object({
  operation: z.enum(['create', 'update', 'cancel']),
  eventSpec: EventSpecSchema.optional(),
  eventUpdate: EventUpdateSchema.optional(),
  eventId: z.string().optional(),
  idempotencyKey: z.string(),
})

// Type exports
export type EventSpec = z.infer<typeof EventSpecSchema>
export type EventUpdate = z.infer<typeof EventUpdateSchema>
export type PreviewCard = z.infer<typeof PreviewCardSchema>
export type Question = z.infer<typeof QuestionSchema>
export type AgentResponse = z.infer<typeof AgentResponseSchema>
export type HandleRequest = z.infer<typeof HandleRequestSchema>
export type CommitRequest = z.infer<typeof CommitRequestSchema>

// Work hours type
export interface WorkHours {
  [day: string]: {
    start: string
    end: string
  }
}

export interface Buffers {
  before: number
  after: number
}

// Google Calendar event type
export interface GoogleCalendarEvent {
  id: string
  summary: string
  description?: string
  location?: string
  start: {
    dateTime: string
    timeZone: string
  }
  end: {
    dateTime: string
    timeZone: string
  }
  attendees?: Array<{
    email: string
    responseStatus?: string
  }>
  conferenceData?: {
    createRequest?: {
      requestId: string
      conferenceSolutionKey: {
        type: string
      }
    }
  }
}

// Travel time response
export interface TravelTimeResponse {
  duration: number // minutes
  distance: number // meters
  origin: string
  destination: string
}
