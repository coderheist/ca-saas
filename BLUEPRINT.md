# CAFlow AI - Complete Technical Blueprint & Implementation Guide

## 🎯 Executive Summary

**CAFlow AI** is a B2B SaaS platform designed to automate ~60% of routine compliance work for Indian Chartered Accountants (CAs). This document provides a comprehensive blueprint for building the MVP in 30-45 days.

### Target Users
- Solo CAs and small CA firms
- MSMEs and funded startups (via CAs)

### Core Value Proposition
- Automate GST reconciliation (hours → minutes)
- Never miss compliance deadlines
- AI-powered notice summarization
- Scale practice without hiring more staff

---

## 🏗️ 1. Technical Architecture

### Why This Stack?

| Component | Technology | Rationale |
|-----------|------------|-----------|
| **Frontend** | Next.js 14 (App Router) | Server Components for performance, SEO, TypeScript native |
| **Styling** | Tailwind + shadcn/ui | Rapid development, consistent design, accessible |
| **Backend** | Next.js API Routes | Single deployment, type sharing, cost efficient |
| **Database** | PostgreSQL + Prisma | ACID compliance (critical for financial data), type safety |
| **Auth** | Auth.js (NextAuth v5) | OAuth support, session management, extensible |
| **AI** | OpenAI / Gemini | Best-in-class summarization, structured outputs |
| **Payments** | Razorpay | India-native, INR support, subscription management |
| **Hosting** | Vercel + Neon | Edge performance, serverless Postgres, auto-scaling |

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │   CA Owner  │  │  CA Staff   │  │   Client    │              │
│  │   (Admin)   │  │  (Limited)  │  │  (Portal)   │              │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘              │
└─────────┼────────────────┼────────────────┼─────────────────────┘
          │                │                │
          ▼                ▼                ▼
┌─────────────────────────────────────────────────────────────────┐
│                     NEXT.JS APPLICATION                          │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                    MIDDLEWARE LAYER                       │   │
│  │  • Auth Middleware (role-based route protection)          │   │
│  │  • Firm Isolation Middleware (multi-tenancy)              │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   API Layer  │  │ Service Layer│  │   UI Layer   │          │
│  │  (Routes)    │◄─┤  (Business)  │◄─┤ (React/RSC)  │          │
│  └──────┬───────┘  └──────┬───────┘  └──────────────┘          │
└─────────┼─────────────────┼─────────────────────────────────────┘
          │                 │
          ▼                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                      DATA & SERVICES                             │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │PostgreSQL│  │  OpenAI  │  │ Razorpay │  │    S3    │        │
│  │  (Neon)  │  │ /Gemini  │  │ Payments │  │  Storage │        │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘        │
└─────────────────────────────────────────────────────────────────┘
```

### Security Architecture

1. **Authentication**: Auth.js with JWT sessions
2. **Authorization**: Role-based (CA_OWNER, CA_PARTNER, CA_STAFF, BUSINESS_CLIENT)
3. **Data Isolation**: All queries include `firmId` filter (multi-tenancy)
4. **API Security**: HTTPS, CORS, rate limiting, input validation (Zod)
5. **AI Guardrails**: No legal advice generation, strict output validation

---

## 📊 2. Database Schema Explained

### Core Entities

#### User & Authentication
```
User ──┬── Account (OAuth providers)
       ├── Session (Active sessions)
       ├── OwnedFirms (Owner relationship)
       └── FirmMembers (Team memberships)
```

#### Multi-Tenancy Model
```
Firm (Tenant)
  │
  ├── Members (Users with roles)
  ├── Clients (Business clients)
  ├── ComplianceTasks
  ├── GSTReturns
  ├── GSTReconciliations
  ├── Notices
  └── Subscription
```

### Data Isolation Strategy

Every data model includes a `firmId` foreign key. All database queries MUST filter by the authenticated user's `firmId`:

```typescript
// ✅ CORRECT - Always filter by firmId
const clients = await prisma.client.findMany({
  where: {
    firmId: auth.firmId, // From session
    status: 'ACTIVE',
  },
});

// ❌ WRONG - Never query without firmId
const clients = await prisma.client.findMany({
  where: { status: 'ACTIVE' },
});
```

### Key Relationships

| Entity | Relationship | Purpose |
|--------|-------------|---------|
| Firm → Members | One-to-Many | Team access |
| Firm → Clients | One-to-Many | Client management |
| Client → ComplianceTasks | One-to-Many | Task tracking |
| Client → GSTReturns | One-to-Many | Return management |
| Notice → ComplianceTask | One-to-One | Auto-generated response tasks |
| Firm → Subscription | One-to-One | Billing/limits |

---

## ⚙️ 3. Feature Logic (Detailed)

### A. Authentication & Roles

**User Signup Flow:**
1. User visits `/auth/signin`
2. Clicks "Sign in with Google"
3. OAuth redirect → Google authentication
4. Callback creates/updates User record
5. If no firm: redirect to `/onboarding`
6. If has firm: redirect to `/dashboard`

**Role Hierarchy:**
```
CA_OWNER (100)     → Full access, billing, delete firm
  ↓
CA_PARTNER (80)    → Almost full, no billing
  ↓
CA_STAFF (50)      → Limited, assigned clients
  ↓
BUSINESS_CLIENT (20) → Portal only, own data
```

**Permission Checking:**
```typescript
// In API routes
export const POST = withAuth(
  async (request, { auth }) => {
    // Handler code
  },
  { requiredPermission: 'clients.create' }
);
```

### B. Client Onboarding

**What's Stored:**
- Business identity: Name, Trade name, Entity type
- Tax IDs: PAN (mandatory), GSTIN (if registered)
- Contact: Person, Email, Phone
- Address: State (mandatory for GST), City, Pincode
- GST details: Registration status, Type, Filing frequency

**Client Creation Flow:**
1. CA clicks "Add Client"
2. Form validates PAN/GSTIN format
3. Check for duplicates (same firm)
4. Check subscription client limit
5. Create client record
6. Increment subscription usage
7. Auto-generate compliance tasks (if GST registered)

### C. Compliance Calendar Engine

**Auto-Generation Logic:**
```typescript
// Monthly task generation (runs via cron or on-demand)
for each active GST-registered client:
  for each applicable task template:
    if task not exists for period:
      create ComplianceTask with:
        - dueDate = calculateDueDate(period, template.dueDayOfMonth)
        - status = PENDING
        - isAutoGenerated = true
```

**Task Templates:**
| Task | Due Day | Applicable To |
|------|---------|---------------|
| GSTR-1 | 11th | Regular GST, Monthly |
| GSTR-1 (Quarterly) | 13th | Regular GST, Quarterly |
| GSTR-3B | 20th | Regular GST, Monthly |
| GST Reconciliation | 15th | All GST registered |

**Status Flow:**
```
PENDING → IN_PROGRESS → COMPLETED
    ↓         ↓
    └─────> OVERDUE (if past due date)
```

### D. GST Return Tracking (Not Filing)

**Why Not Direct Filing?**
1. GST portal requires OTP authentication
2. Digital signature requirements
3. Liability concerns for CAs
4. Complex API integration (GSTN GSP)

**Status Workflow:**
```
DATA_COLLECTION → DATA_REVIEW → PREPARED → PENDING_APPROVAL → FILED → ACKNOWLEDGED
```

**What We Track:**
- Period and financial year
- Tax amounts (IGST, CGST, SGST, Cess)
- Filing status and due date
- ARN (after filing externally)
- Filing proof (screenshot/PDF)

### E. GST Reconciliation Engine

**Input Sources:**
1. **Purchase Register** - Client's accounting data (Excel/CSV)
2. **GSTR-2B** - Downloaded from GST portal (Excel/JSON)

**Matching Algorithm:**
```typescript
for each purchaseRecord:
  for each gstr2bRecord:
    if (normalizedGSTIN matches) AND (normalizedInvoiceNo matches):
      if (taxDifference <= tolerance):
        → MATCHED (exact or partial)
      else:
        → MISMATCHED (same invoice, different values)
  if no match found:
    → MISSING_IN_GSTR2B (ITC at risk)

for each unmatched gstr2bRecord:
  → MISSING_IN_PURCHASE (available ITC not claimed)
```

**Output Categories:**
| Category | Meaning | CA Action |
|----------|---------|-----------|
| Matched | Invoice found in both | No action |
| Mismatched | Values differ | Verify amounts |
| Missing in GSTR-2B | Not reported by supplier | Follow up with supplier |
| Missing in Purchase | Supplier reported, not in books | Check if legitimate |

**ITC Impact Calculation:**
```
ITC as per Books = Sum of all purchase taxes
ITC as per GSTR-2B = Sum of all 2B taxes
ITC Difference = Books - 2B (if positive, claim at risk)
```

### F. AI Notice Summarizer

**Processing Pipeline:**
```
PDF Upload → Text Extraction → AI Processing → Structured Output → Save Notice
```

**AI System Prompt (Key Points):**
- Extract factual information only
- DO NOT provide legal advice
- Focus on administrative action items
- Always include disclaimer
- Identify risk level objectively

**Output Structure:**
```json
{
  "title": "Brief title",
  "department": "INCOME_TAX | GST | ...",
  "noticeType": "SCRUTINY | DEMAND | ...",
  "referenceNumber": "DIN-xxx",
  "dueDate": "2024-02-28",
  "summary": "2-3 paragraphs",
  "keyPoints": ["Point 1", "Point 2"],
  "actionItems": [
    { "action": "Gather documents", "deadline": "2024-02-20", "priority": "high" }
  ],
  "riskLevel": "HIGH",
  "disclaimer": "..."
}
```

**Guardrails:**
1. Strict output validation (Zod schema)
2. HTML/injection sanitization
3. Mandatory disclaimer in every response
4. No interpretation of law
5. Action items are administrative only

### G. Dashboard Logic

**Risk-Based Prioritization:**
```
1. CRITICAL: Overdue tasks (red)
2. HIGH: Due within 3 days (orange)
3. MEDIUM: Due within 7 days (yellow)
4. LOW: Due beyond 7 days (green)
```

**Dashboard Stats:**
- Total/Active clients
- Pending/Overdue tasks
- Monthly completion rate
- Usage vs limits

**Alerts Priority:**
1. Overdue compliance tasks
2. High-risk notices
3. Upcoming due dates (3 days)
4. Subscription warnings (80%+ usage)

### H. Subscription Enforcement

**Plan Limits:**
| Plan | Clients | AI Credits | Storage | Members |
|------|---------|------------|---------|---------|
| Free | 3 | 10/month | 100 MB | 1 |
| Starter | 25 | 100/month | 1 GB | 2 |
| Professional | 100 | 500/month | 5 GB | 10 |
| Enterprise | 500 | 2000/month | 20 GB | 50 |

**Enforcement Points:**
1. **Client creation**: Check count before allowing
2. **AI usage**: Check credits before processing
3. **File upload**: Check storage before allowing
4. **Team invite**: Check member count

**Graceful Blocking:**
```typescript
const limitCheck = await checkClientLimit(firmId);
if (!limitCheck.allowed) {
  return { error: limitCheck.reason, upgradeRequired: true };
}
```

**Webhook Flow (Razorpay):**
```
Payment Success → Reset AI credits → Update period dates
Subscription Cancelled → Set status → Allow access until period end
Payment Failed → Retry (Razorpay handles)
```

---

## 🗓️ 4. Feature Roadmap

### MVP (30-45 Days) ✅

| Week | Features |
|------|----------|
| 1-2 | Auth, Roles, Firm setup, Base layout |
| 2-3 | Client management, Compliance calendar |
| 3-4 | GST return tracking, Basic reconciliation |
| 4-5 | AI notice summarizer, Dashboard |
| 5-6 | Subscription, Billing, Polish, Deploy |

### MVP Includes:
- ✅ Google OAuth authentication
- ✅ Role-based access control
- ✅ Multi-tenant data isolation
- ✅ Client onboarding
- ✅ Compliance calendar with auto-generation
- ✅ GST return status tracking
- ✅ Basic GST reconciliation engine
- ✅ AI notice summarizer
- ✅ Dashboard with alerts
- ✅ Razorpay subscription

### Explicitly Excluded (Phase 2+):
- ❌ Full accounting/bookkeeping
- ❌ Direct GST portal filing
- ❌ Legal opinion generation
- ❌ Advanced analytics/forecasting
- ❌ Mobile app
- ❌ WhatsApp/SMS notifications
- ❌ Bulk client import
- ❌ Client self-onboarding portal

---

## 🎨 5. UI/UX Design System

### Color Palette

```css
/* Primary: Deep Blue - Trust, Professionalism */
--primary: hsl(222, 84%, 45%);

/* Accent: Emerald - Success, Growth */
--accent: hsl(158, 64%, 42%);

/* Status Colors */
--success: hsl(142, 76%, 36%);  /* Green */
--warning: hsl(38, 92%, 50%);   /* Yellow */
--error: hsl(0, 84%, 60%);      /* Red */

/* Risk Levels */
--risk-low: green-100/800
--risk-medium: yellow-100/800
--risk-high: orange-100/800
--risk-critical: red-100/800
```

### Typography

- **Font**: Inter (clean, professional, readable)
- **Headings**: Bold, tracking-tight
- **Body**: Regular, good line-height
- **Monospace**: For GSTINs, PANs, amounts

### Layout Principles

1. **Sidebar navigation**: Always visible, collapsible on mobile
2. **Card-based content**: Grouped information, scannable
3. **Status badges**: Color-coded, consistent
4. **Tables**: For lists, sortable, filterable
5. **Empty states**: Helpful prompts, not just blank

### Key Screens

| Screen | Purpose | Priority Elements |
|--------|---------|-------------------|
| Dashboard | Overview | Alerts, stats, quick actions |
| Client List | Browse | Search, filters, status badges |
| Client Detail | Deep dive | All compliance info, documents |
| Compliance Calendar | Planning | Calendar view, list view, filters |
| GST Reconciliation | Analysis | Upload, results table, export |
| Notice Detail | Review | Summary, action items, response |
| Settings | Config | Profile, firm, billing, team |

---

## 🔌 6. API & Integration Plan

### Internal APIs

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/clients` | GET, POST | List, create clients |
| `/api/clients/[id]` | GET, PATCH, DELETE | Single client ops |
| `/api/compliance/tasks` | GET, POST | Task management |
| `/api/gst/reconciliation` | POST, GET | Run and fetch reconciliations |
| `/api/notices` | GET, POST | Notice management |
| `/api/notices/summarize` | POST | AI summarization |
| `/api/dashboard` | GET | Dashboard data |
| `/api/subscription` | GET | Current plan/usage |
| `/api/webhooks/razorpay` | POST | Payment webhooks |

### External Integrations

#### Razorpay (Payments)
```
Flow: Create Subscription → Redirect to Razorpay → Webhook confirmation
Webhooks: subscription.activated, payment.captured, subscription.cancelled
```

#### Email (Resend/Postmark)
```
Triggers: Welcome, Due date reminders, Notice alerts, Payment receipts
Templates: HTML with firm branding
```

#### OpenAI / Gemini (AI)
```
Endpoint: Chat completions (GPT-4) or Generate content (Gemini Pro)
Input: System prompt + Notice text
Output: JSON structured summary
Rate limit: Based on subscription plan
```

#### File Storage (S3-compatible)
```
Upload: Presigned URLs for client-side upload
Access: Signed URLs with expiration
Types: PDFs (notices), Excel (reconciliation), Images (proofs)
```

### Error Handling Strategy

```typescript
// API response format
{
  success: boolean,
  data?: T,
  error?: {
    code: string,      // Machine-readable: "VALIDATION_ERROR"
    message: string,   // Human-readable: "Invalid GSTIN format"
    details?: unknown  // Additional context
  },
  meta?: { page, limit, total }
}
```

### Retry Strategy

- **AI calls**: 2 retries with exponential backoff
- **Payment webhooks**: Razorpay handles retries
- **File uploads**: Client-side retry on failure
- **Database**: Connection pooling, auto-reconnect

---

## 🚀 7. Step-by-Step Execution Plan

### Phase 1: Foundation (Week 1-2)

#### Day 1-2: Project Setup
```bash
# Clone and install
cd ca-saas
npm install

# Set up environment
cp .env.example .env.local
# Fill in all required values

# Initialize database
npx prisma generate
npx prisma db push
npx prisma db seed
```

**AI-Safe Tasks:**
- ✅ Generate boilerplate components
- ✅ Create form schemas
- ✅ Build static pages

**Manual Review Required:**
- ⚠️ Environment configuration
- ⚠️ OAuth setup (Google Cloud Console)
- ⚠️ Database connection strings

#### Day 3-5: Authentication
- Implement Auth.js configuration
- Create sign-in/sign-out pages
- Test OAuth flow
- Implement role-based middleware

#### Day 6-8: Firm & Onboarding
- Create firm model operations
- Build onboarding wizard
- Implement firm settings

#### Day 9-12: Base Layout
- Dashboard shell
- Navigation component
- Header with user menu
- Mobile responsiveness

### Phase 2: Core Compliance (Week 2-3)

#### Day 13-16: Client Management
- Client CRUD operations
- Client list with search/filter
- Client detail page
- Validation (PAN, GSTIN)

**AI-Safe Tasks:**
- ✅ Generate client form
- ✅ Create table components
- ✅ Build filter UI

**Manual Review Required:**
- ⚠️ Validation logic accuracy
- ⚠️ Duplicate detection
- ⚠️ Subscription limit checks

#### Day 17-20: Compliance Engine
- Task auto-generation logic
- Calendar UI component
- Task status updates
- Due date calculations

#### Day 21-24: GST Features
- Return tracking CRUD
- Reconciliation service
- File upload handling
- Results display

### Phase 3: AI + Launch (Week 4-5)

#### Day 25-28: AI Notice Summarizer
- PDF text extraction
- AI prompt engineering
- Output validation
- Error handling

**AI-Safe Tasks:**
- ✅ Generate upload UI
- ✅ Create summary display component

**Manual Review Required:**
- ⚠️ Prompt content (legal compliance)
- ⚠️ Guardrail effectiveness
- ⚠️ Cost estimation accuracy

#### Day 29-32: Dashboard & Alerts
- Stats aggregation
- Alert priority logic
- Quick actions
- Usage display

#### Day 33-36: Subscription & Billing
- Razorpay integration
- Webhook handlers
- Plan enforcement
- Billing history

#### Day 37-40: Polish & Deploy
- Error pages
- Loading states
- Performance optimization
- Vercel deployment

**Manual Review Required:**
- ⚠️ All financial calculations
- ⚠️ Webhook signature verification
- ⚠️ Production environment variables

---

## 📁 8. Folder Structure

```
ca-saas/
├── prisma/
│   ├── schema.prisma       # Database schema
│   └── seed.ts             # Initial data
├── src/
│   ├── app/
│   │   ├── (dashboard)/    # Authenticated routes
│   │   │   ├── dashboard/
│   │   │   ├── clients/
│   │   │   ├── compliance/
│   │   │   ├── gst/
│   │   │   ├── notices/
│   │   │   └── settings/
│   │   ├── api/            # API routes
│   │   │   ├── auth/
│   │   │   ├── clients/
│   │   │   ├── gst/
│   │   │   ├── notices/
│   │   │   ├── dashboard/
│   │   │   └── webhooks/
│   │   ├── auth/           # Auth pages
│   │   ├── onboarding/     # New user flow
│   │   ├── layout.tsx
│   │   ├── page.tsx        # Landing page
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/             # shadcn components
│   │   ├── dashboard/      # Dashboard-specific
│   │   ├── forms/          # Form components
│   │   └── providers.tsx
│   ├── lib/
│   │   ├── auth.ts         # Auth.js config
│   │   ├── auth-middleware.ts
│   │   ├── prisma.ts       # DB client
│   │   └── utils.ts
│   ├── services/
│   │   ├── gst-reconciliation.service.ts
│   │   ├── ai-notice-summarizer.service.ts
│   │   ├── compliance-calendar.service.ts
│   │   └── subscription.service.ts
│   ├── hooks/
│   │   └── use-toast.ts
│   ├── types/
│   │   └── index.ts
│   └── middleware.ts       # Next.js middleware
├── public/
├── .env.example
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

---

## ✅ Getting Started Checklist

### Prerequisites
- [ ] Node.js 18+
- [ ] PostgreSQL database (Neon/Supabase)
- [ ] Google Cloud Console project (OAuth)
- [ ] OpenAI API key
- [ ] Razorpay account

### Setup Steps
1. [ ] Clone repository
2. [ ] Install dependencies: `npm install`
3. [ ] Copy `.env.example` to `.env.local`
4. [ ] Fill in all environment variables
5. [ ] Run `npx prisma generate`
6. [ ] Run `npx prisma db push`
7. [ ] Run `npx prisma db seed`
8. [ ] Start dev server: `npm run dev`
9. [ ] Visit `http://localhost:3000`

### Production Deployment
1. [ ] Create Vercel project
2. [ ] Connect GitHub repository
3. [ ] Add all environment variables
4. [ ] Configure custom domain
5. [ ] Set up Razorpay webhooks
6. [ ] Enable production mode in Auth.js

---

## 🔒 Security Checklist

- [ ] All API routes use `withAuth` wrapper
- [ ] All queries filter by `firmId`
- [ ] Input validation on all endpoints (Zod)
- [ ] HTTPS enforced in production
- [ ] Razorpay webhook signature verification
- [ ] No sensitive data in client-side code
- [ ] Rate limiting on AI endpoints
- [ ] AI output sanitization
- [ ] No legal advice in AI responses
- [ ] Regular dependency updates

---

## 📞 Support & Next Steps

### Immediate Actions
1. Set up development environment
2. Create Google OAuth credentials
3. Provision PostgreSQL database
4. Start with authentication flow

### Questions to Clarify
1. Specific GST return types to support?
2. Priority of TDS/ITR features?
3. Client portal requirements?
4. Specific notice types to focus on?

---

**Built for Indian CAs with ❤️**

*This blueprint is designed for rapid MVP development. Focus on core features first, iterate based on user feedback.*
