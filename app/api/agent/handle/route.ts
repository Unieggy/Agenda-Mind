import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { LLMService } from '@/lib/llm'
import { getGoogleCalendarService } from '@/lib/google-calendar'
import { prisma } from '@/lib/db'
import { HandleRequestSchema, AgentResponseSchema } from '@/lib/types'
import { generateIdempotencyKey } from '@/lib/utils'

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { text, considerTravelTime } = HandleRequestSchema.parse(body)

    // Get user preferences
    const preferences = await prisma.preference.findUnique({
      where: { userId: session.user.id },
    })

    if (!preferences) {
      return NextResponse.json({ error: 'User preferences not found' }, { status: 404 })
    }

    // Get calendar service
    const calendarService = await getGoogleCalendarService(session.user.id)

    // Initialize LLM service
    const llmService = new LLMService()

    // Handle the user input
    const response = await llmService.handleUserInput(
      text,
      calendarService,
      {
        workHours: preferences.workHours as any,
        buffers: preferences.buffers as any,
        considerTravelTime: considerTravelTime || preferences.considerTravelTime,
        defaultDuration: preferences.defaultDuration,
      }
    )

    // Log the action
    const idempotencyKey = generateIdempotencyKey()
    await prisma.actionLog.create({
      data: {
        userId: session.user.id,
        type: response.type === 'preview' ? response.operation : 'query',
        rawText: text,
        parsedJson: response,
        idempotencyKey,
      },
    })

    // Validate response
    const validatedResponse = AgentResponseSchema.parse(response)

    return NextResponse.json({
      ...validatedResponse,
      idempotencyKey,
    })
  } catch (error) {
    console.error('Error in agent handle:', error)
    
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
