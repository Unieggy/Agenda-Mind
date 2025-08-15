# AgendaMind - AI Scheduling Assistant

An AI-powered Google Calendar scheduling agent that uses natural language processing to create, update, and manage calendar events. Built with Next.js, TypeScript, and OpenAI's GPT-4.

## Features

- 🤖 **Natural Language Processing**: Schedule events using plain English
- 📅 **Google Calendar Integration**: Full CRUD operations on calendar events
- 🗺️ **Travel Time Awareness**: Consider travel time between events (optional)
- ⚙️ **Customizable Preferences**: Work hours, buffers, and default settings
- 🔐 **Secure Authentication**: Google OAuth with encrypted token storage
- 📱 **Modern UI**: Clean, responsive interface built with Tailwind CSS
- 🛡️ **Idempotency**: Prevents duplicate operations with unique keys
- 📊 **Audit Trail**: Complete log of all actions performed

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes, Node.js
- **Authentication**: NextAuth.js with Google OAuth 2.0
- **Database**: PostgreSQL with Prisma ORM
- **AI**: OpenAI GPT-4 with function calling
- **Calendar**: Google Calendar API
- **Maps**: Google Maps Distance Matrix API (optional)
- **Deployment**: Vercel (frontend + API), Neon (database)

## Prerequisites

- Node.js 18+ and npm
- Google Cloud Platform account
- OpenAI API key
- PostgreSQL database (Neon, Supabase, or self-hosted)

## Setup Instructions

### 1. Clone and Install

```bash
git clone <repository-url>
cd calendar-agent
npm install
```

### 2. Environment Variables

Copy the example environment file and fill in your values:

```bash
cp env.example .env.local
```

Required environment variables:

```env
# OpenAI
OPENAI_API_KEY=your_openai_api_key_here

# Google OAuth
GOOGLE_CLIENT_ID=your_google_client_id_here
GOOGLE_CLIENT_SECRET=your_google_client_secret_here

# NextAuth
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=generate_a_strong_secret_here

# Database
DATABASE_URL=postgresql://username:password@localhost:5432/calendar_agent

# Google Maps (optional for MVP)
GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here

# Redis (optional for MVP)
UPSTASH_REDIS_REST_URL=your_upstash_redis_url_here
UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_token_here
```

### 3. Google Cloud Platform Setup

1. **Create a new project** in Google Cloud Console
2. **Enable APIs**:
   - Google Calendar API
   - Google Maps Distance Matrix API (optional)
   - Google Maps Geocoding API (optional)

3. **Create OAuth 2.0 credentials**:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth 2.0 Client IDs"
   - Application type: "Web application"
   - Authorized redirect URIs:
     - `http://localhost:3000/api/auth/callback/google` (development)
     - `https://your-domain.vercel.app/api/auth/callback/google` (production)

4. **Configure OAuth consent screen**:
   - Add scopes: `https://www.googleapis.com/auth/calendar.events`
   - Add your email as a test user

### 4. Database Setup

1. **Create a PostgreSQL database** (Neon, Supabase, or self-hosted)
2. **Run Prisma migrations**:

```bash
npx prisma generate
npx prisma db push
```

### 5. Development

```bash
npm run dev
```

Visit `http://localhost:3000` to see the application.

## Usage Examples

### Creating Events

```
"meeting with John tomorrow at 2pm for 1 hour"
"lunch with Sarah at Starbucks on Friday at noon"
"team standup every Monday at 9am for 30 minutes"
"call with client john@example.com next Tuesday 3pm-4pm"
```

### Updating Events

```
"move my lunch with Sarah to 1:30pm tomorrow"
"reschedule the team meeting to Friday at 10am"
"change the client call to next week"
```

### Canceling Events

```
"cancel my lunch with Sarah tomorrow"
"delete the team meeting on Friday"
"cancel all meetings this afternoon"
```

### Finding Events

```
"what's my schedule for Thursday?"
"show me my meetings this week"
"what do I have tomorrow afternoon?"
```

## API Endpoints

### Agent Handler
- `POST /api/agent/handle` - Process natural language requests

### Calendar Operations
- `POST /api/calendar/commit` - Commit calendar changes
- `GET /api/calendar/freebusy` - Check availability
- `GET /api/calendar/find` - Search events

### User Preferences
- `GET /api/user/preferences` - Get user settings
- `POST /api/user/preferences` - Update user settings

### Authentication
- `GET/POST /api/auth/[...nextauth]` - NextAuth.js routes

## Database Schema

### Users
- Basic user information and timezone

### Accounts
- OAuth provider accounts with encrypted tokens

### Preferences
- Work hours, buffers, travel time settings

### ActionLogs
- Complete audit trail of all operations

## Security Features

- **Encrypted Token Storage**: OAuth tokens encrypted with AES
- **Idempotency Keys**: Prevents duplicate operations
- **Input Validation**: Zod schemas for all API inputs
- **Session Management**: Secure NextAuth.js sessions
- **CORS Protection**: Configured for production domains

## Deployment

### Vercel Deployment

1. **Connect your repository** to Vercel
2. **Set environment variables** in Vercel dashboard
3. **Deploy** - Vercel will automatically build and deploy

### Database Migration

```bash
npx prisma db push --accept-data-loss
```

### Environment Variables for Production

Update `NEXTAUTH_URL` and `GOOGLE_REDIRECT_URI` to your production domain.

## Development Scripts

```bash
npm run dev          # Start development server
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Run ESLint
npm run db:generate  # Generate Prisma client
npm run db:push      # Push schema to database
npm run db:migrate   # Run database migrations
npm run db:studio    # Open Prisma Studio
```

## Troubleshooting

### Common Issues

1. **OAuth Errors**: Ensure redirect URIs match exactly
2. **Calendar Permissions**: Check Google Calendar API is enabled
3. **Database Connection**: Verify DATABASE_URL is correct
4. **OpenAI API**: Ensure API key is valid and has credits

### Debug Mode

Set `DEBUG=*` in your environment variables for detailed logging.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

For issues and questions:
- Check the troubleshooting section
- Review the API documentation
- Open an issue on GitHub

## Roadmap

- [ ] SMS/email notifications
- [ ] Multi-party scheduling
- [ ] Recurrence pattern editor
- [ ] Team collaboration features
- [ ] Mobile app
- [ ] Calendar analytics
- [ ] Integration with other calendar providers
