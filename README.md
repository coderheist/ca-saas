# CAFlow AI

**AI-Powered Compliance SaaS for Indian Chartered Accountants**

[![Next.js](https://img.shields.io/badge/Next.js-14-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5-green)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38bdf8)](https://tailwindcss.com/)

---

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL database (we recommend [Neon](https://neon.tech) for serverless)
- Google OAuth credentials
- OpenAI API key

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.example .env.local
# Edit .env.local with your values

# 3. Generate Prisma client
npx prisma generate

# 4. Push database schema
npx prisma db push

# 5. Seed initial data (optional)
npx prisma db seed

# 6. Start development server (with HTTPS)
npm run dev:https
```

Visit [https://localhost:3000](https://localhost:3000)

---

## 📋 Environment Variables

Create a `.env.local` file with these values:

```env
# Database
DATABASE_URL="postgresql://..."

# Auth.js
NEXTAUTH_SECRET="your-secret-key"
NEXTAUTH_URL="https://localhost:3000"

# Public App URL
NEXT_PUBLIC_APP_URL="https://localhost:3000"

# Google OAuth
GOOGLE_CLIENT_ID="your-client-id"
GOOGLE_CLIENT_SECRET="your-secret"

# OpenAI
OPENAI_API_KEY="sk-..."

# Razorpay
RAZORPAY_KEY_ID="rzp_..."
RAZORPAY_KEY_SECRET="your-secret"
RAZORPAY_WEBHOOK_SECRET="your-webhook-secret"
```

---

## 🏗️ Project Structure

```
src/
├── app/                    # Next.js App Router
│   ├── (dashboard)/        # Authenticated routes
│   ├── api/                # API routes
│   ├── auth/               # Authentication pages
│   └── page.tsx            # Landing page
├── components/
│   ├── ui/                 # shadcn/ui components
│   └── dashboard/          # Dashboard components
├── lib/                    # Utilities
├── services/               # Business logic
├── hooks/                  # React hooks
└── types/                  # TypeScript types
```

---

## ✨ Features

### Core
- ✅ Google OAuth authentication
- ✅ Role-based access control (CA Owner, Partner, Staff, Client)
- ✅ Multi-tenant data isolation
- ✅ Client management

### Compliance
- ✅ Auto-generated compliance calendar
- ✅ GST return status tracking
- ✅ Due date reminders

### Intelligence
- ✅ GST reconciliation engine (Purchase vs GSTR-2B)
- ✅ AI notice summarizer with guardrails

### Monetization
- ✅ Razorpay subscription integration
- ✅ Usage-based limits (clients, AI credits)

---

## 🧑‍💻 Development

```bash
# Run development server (HTTP)
npm run dev

# Run development server with HTTPS (recommended for OAuth)
npm run dev:https

# Type checking
npm run typecheck

# Linting
npm run lint

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Database studio
npx prisma studio

# Generate Prisma client after schema changes
npx prisma generate
```

### HTTPS Local Development

HTTPS is recommended for testing OAuth and secure cookies. Next.js 14 has built-in HTTPS support:

```bash
npm run dev:https
```

On first run, Next.js will generate self-signed certificates. You may need to:
1. Accept the browser security warning (proceed to localhost)
2. Update Google OAuth credentials to include `https://localhost:3000` as authorized redirect URI

Environment variables are already configured for HTTPS in `.env.local`.

---

## 📖 Documentation

For comprehensive documentation, see [BLUEPRINT.md](./BLUEPRINT.md):

- Technical architecture
- Database schema explanation
- Feature logic details
- Step-by-step execution plan
- API documentation
- UI/UX design system

---

## 🔐 Security

- All API routes protected with auth middleware
- Firm-level data isolation on all queries
- Input validation with Zod
- Razorpay webhook signature verification
- AI guardrails (no legal advice generation)

---

## 📦 Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| Database | PostgreSQL + Prisma |
| Auth | Auth.js (NextAuth v5) |
| Styling | Tailwind CSS + shadcn/ui |
| AI | OpenAI GPT-4 |
| Payments | Razorpay |
| Hosting | Vercel (recommended) |

---

## 📄 License

MIT License - See [LICENSE](./LICENSE) for details.

---

**Built for Indian CAs** 🇮🇳
