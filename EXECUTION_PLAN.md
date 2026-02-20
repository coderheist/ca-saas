# CAFlow AI - Execution Plan
## From Architecture to Production

**Status**: Architecture Complete ✅  
**Next Phase**: Build → Test → Pilot → Launch

---

## 🔒 STEP 1: SCOPE FREEZE (LOCKED)

### ❌ NOT ALLOWED Until Launch
- No new features beyond MVP
- No "cleaner" refactoring
- No AI experiments
- No architecture changes

### ✅ FROZEN SCOPE

| Item | Status |
|------|--------|
| Modules 1–10 | ✅ Locked |
| Hybrid AI Strategy (OpenAI + Gemini) | ✅ Locked |
| Pricing Tiers (Free, Professional, Enterprise) | ✅ Locked |
| MVP Features | ✅ Locked |

### MVP Features (No Changes)
1. ✅ Google OAuth login
2. ✅ Multi-tenant firm management
3. ✅ Client CRUD with GSTIN validation
4. ✅ Auto-generated compliance calendar
5. ✅ GST return status tracking
6. ✅ Purchase vs GSTR-2B reconciliation
7. ✅ AI notice summarization (with guardrails)
8. ✅ Dashboard with alerts
9. ✅ Email/WhatsApp reminders
10. ✅ Razorpay subscription billing

---

## 🧱 STEP 2: BUILD ORDER (DEPENDENCY-DRIVEN)

```
┌─────────────────────────────────────────────────────────────┐
│  BUILD SEQUENCE (DO NOT CHANGE ORDER)                       │
├─────────────────────────────────────────────────────────────┤
│  1. Module 1  - Identity & Firm        [FOUNDATION]         │
│  2. Module 10 - Audit & Security       [CROSS-CUTTING]      │
│  3. Module 2  - Client Management                           │
│  4. Module 3  - Compliance Task Engine                      │
│  5. Module 4  - GST Return Tracking                         │
│  6. Module 5  - Reconciliation Engine                       │
│  7. Module 7  - Dashboard                                   │
│  8. Module 8  - Communication Automation                    │
│  9. Module 6  - AI Notice Assistant                         │
│  10. Module 9 - Billing & Feature Gating  [LAST - NEVER     │
│                                            BLOCKS LEARNING] │
└─────────────────────────────────────────────────────────────┘
```

---

## 📋 STEP 3: MODULE TASK BREAKDOWN

### Module 1: Identity & Firm (Foundation)

| Task | Type | Status | Notes |
|------|------|--------|-------|
| User, Firm, FirmMember schema | Migration | ✅ Done | schema.prisma |
| Auth.js configuration | API | ✅ Done | src/lib/auth.ts |
| Google OAuth provider | API | ✅ Done | Configured |
| Session management | Service | ✅ Done | JWT sessions |
| Role definitions (CA_OWNER, CA_PARTNER, CA_STAFF, CLIENT) | Service | ✅ Done | identity.types.ts |
| Firm creation on first login | Service | ✅ Done | firm.service.ts |
| Onboarding flow | UI | ✅ Done | /onboarding |
| Role-based middleware | API | ✅ Done | middleware.ts |
| Identity unit tests | Test | ✅ Done | identity.test.ts |
| Audit logging for auth events | Logging | ⏳ Verify | Check coverage |

### Module 10: Audit & Security (Cross-Cutting)

| Task | Type | Status | Notes |
|------|------|--------|-------|
| AuditLog schema | Migration | ✅ Done | schema.prisma |
| AuditService class | Service | ✅ Done | audit.service.ts |
| Audit policy rules | Service | ✅ Done | audit.policy.ts |
| Security headers | API | ✅ Done | next.config.js |
| Rate limiting middleware | API | ✅ Done | rate-limit.ts |
| Input validation (Zod) | Service | ✅ Done | Throughout APIs |
| Firm isolation on all queries | Service | ✅ Done | firmId filter |
| CORS configuration | API | ✅ Done | Vercel handles |
| Audit log test coverage | Test | ✅ Done | audit.test.ts |

### Module 2: Client Management

| Task | Type | Status | Notes |
|------|------|--------|-------|
| Client, BusinessProfile schema | Migration | ✅ Done | schema.prisma |
| GSTIN validation service | Service | ✅ Done | client.service.ts |
| Client CRUD APIs | API | ✅ Done | /api/clients/* |
| Client assignment to staff | Service | ✅ Done | assignment.service.ts |
| Client policy (access rules) | Service | ✅ Done | client.policy.ts |
| Client list UI | UI | ⚠️ Check | Dashboard pages |
| Client detail UI | UI | ⚠️ Check | Client pages |
| Client service tests | Test | ✅ Done | client.service.test.ts |
| Client API tests | Test | ✅ Done | client.api.test.ts |

### Module 3: Compliance Task Engine

| Task | Type | Status | Notes |
|------|------|--------|-------|
| ComplianceTask, ComplianceRule schema | Migration | ✅ Done | schema.prisma |
| Due date calculation engine | Service | ✅ Done | due-date.engine.ts |
| Task generator service | Service | ✅ Done | task-generator.service.ts |
| Task lifecycle service | Service | ✅ Done | task-lifecycle.service.ts |
| Indian calendar holidays | Service | ✅ Done | Embedded in rules |
| Compliance APIs | API | ✅ Done | /api/compliance/* |
| Compliance calendar UI | UI | ⚠️ Check | Dashboard integration |
| Due date tests | Test | ✅ Done | due-date.engine.test.ts |
| Task workflow tests | Test | ⏳ Add | Lifecycle tests |

### Module 4: GST Return Tracking

| Task | Type | Status | Notes |
|------|------|--------|-------|
| GSTReturn schema | Migration | ✅ Done | schema.prisma |
| Return status machine | Service | ✅ Done | status-machine.ts |
| GST return service | Service | ✅ Done | gst-return.service.ts |
| GST return APIs | API | ✅ Done | /api/gst-returns/* |
| Status transition rules | Service | ✅ Done | status-machine.ts |
| GST return list UI | UI | ⚠️ Check | Return tracking page |
| Status machine tests | Test | ✅ Done | status-machine.test.ts |
| GST API tests | Test | ✅ Done | gst-return.api.test.ts |

### Module 5: Reconciliation Engine

| Task | Type | Status | Notes |
|------|------|--------|-------|
| Reconciliation schema | Migration | ✅ Done | schema.prisma |
| Invoice matching engine | Service | ✅ Done | matching.engine.ts |
| GSTR-2B parser | Service | ✅ Done | parsing/gstr-parser.ts |
| Purchase register parser | Service | ✅ Done | parsing/ |
| Reconciliation service | Service | ✅ Done | reconciliation.service.ts |
| Reconciliation APIs | API | ✅ Done | /api/reconciliation/* |
| ITC at risk calculation | Service | ✅ Done | In matching engine |
| Reconciliation UI | UI | ⚠️ Check | Upload & results page |
| Matching engine tests | Test | ✅ Done | matching.engine.test.ts |

### Module 7: Dashboard

| Task | Type | Status | Notes |
|------|------|--------|-------|
| Dashboard service | Service | ✅ Done | dashboard.service.ts |
| Priority rules engine | Service | ✅ Done | priority.rules.ts |
| Risk scoring engine | Service | ✅ Done | risk.engine.ts |
| Dashboard APIs | API | ✅ Done | /api/dashboard/* |
| Dashboard summary widget | UI | ⚠️ Check | Main dashboard |
| Alerts widget | UI | ⚠️ Check | Alert cards |
| Calendar widget | UI | ⚠️ Check | Mini calendar |
| Role-based dashboard | Service | ✅ Done | Filtered by role |

### Module 8: Communication Automation

| Task | Type | Status | Notes |
|------|------|--------|-------|
| Communication schema | Migration | ✅ Done | schema.prisma |
| Reminder policy | Service | ✅ Done | reminder.policy.ts |
| Reminder engine | Service | ✅ Done | reminder.engine.ts |
| Message builder | Service | ✅ Done | message.builder.ts |
| Email integration (Resend) | Service | ✅ Done | infrastructure/email |
| WhatsApp integration | Service | ⚠️ Check | May need config |
| Communication APIs | API | ✅ Done | /api/communications/* |
| Reminder cron job | API | ✅ Done | /api/cron/* |
| Communication tests | Test | ✅ Done | reminder.policy.test.ts |
| Communication API tests | Test | ✅ Done | communication.api.test.ts |

### Module 6: AI Notice Assistant

| Task | Type | Status | Notes |
|------|------|--------|-------|
| Notice schema | Migration | ✅ Done | schema.prisma |
| AI summarizer service | Service | ✅ Done | ai-notice-summarizer.service.ts |
| OpenAI/Gemini integration | Service | ✅ Done | infrastructure/ai |
| AI guardrails (no legal advice) | Service | ✅ Done | Prompt engineering |
| Notice upload API | API | ✅ Done | /api/notices/* |
| Notice analysis API | API | ✅ Done | /api/notices/analyze |
| AI usage tracking | Service | ⚠️ Verify | usage.tracker.ts |
| Notice UI | UI | ⚠️ Check | Notice pages |

### Module 9: Billing & Feature Gating (LAST)

| Task | Type | Status | Notes |
|------|------|--------|-------|
| Subscription schema | Migration | ✅ Done | schema.prisma |
| Plan definitions | Service | ✅ Done | plan.definitions.ts |
| Feature gate service | Service | ✅ Done | feature-gate.service.ts |
| Usage tracker | Service | ✅ Done | usage.tracker.ts |
| Subscription service | Service | ✅ Done | subscription.service.ts |
| Razorpay integration | API | ✅ Done | /api/billing/* |
| Webhook handler | API | ✅ Done | /api/webhooks/razorpay |
| Upgrade nudges | UI | ⚠️ Add | Feature limit prompts |
| Feature gate tests | Test | ✅ Done | feature-gate.test.ts |

---

## 🧪 STEP 4: QUALITY BAR CHECKLIST

Every feature MUST have:

### Security Checklist
- [ ] Audit log entry created
- [ ] Firm isolation (firmId in query)
- [ ] Role permission check
- [ ] Input validation (Zod schema)
- [ ] Error handling (no secrets leaked)

### AI Checklist (for AI features)
- [ ] Legal advice guardrails active
- [ ] AI usage tracked per firm
- [ ] Graceful fallback on API errors
- [ ] Output validation

### Background Job Checklist
- [ ] Idempotency key used
- [ ] Retry logic implemented
- [ ] Failure alerting configured
- [ ] Timeout handling

---

## 🔬 STEP 5: INTERNAL TESTING PROTOCOL

### Test Scenarios (REQUIRED)

#### Firm Isolation Test
```
1. Create Firm A (owner: user1@test.com)
2. Create Firm B (owner: user2@test.com)
3. Add 3 clients to each firm
4. Add 2 staff to each firm
5. Login as Firm A staff
6. TRY to access Firm B client → MUST FAIL (403)
7. TRY to modify Firm B data → MUST FAIL (403)
```

#### Role Permission Test
```
1. Login as CA_STAFF
2. TRY to delete client → MUST FAIL
3. TRY to invite new member → MUST FAIL
4. TRY to change billing → MUST FAIL
5. Login as CA_OWNER
6. All above actions → MUST SUCCEED
```

#### Feature Gate Test
```
1. Create firm on FREE plan
2. Add 5 clients (limit reached)
3. TRY to add 6th client → MUST FAIL with upgrade prompt
4. TRY to use AI (exceeded credits) → MUST FAIL with upgrade prompt
5. Upgrade to PROFESSIONAL
6. All above actions → MUST SUCCEED
```

#### Billing Test
```
1. Create subscription via Razorpay
2. Verify webhook received
3. Simulate payment failure
4. Verify grace period applied
5. Simulate payment success
6. Verify subscription restored
```

---

## 👨‍⚖️ STEP 6: PILOT PROGRAM

### Target Pilot Users (3-5 CAs)

| Type | Criteria | Validation Goals |
|------|----------|------------------|
| Solo CA | 1 person, <10 clients | Is UI intuitive? |
| Small Firm | 2-3 staff, 20-30 clients | Does assignment work? |
| Medium Firm | 5+ staff, 50+ clients | Does scale hold? |

### Pilot Questions to Answer
- [ ] Is dashboard actually useful daily?
- [ ] Are reminders helpful or annoying?
- [ ] Does reconciliation save real time?
- [ ] Do they trust AI summaries?
- [ ] What's missing for daily use?

### Pilot Timeline
- Week 1-2: Onboard & observe
- Week 3-4: Gather feedback, fix critical issues
- Week 5: Decision: Launch or iterate

---

## 📊 STEP 7: SUCCESS METRICS

### ❌ Ignore (Vanity Metrics)
- Page views
- Time on site
- Total signups

### ✅ Track (Retention Predictors)

| Metric | Target | Why It Matters |
|--------|--------|----------------|
| Tasks completed on time | >80% | Core value delivered |
| Reconciliation runs/client/month | ≥2 | Active usage |
| Reminder open rate | >50% | Notifications work |
| Daily dashboard logins | ≥1/user | Habit formed |
| Churn rate (monthly) | <5% | Retention |

---

## 💰 STEP 8: BILLING SOFT LAUNCH

### Month 1: Observation Mode
- [ ] All users start FREE
- [ ] Show usage limits clearly
- [ ] Show upgrade prompts (non-blocking)
- [ ] Track conversion interest

### Month 2: Soft Paywall
- [ ] Enable paid plans
- [ ] 50% discount for early adopters
- [ ] Support migration from free

### Month 3: Full Pricing
- [ ] Remove discounts
- [ ] Full feature gating
- [ ] Automated billing

---

## 🚀 STEP 9: PRODUCTION DEPLOYMENT

### Infrastructure Setup

| Component | Service | Status |
|-----------|---------|--------|
| Application | Vercel | ⏳ Configure |
| Database | Neon PostgreSQL | ⏳ Configure |
| File Storage | Cloudflare R2 / AWS S3 | ⏳ Configure |
| Email | Resend | ⏳ Configure |
| Payments | Razorpay | ⏳ Configure |
| AI | OpenAI + Gemini | ⏳ Configure |
| Monitoring | Vercel Analytics | ⏳ Configure |

### Pre-Production Checklist

#### Environment
- [ ] Production DATABASE_URL configured
- [ ] NEXTAUTH_SECRET generated (strong)
- [ ] All API keys in Vercel env vars
- [ ] HTTPS enforced (Vercel automatic)

#### Database
- [ ] Production migration run
- [ ] Backup strategy configured
- [ ] Connection pooling enabled

#### Security
- [ ] Security headers enabled
- [ ] Rate limiting active
- [ ] CORS configured for production domain
- [ ] Webhook secrets configured

#### Monitoring
- [ ] Error tracking enabled (Sentry/Vercel)
- [ ] Uptime monitoring configured
- [ ] Alert channels configured (email/Slack)

#### Testing
- [ ] Production smoke test passed
- [ ] OAuth flow works with real domain
- [ ] Razorpay test mode verified
- [ ] Email delivery verified

---

## 🎯 STEP 10: VISION LOCK

After launch:

### ❌ NOT ALLOWED
- Pivoting to different market
- Adding "nice to have" features
- Changing pricing strategy
- Major UI redesigns

### ✅ ALLOWED
- Fix user friction points
- Improve clarity/UX
- Performance optimization
- Bug fixes
- Security patches

---

## 📅 EXECUTION TIMELINE

```
Week 1-2:  Complete remaining module tasks
Week 3:    Internal testing (isolation, roles, gates)
Week 4:    Fix critical issues
Week 5-6:  Pilot with 3-5 CAs
Week 7:    Gather feedback, fix friction
Week 8:    Production deployment
Week 9:    Soft launch (free tier)
Week 10:   Enable billing
```

---

## 🔄 IMMEDIATE NEXT ACTIONS

1. **Run full test suite**: `npm test`
2. **Review all UI pages** for completion
3. **Set up Vercel project** with environment variables
4. **Configure Neon production database**
5. **Run internal isolation tests** (see Step 5)
6. **Recruit 3-5 pilot CAs** for testing
7. **Set up error monitoring** (Sentry or Vercel)

---

*Document Version: 1.0*  
*Last Updated: February 2026*  
*Status: Ready for Execution*
