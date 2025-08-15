import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getGoogleCalendarService } from '@/lib/google-calendar'
import { z } from 'zod'

const FindRequestSchema = z.object({
  query: z.string(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
})

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const query = searchParams.get('query')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    if (!query) {
      return NextResponse.json({ error: 'Query parameter required' }, { status: 400 })
    }

    const { query: searchQuery, startDate: start, endDate: end } = FindRequestSchema.parse({
      query,
      startDate,
      endDate,
    })

    const calendarService = await getGoogleCalendarService(session.user.id)
    const events = await calendarService.findEvents(searchQuery, start, end)

    return NextResponse.json(events)
  } catch (error) {
    console.error('Error in find events:', error)
    
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
