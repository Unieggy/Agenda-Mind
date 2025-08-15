import { NextAuthOptions } from 'next-auth'
import GoogleProvider from 'next-auth/providers/google'
import { PrismaAdapter } from '@next-auth/prisma-adapter'
import { prisma } from './db'
import { encrypt, decrypt } from './utils'

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          scope: 'openid email profile https://www.googleapis.com/auth/calendar.events',
          prompt: 'consent',
          access_type: 'offline',
          response_type: 'code',
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, user }) {
      // Initial sign in
      if (account && user) {
        return {
          ...token,
          accessToken: account.access_token,
          refreshToken: account.refresh_token,
          accessTokenExpires: account.expires_at! * 1000,
          userId: user.id,
        }
      }

      // Return previous token if the access token has not expired yet
      if (Date.now() < (token.accessTokenExpires as number)) {
        return token
      }

      // Access token has expired, try to update it
      return refreshAccessToken(token)
    },
    async session({ session, token }) {
      session.user.id = token.userId as string
      session.accessToken = token.accessToken as string
      session.error = token.error as string
      return session
    },
  },
  events: {
    async signIn({ user, account }) {
      if (account && user) {
        // Encrypt and store tokens
        const encryptedAccessToken = encrypt(
          account.access_token!,
          process.env.NEXTAUTH_SECRET!
        )
        const encryptedRefreshToken = encrypt(
          account.refresh_token!,
          process.env.NEXTAUTH_SECRET!
        )

        await prisma.account.update({
          where: {
            provider_providerAccountId: {
              provider: account.provider,
              providerAccountId: account.providerAccountId,
            },
          },
          data: {
            access_token: encryptedAccessToken,
            refresh_token: encryptedRefreshToken,
            expires_at: account.expires_at,
            scope: account.scope,
          },
        })

        // Create default preferences if they don't exist
        const existingPrefs = await prisma.preference.findUnique({
          where: { userId: user.id },
        })

        if (!existingPrefs) {
          await prisma.preference.create({
            data: {
              userId: user.id,
              workHours: {
                monday: { start: '09:00', end: '17:00' },
                tuesday: { start: '09:00', end: '17:00' },
                wednesday: { start: '09:00', end: '17:00' },
                thursday: { start: '09:00', end: '17:00' },
                friday: { start: '09:00', end: '17:00' },
                saturday: { start: '10:00', end: '16:00' },
                sunday: { start: '10:00', end: '16:00' },
              },
              buffers: { before: 15, after: 15 },
              considerTravelTime: false,
              autoConfirm: false,
              defaultDuration: 60,
            },
          })
        }
      }
    },
  },
  pages: {
    signIn: '/auth/signin',
    error: '/auth/error',
  },
  session: {
    strategy: 'jwt',
  },
  secret: process.env.NEXTAUTH_SECRET,
}

async function refreshAccessToken(token: any) {
  try {
    const account = await prisma.account.findFirst({
      where: { userId: token.userId },
    })

    if (!account?.refresh_token) {
      throw new Error('No refresh token available')
    }

    const decryptedRefreshToken = decrypt(
      account.refresh_token,
      process.env.NEXTAUTH_SECRET!
    )

    const response = await fetch('https://oauth2.googleapis.com/token', {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        grant_type: 'refresh_token',
        refresh_token: decryptedRefreshToken,
      }),
      method: 'POST',
    })

    const tokens = await response.json()

    if (!response.ok) {
      throw tokens
    }

    const encryptedAccessToken = encrypt(
      tokens.access_token,
      process.env.NEXTAUTH_SECRET!
    )

    // Update the account with new tokens
    await prisma.account.update({
      where: { id: account.id },
      data: {
        access_token: encryptedAccessToken,
        expires_at: Math.floor(Date.now() / 1000 + tokens.expires_in),
      },
    })

    return {
      ...token,
      accessToken: tokens.access_token,
      accessTokenExpires: Date.now() + tokens.expires_in * 1000,
    }
  } catch (error) {
    console.error('Error refreshing access token:', error)
    return {
      ...token,
      error: 'RefreshAccessTokenError',
    }
  }
}
