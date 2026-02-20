# CAFlow AI - Feature Test Plan

## Overview
This document outlines the comprehensive testing strategy for CAFlow AI features.

---

## 1. Authentication & Authorization Tests

### Unit Tests
- [x] Role hierarchy validation (CA_OWNER > CA_PARTNER > CA_STAFF > BUSINESS_CLIENT)
- [x] Permission checking for each role
- [x] Dashboard access control
- [x] Staff workload visibility

### Integration Tests
- [ ] OAuth flow validation
- [ ] Session management
- [ ] Multi-tenancy isolation (firmId filtering)

---

## 2. Client Management Tests

### Unit Tests
- [x] Client creation validation
- [x] GSTIN format validation
- [x] Duplicate GSTIN detection
- [x] Filing frequency mapping
- [x] Client update operations
- [x] Client listing with filters

### Integration Tests
- [ ] Client CRUD operations
- [ ] Subscription limit enforcement
- [ ] Auto-generated compliance tasks

---

## 3. Compliance Calendar Tests

### Unit Tests
- [x] Due date calculations for all task types
- [x] GSTR-1 due dates (Monthly/Quarterly)
- [x] GSTR-3B due dates
- [x] GSTR-9/9C due dates
- [x] ITR filing due dates
- [x] Advance tax due dates
- [x] TDS return/payment due dates
- [x] Quarter period calculations

### Integration Tests
- [ ] Task auto-generation
- [ ] Status transitions
- [ ] Overdue detection

---

## 4. GST Return Tracking Tests

### Unit Tests
- [x] Status transition validation
- [x] Proof requirement enforcement
- [x] Duplicate return detection
- [x] Return creation
- [x] Return update operations
- [x] Delete permission by status

### Integration Tests
- [ ] Full lifecycle flow
- [ ] Proof upload
- [ ] ARN tracking

---

## 5. GST Reconciliation Tests

### Unit Tests
- [x] Invoice matching algorithm
- [x] GSTIN normalization
- [x] Invoice number normalization
- [x] Tolerance calculations
- [x] ITC impact calculation
- [x] Match result categorization

### Integration Tests
- [ ] File upload (XLSX/CSV)
- [ ] Full reconciliation run
- [ ] Summary generation

---

## 6. AI Notice Analyzer Tests

### Unit Tests
- [x] PDF validation
- [x] AI prompt building
- [x] Output guardrails
- [x] Risk level determination
- [x] Deadline extraction

### Integration Tests
- [x] Full upload flow
- [x] Analysis generation
- [x] Notice status tracking

---

## 7. Communication/Reminder Tests

### Unit Tests
- [x] Reminder eligibility rules
- [x] Daily limit enforcement
- [x] Client throttle checking
- [x] Message building
- [x] Escalation logic
- [x] Quiet hours handling

### Integration Tests
- [ ] Reminder triggering API
- [ ] Email delivery

---

## 8. Billing & Feature Gate Tests

### Unit Tests
- [x] Plan feature checks
- [x] Client limit enforcement
- [x] AI credits checking
- [x] Reconciliation limits
- [x] Member limits
- [x] Subscription status handling

### Integration Tests
- [ ] Upgrade workflow
- [ ] Usage tracking

---

## 9. Dashboard Tests

### Unit Tests
- [x] Risk score calculations
- [x] Priority rules
- [x] Urgency thresholds
- [x] Action type determination
- [x] Action link generation

### Integration Tests
- [x] Dashboard data aggregation
- [x] Role-based data filtering

---

## Running Tests

```bash
# Run all tests
npm run test

# Run unit tests only
npm run test:unit

# Run integration tests only
npm run test:integration

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm run test -- src/tests/unit/client/client.service.test.ts
```
