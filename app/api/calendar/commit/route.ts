import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getGoogleCalendarService } from '@/lib/google-calendar'
import { prisma } from '@/lib/db'
import { CommitRequestSchema } from '@/lib/types'

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { operation, eventSpec, eventUpdate, eventId, idempotencyKey } = CommitRequestSchema.parse(body)

    // Check for duplicate request
    const existingLog = await prisma.actionLog.findUnique({
      where: { idempotencyKey },
    })

    if (existingLog) {
      return NextResponse.json({ error: 'Duplicate request' }, { status: 409 })
    }

    // Get calendar service
    const calendarService = await getGoogleCalendarService(session.user.id)

    let result: any

    switch (operation) {
      case 'create':
        if (!eventSpec) {
          return NextResponse.json({ error: 'Event spec required for create operation' }, { status: 400 })
        }
        result = await calendarService.createEvent(eventSpec)
        break

      case 'update':
        if (!eventUpdate) {
          return NextResponse.json({ error: 'Event update required for update operation' }, { status: 400 })
        }
        result = await calendarService.updateEvent(eventUpdate.eventId, eventUpdate)
        break

      case 'cancel':
        if (!eventId) {
          return NextResponse.json({ error: 'Event ID required for cancel operation' }, { status: 400 })
        }
        await calendarService.deleteEvent(eventId)
        result = { id: eventId, deleted: true }
        break

      default:
        return NextResponse.json({ error: 'Invalid operation' }, { status: 400 })
    }

    // Log the successful action
    await prisma.actionLog.create({
      data: {
        userId: session.user.id,
        type: operation,
        rawText: JSON.stringify({ operation, eventSpec, eventUpdate, eventId }),
        parsedJson: { operation, eventSpec, eventUpdate, eventId },
        resultJson: result,
        eventId: result.id || eventId,
        idempotencyKey,
      },
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error('Error in calendar commit:', error)
    
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
