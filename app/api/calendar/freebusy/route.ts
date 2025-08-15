import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getGoogleCalendarService } from '@/lib/google-calendar'
import { z } from 'zod'

const FreeBusyRequestSchema = z.object({
  start: z.string().datetime(),
  end: z.string().datetime(),
})

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const start = searchParams.get('start')
    const end = searchParams.get('end')

    if (!start || !end) {
      return NextResponse.json({ error: 'Start and end parameters required' }, { status: 400 })
    }

    const { start: startDate, end: endDate } = FreeBusyRequestSchema.parse({ start, end })

    const calendarService = await getGoogleCalendarService(session.user.id)
    const freeBusy = await calendarService.checkFreeBusy(startDate, endDate)

    return NextResponse.json(freeBusy)
  } catch (error) {
    console.error('Error in freebusy:', error)
    
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
