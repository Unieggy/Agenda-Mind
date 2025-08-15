import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'

export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const preferences = await prisma.preference.findUnique({
      where: { userId: session.user.id },
    })

    if (!preferences) {
      return NextResponse.json({ error: 'Preferences not found' }, { status: 404 })
    }

    return NextResponse.json(preferences)
  } catch (error) {
    console.error('Error getting preferences:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { workHours, buffers, considerTravelTime, autoConfirm, defaultDuration } = body

    const preferences = await prisma.preference.upsert({
      where: { userId: session.user.id },
      update: {
        workHours: workHours || undefined,
        buffers: buffers || undefined,
        considerTravelTime: considerTravelTime !== undefined ? considerTravelTime : undefined,
        autoConfirm: autoConfirm !== undefined ? autoConfirm : undefined,
        defaultDuration: defaultDuration || undefined,
      },
      create: {
        userId: session.user.id,
        workHours: workHours || {
          monday: { start: '09:00', end: '17:00' },
          tuesday: { start: '09:00', end: '17:00' },
          wednesday: { start: '09:00', end: '17:00' },
          thursday: { start: '09:00', end: '17:00' },
          friday: { start: '09:00', end: '17:00' },
          saturday: { start: '10:00', end: '16:00' },
          sunday: { start: '10:00', end: '16:00' },
        },
        buffers: buffers || { before: 15, after: 15 },
        considerTravelTime: considerTravelTime || false,
        autoConfirm: autoConfirm || false,
        defaultDuration: defaultDuration || 60,
      },
    })

    return NextResponse.json(preferences)
  } catch (error) {
    console.error('Error updating preferences:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
