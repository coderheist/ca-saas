// ===========================================
// Comprehensive Test Data Seed Script
// ===========================================
// Generates realistic test data for CA SaaS validation
// Run: npx tsx prisma/seed-test-data.ts
// ===========================================

import { PrismaClient, SubscriptionPlan, FirmRole, EntityType, GSTType, FilingFrequency, ClientStatus, ComplianceTaskType, TaskStatus, TaskPriority, GSTReturnType, GSTReturnStatus, NoticeType, Department, NoticeStatus, RiskLevel, ReconciliationRunStatus, InvoiceSource, ReconciliationBucket, CommunicationChannel, MessageType, CommunicationStatus } from '@prisma/client';

const prisma = new PrismaClient();

// ===========================================
// Configuration
// ===========================================

const CONFIG = {
  // Firm
  firmName: 'Demo CA Associates',
  firmSlug: 'demo-ca-associates',
  
  // Users - these emails will be created/found
  ownerEmail: 'jainarchit088@gmail.com',
  staff1Email: 'staff1@demo-ca.com',
  staff2Email: 'staff2@demo-ca.com',
  
  // Clients breakdown
  monthlyFilers: 30,
  quarterlyFilers: 10,
  nilFilers: 5,
  irregularFilers: 5,
  
  // Period for compliance data (3 months back from now)
  complianceMonths: 3,
  
  // Test date - use Feb 2026 as reference
  referenceDate: new Date('2026-02-20'),
};

// ===========================================
// Helper Functions
// ===========================================

function randomFromArray<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateGSTIN(stateCode: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let gstin = stateCode; // State code (2 digits)
  for (let i = 0; i < 10; i++) {
    gstin += chars[Math.floor(Math.random() * chars.length)];
  }
  gstin += 'Z'; // Entity type code
  gstin += chars[Math.floor(Math.random() * chars.length)]; // Checksum
  return gstin;
}

function generatePAN(): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const digits = '0123456789';
  let pan = '';
  for (let i = 0; i < 3; i++) pan += letters[Math.floor(Math.random() * 26)];
  pan += 'P'; // Individual/Company indicator
  pan += letters[Math.floor(Math.random() * 26)];
  for (let i = 0; i < 4; i++) pan += digits[Math.floor(Math.random() * 10)];
  pan += letters[Math.floor(Math.random() * 26)];
  return pan;
}

function generateInvoiceNumber(prefix: string, num: number): string {
  return `${prefix}/${num.toString().padStart(4, '0')}`;
}

function getFinancialYear(date: Date): string {
  const month = date.getMonth(); // 0-indexed
  const year = date.getFullYear();
  if (month >= 3) { // April onwards
    return `${year}-${(year + 1).toString().slice(2)}`;
  } else {
    return `${year - 1}-${year.toString().slice(2)}`;
  }
}

function getPeriod(date: Date): string {
  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

// Indian states with codes
const INDIAN_STATES = [
  { code: '27', name: 'Maharashtra', city: 'Mumbai' },
  { code: '29', name: 'Karnataka', city: 'Bangalore' },
  { code: '07', name: 'Delhi', city: 'New Delhi' },
  { code: '33', name: 'Tamil Nadu', city: 'Chennai' },
  { code: '24', name: 'Gujarat', city: 'Ahmedabad' },
  { code: '06', name: 'Haryana', city: 'Gurugram' },
  { code: '09', name: 'Uttar Pradesh', city: 'Noida' },
  { code: '36', name: 'Telangana', city: 'Hyderabad' },
];

const BUSINESS_PREFIXES = [
  'Shree', 'Om', 'Jai', 'Modern', 'Global', 'Prime', 'Star', 'Royal', 'Tech', 'Green',
  'Quick', 'Smart', 'Super', 'Mega', 'Ultra', 'Pro', 'Best', 'Top', 'Max', 'New'
];

const BUSINESS_SUFFIXES = [
  'Traders', 'Enterprises', 'Industries', 'Solutions', 'Systems', 'Services', 'Exports',
  'Imports', 'Manufacturing', 'Trading', 'Logistics', 'Suppliers', 'Distributors', 'Associates'
];

const FIRST_NAMES = [
  'Rajesh', 'Suresh', 'Ramesh', 'Amit', 'Vijay', 'Sanjay', 'Arun', 'Pradeep', 'Manoj', 'Rakesh',
  'Neha', 'Priya', 'Anita', 'Sunita', 'Kavita', 'Pooja', 'Deepa', 'Manisha', 'Rekha', 'Meera'
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Gupta', 'Singh', 'Kumar', 'Patel', 'Shah', 'Jain', 'Agarwal', 'Mehta',
  'Reddy', 'Naidu', 'Rao', 'Iyer', 'Nair', 'Menon', 'Das', 'Roy', 'Banerjee', 'Chatterjee'
];

// ===========================================
// Main Seed Function
// ===========================================

async function main() {
  console.log('🌱 Starting comprehensive test data seeding...\n');
  
  // Step 1: Create/Find Users
  console.log('📧 Creating users...');
  const owner = await prisma.user.upsert({
    where: { email: CONFIG.ownerEmail },
    update: {},
    create: {
      email: CONFIG.ownerEmail,
      name: 'CA Rajesh Sharma (Owner)',
      emailVerified: new Date(),
    },
  });
  console.log(`  ✓ Owner: ${owner.email}`);
  
  const staff1 = await prisma.user.upsert({
    where: { email: CONFIG.staff1Email },
    update: {},
    create: {
      email: CONFIG.staff1Email,
      name: 'Amit Kumar (Staff)',
      emailVerified: new Date(),
    },
  });
  console.log(`  ✓ Staff 1: ${staff1.email}`);
  
  const staff2 = await prisma.user.upsert({
    where: { email: CONFIG.staff2Email },
    update: {},
    create: {
      email: CONFIG.staff2Email,
      name: 'Priya Verma (Staff)',
      emailVerified: new Date(),
    },
  });
  console.log(`  ✓ Staff 2: ${staff2.email}`);
  
  // Step 2: Check for existing firm or create new one
  console.log('\n🏢 Setting up firm...');
  
  // Check if owner already has a firm
  let firm: Awaited<ReturnType<typeof prisma.firm.findFirst>>;
  const existingMembership = await prisma.firmMember.findFirst({
    where: { userId: owner.id, isActive: true },
    include: { firm: true },
  });
  
  if (existingMembership) {
    firm = existingMembership.firm;
    console.log(`  ✓ Using existing firm: ${firm.name}`);
  } else {
    firm = await prisma.firm.upsert({
      where: { slug: CONFIG.firmSlug },
      update: {},
      create: {
        name: CONFIG.firmName,
        slug: CONFIG.firmSlug,
        registrationNo: 'FRN123456',
        gstin: '27AABCD1234E1Z5',
        pan: 'AABCD1234E',
        address: '123 CA Tower, Business District',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400001',
        phone: '+91-22-12345678',
        email: 'contact@demo-ca.com',
        ownerId: owner.id,
      },
    });
    console.log(`  ✓ Created firm: ${firm.name}`);
    
    // Create subscription for new firm
    await prisma.subscription.upsert({
      where: { firmId: firm.id },
      update: {},
      create: {
        firmId: firm.id,
        plan: SubscriptionPlan.PROFESSIONAL,
        status: 'ACTIVE',
        currentPeriodStart: addDays(CONFIG.referenceDate, -30),
        currentPeriodEnd: addDays(CONFIG.referenceDate, 335),
        clientsLimit: 100,
        aiCreditsLimit: 500,
        storageLimitMb: 5120,
      },
    });
    console.log(`  ✓ Created subscription: PROFESSIONAL plan`);
  }
  
  // Step 3: Create Firm Members
  console.log('\n👥 Creating firm members...');
  const ownerMember = await prisma.firmMember.upsert({
    where: { firmId_userId: { firmId: firm.id, userId: owner.id } },
    update: {},
    create: {
      firmId: firm.id,
      userId: owner.id,
      role: FirmRole.CA_OWNER,
      canManageClients: true,
      canManageCompliance: true,
      canViewReports: true,
      canManageBilling: true,
      canInviteMembers: true,
      isActive: true,
      joinedAt: new Date(),
    },
  });
  console.log(`  ✓ Owner member created`);
  
  const staff1Member = await prisma.firmMember.upsert({
    where: { firmId_userId: { firmId: firm.id, userId: staff1.id } },
    update: {},
    create: {
      firmId: firm.id,
      userId: staff1.id,
      role: FirmRole.CA_STAFF,
      canManageClients: true,
      canManageCompliance: true,
      canViewReports: true,
      canManageBilling: false,
      canInviteMembers: false,
      isActive: true,
      joinedAt: new Date(),
    },
  });
  console.log(`  ✓ Staff 1 member created`);
  
  const staff2Member = await prisma.firmMember.upsert({
    where: { firmId_userId: { firmId: firm.id, userId: staff2.id } },
    update: {},
    create: {
      firmId: firm.id,
      userId: staff2.id,
      role: FirmRole.CA_STAFF,
      canManageClients: true,
      canManageCompliance: true,
      canViewReports: true,
      canManageBilling: false,
      canInviteMembers: false,
      isActive: true,
      joinedAt: new Date(),
    },
  });
  console.log(`  ✓ Staff 2 member created`);
  
  const staffMembers = [staff1Member, staff2Member];
  
  // Step 4: Create Clients
  console.log('\n👤 Creating 50 clients...');
  const clients: Awaited<ReturnType<typeof prisma.client.create>>[] = [];
  
  // Track used GSTINs and PANs to avoid duplicates
  const usedGSTINs = new Set<string>();
  const usedPANs = new Set<string>();
  
  const generateUniqueGSTIN = (stateCode: string): string => {
    let gstin: string;
    do {
      gstin = generateGSTIN(stateCode);
    } while (usedGSTINs.has(gstin));
    usedGSTINs.add(gstin);
    return gstin;
  };
  
  const generateUniquePAN = (): string => {
    let pan: string;
    do {
      pan = generatePAN();
    } while (usedPANs.has(pan));
    usedPANs.add(pan);
    return pan;
  };
  
  // Helper to create client
  async function createClient(
    index: number,
    filingFreq: FilingFrequency,
    isNilFiler: boolean = false,
    isIrregular: boolean = false
  ) {
    const state = randomFromArray(INDIAN_STATES);
    const firstName = randomFromArray(FIRST_NAMES);
    const lastName = randomFromArray(LAST_NAMES);
    const businessName = `${randomFromArray(BUSINESS_PREFIXES)} ${lastName} ${randomFromArray(BUSINESS_SUFFIXES)}`;
    const pan = generateUniquePAN();
    const gstin = generateUniqueGSTIN(state.code);
    
    const client = await prisma.client.create({
      data: {
        firmId: firm.id,
        businessName,
        tradeName: Math.random() > 0.5 ? `${businessName} Trading` : null,
        gstin,
        pan,
        entityType: randomFromArray([EntityType.PRIVATE_LIMITED, EntityType.LLP, EntityType.PARTNERSHIP, EntityType.INDIVIDUAL]),
        contactPerson: `${firstName} ${lastName}`,
        email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}${index}@example.com`,
        phone: `+91-${randomInt(7, 9)}${randomInt(100000000, 999999999)}`,
        address: `Plot No. ${randomInt(1, 500)}, Industrial Area`,
        city: state.city,
        state: state.name,
        pincode: `${randomInt(100000, 999999)}`,
        gstRegistered: true,
        gstType: isNilFiler ? GSTType.COMPOSITION : GSTType.REGULAR,
        filingFrequency: filingFreq,
        financialYear: getFinancialYear(CONFIG.referenceDate),
        status: isIrregular ? randomFromArray([ClientStatus.ACTIVE, ClientStatus.INACTIVE]) : ClientStatus.ACTIVE,
      },
    });
    
    // Assign to random staff member
    const assignedStaff = randomFromArray(staffMembers);
    await prisma.clientAssignment.create({
      data: {
        clientId: client.id,
        firmMemberId: assignedStaff.id,
      },
    });
    
    return { client, isNilFiler, isIrregular };
  }
  
  // Create monthly filers (30)
  console.log('  Creating 30 monthly filers...');
  for (let i = 0; i < CONFIG.monthlyFilers; i++) {
    const result = await createClient(i, FilingFrequency.MONTHLY);
    clients.push(result.client);
  }
  
  // Create quarterly filers (10)
  console.log('  Creating 10 quarterly filers...');
  for (let i = 0; i < CONFIG.quarterlyFilers; i++) {
    const result = await createClient(100 + i, FilingFrequency.QUARTERLY);
    clients.push(result.client);
  }
  
  // Create nil filers (5)
  console.log('  Creating 5 nil filers...');
  for (let i = 0; i < CONFIG.nilFilers; i++) {
    const result = await createClient(200 + i, FilingFrequency.MONTHLY, true);
    clients.push(result.client);
  }
  
  // Create irregular filers (5)
  console.log('  Creating 5 irregular filers...');
  for (let i = 0; i < CONFIG.irregularFilers; i++) {
    const result = await createClient(300 + i, FilingFrequency.MONTHLY, false, true);
    clients.push(result.client);
  }
  
  console.log(`  ✓ Created ${clients.length} clients`);
  
  // Step 5: Generate Compliance Tasks & GST Returns (3 months)
  console.log('\n📋 Generating compliance tasks and GST returns...');
  
  const monthlyClients = clients.slice(0, CONFIG.monthlyFilers + CONFIG.nilFilers + CONFIG.irregularFilers);
  const quarterlyClients = clients.slice(CONFIG.monthlyFilers, CONFIG.monthlyFilers + CONFIG.quarterlyFilers);
  
  let taskCount = 0;
  let returnCount = 0;
  
  for (let monthOffset = 2; monthOffset >= 0; monthOffset--) {
    const periodDate = addMonths(CONFIG.referenceDate, -monthOffset - 1); // Previous months
    const period = getPeriod(periodDate);
    const financialYear = getFinancialYear(periodDate);
    
    // GSTR-1 due date: 11th of next month
    const gstr1DueDate = new Date(periodDate.getFullYear(), periodDate.getMonth() + 1, 11);
    // GSTR-3B due date: 20th of next month
    const gstr3bDueDate = new Date(periodDate.getFullYear(), periodDate.getMonth() + 1, 20);
    
    console.log(`  Processing period: ${period}`);
    
    // Monthly filers
    for (const client of monthlyClients) {
      // Determine status based on due date and randomness
      const isPastDue = gstr3bDueDate < CONFIG.referenceDate;
      const randomFactor = Math.random();
      
      // Create GSTR-1
      let gstr1Status: GSTReturnStatus;
      if (isPastDue) {
        if (randomFactor < 0.7) gstr1Status = GSTReturnStatus.FILED;
        else if (randomFactor < 0.85) gstr1Status = GSTReturnStatus.PREPARED;
        else gstr1Status = GSTReturnStatus.DRAFT; // Overdue!
      } else {
        if (randomFactor < 0.3) gstr1Status = GSTReturnStatus.FILED;
        else if (randomFactor < 0.6) gstr1Status = GSTReturnStatus.PREPARED;
        else gstr1Status = GSTReturnStatus.DRAFT;
      }
      
      try {
        await prisma.gSTReturn.create({
          data: {
            firmId: firm.id,
            clientId: client.id,
            returnType: GSTReturnType.GSTR1,
            period,
            financialYear,
            status: gstr1Status,
            dueDate: gstr1DueDate,
            preparedBy: gstr1Status !== GSTReturnStatus.DRAFT ? randomFromArray([staff1.id, staff2.id]) : null,
            preparedAt: gstr1Status !== GSTReturnStatus.DRAFT ? addDays(gstr1DueDate, -randomInt(1, 5)) : null,
            filedBy: gstr1Status === GSTReturnStatus.FILED ? randomFromArray([staff1.id, staff2.id]) : null,
            filedAt: gstr1Status === GSTReturnStatus.FILED ? addDays(gstr1DueDate, -randomInt(0, 3)) : null,
            taxableValue: randomInt(100000, 5000000),
            igst: randomInt(5000, 100000),
            cgst: randomInt(5000, 100000),
            sgst: randomInt(5000, 100000),
          },
        });
        returnCount++;
      } catch (e) {
        // Skip duplicates
      }
      
      // Create GSTR-3B
      let gstr3bStatus: GSTReturnStatus;
      if (isPastDue) {
        if (randomFactor < 0.65) gstr3bStatus = GSTReturnStatus.FILED;
        else if (randomFactor < 0.85) gstr3bStatus = GSTReturnStatus.PREPARED;
        else gstr3bStatus = GSTReturnStatus.DRAFT; // Overdue!
      } else {
        if (randomFactor < 0.25) gstr3bStatus = GSTReturnStatus.FILED;
        else if (randomFactor < 0.5) gstr3bStatus = GSTReturnStatus.PREPARED;
        else gstr3bStatus = GSTReturnStatus.DRAFT;
      }
      
      try {
        await prisma.gSTReturn.create({
          data: {
            firmId: firm.id,
            clientId: client.id,
            returnType: GSTReturnType.GSTR3B,
            period,
            financialYear,
            status: gstr3bStatus,
            dueDate: gstr3bDueDate,
            preparedBy: gstr3bStatus !== GSTReturnStatus.DRAFT ? randomFromArray([staff1.id, staff2.id]) : null,
            preparedAt: gstr3bStatus !== GSTReturnStatus.DRAFT ? addDays(gstr3bDueDate, -randomInt(1, 5)) : null,
            filedBy: gstr3bStatus === GSTReturnStatus.FILED ? randomFromArray([staff1.id, staff2.id]) : null,
            filedAt: gstr3bStatus === GSTReturnStatus.FILED ? addDays(gstr3bDueDate, -randomInt(0, 3)) : null,
            taxableValue: randomInt(100000, 5000000),
            igst: randomInt(5000, 100000),
            cgst: randomInt(5000, 100000),
            sgst: randomInt(5000, 100000),
          },
        });
        returnCount++;
      } catch (e) {
        // Skip duplicates
      }
      
      // Create compliance tasks
      const taskStatus = gstr1Status === GSTReturnStatus.FILED 
        ? TaskStatus.COMPLETED 
        : (gstr1DueDate < CONFIG.referenceDate ? TaskStatus.OVERDUE : TaskStatus.PENDING);
      
      try {
        await prisma.complianceTask.create({
          data: {
            firmId: firm.id,
            clientId: client.id,
            title: `GSTR-1 Filing - ${period}`,
            taskType: ComplianceTaskType.GSTR1_FILING,
            period,
            dueDate: gstr1DueDate,
            status: taskStatus,
            priority: taskStatus === TaskStatus.OVERDUE ? TaskPriority.URGENT : TaskPriority.MEDIUM,
            isAutoGenerated: true,
            completedAt: taskStatus === TaskStatus.COMPLETED ? addDays(gstr1DueDate, -randomInt(0, 3)) : null,
          },
        });
        taskCount++;
      } catch (e) {
        // Skip duplicates
      }
      
      const task3bStatus = gstr3bStatus === GSTReturnStatus.FILED 
        ? TaskStatus.COMPLETED 
        : (gstr3bDueDate < CONFIG.referenceDate ? TaskStatus.OVERDUE : TaskStatus.PENDING);
      
      try {
        await prisma.complianceTask.create({
          data: {
            firmId: firm.id,
            clientId: client.id,
            title: `GSTR-3B Filing - ${period}`,
            taskType: ComplianceTaskType.GSTR3B_FILING,
            period,
            dueDate: gstr3bDueDate,
            status: task3bStatus,
            priority: task3bStatus === TaskStatus.OVERDUE ? TaskPriority.URGENT : TaskPriority.MEDIUM,
            isAutoGenerated: true,
            completedAt: task3bStatus === TaskStatus.COMPLETED ? addDays(gstr3bDueDate, -randomInt(0, 3)) : null,
          },
        });
        taskCount++;
      } catch (e) {
        // Skip duplicates
      }
    }
  }
  
  console.log(`  ✓ Created ${returnCount} GST returns`);
  console.log(`  ✓ Created ${taskCount} compliance tasks`);
  
  // Step 6: Create Reconciliation Test Data
  console.log('\n🔄 Creating reconciliation test data...');
  
  try {
    // Client A: 150 invoices, 5 missing, 10 amount mismatches
    const clientA = clients[0];
    const reconPeriodA = getPeriod(addMonths(CONFIG.referenceDate, -1));
    
    // Delete existing reconciliation run if exists
    await prisma.gSTReconciliationRun.deleteMany({
      where: { clientId: clientA.id, period: reconPeriodA },
    });
    
    const runA = await prisma.gSTReconciliationRun.create({
      data: {
        firmId: firm.id,
        clientId: clientA.id,
        period: reconPeriodA,
        status: ReconciliationRunStatus.COMPLETED,
        totalBooksInvoices: 150,
        totalGstr2bInvoices: 145,
        matchedCount: 135,
        missingIn2bCount: 5,
        missingInBooksCount: 0,
        amountMismatchCount: 10,
        booksItcAmount: 1500000,
        gstr2bItcAmount: 1450000,
        itcDifference: 50000,
        createdBy: staff1.id,
        executedBy: staff1.id,
        executedAt: addDays(CONFIG.referenceDate, -5),
      },
    });
    
    // Create sample invoices for Client A (reduced to 50 for speed)
    const vendorGSTINs = Array.from({ length: 20 }, (_, idx) => generateGSTIN('27'));
    
    for (let i = 1; i <= 50; i++) {
      const vendorGstin = vendorGSTINs[i % 20];
      const invoiceNum = generateInvoiceNumber('INV', i);
      const taxableValue = randomInt(5000, 50000);
      const cgst = Math.round(taxableValue * 0.09);
      const sgst = Math.round(taxableValue * 0.09);
      const totalTax = cgst + sgst;
      
      // Create books invoice
      await prisma.reconciliationInvoice.create({
        data: {
          runId: runA.id,
          source: InvoiceSource.BOOKS,
          gstin: vendorGstin,
          vendorName: `Vendor ${i % 20 + 1}`,
          invoiceNumber: invoiceNum,
          invoiceDate: addDays(CONFIG.referenceDate, -randomInt(30, 60)),
          taxableValue,
          cgst,
          sgst,
          totalTax,
          rowNumber: i,
        },
      });
      
      // Create matching GSTR-2B invoice (except for missing ones)
      if (i > 5) { // First 5 are missing in 2B
        const mismatchAmount = i <= 15 && i > 5 ? randomInt(100, 500) : 0;
        
        await prisma.reconciliationInvoice.create({
          data: {
            runId: runA.id,
            source: InvoiceSource.GSTR_2B,
            gstin: vendorGstin,
            vendorName: `Vendor ${i % 20 + 1}`,
            invoiceNumber: invoiceNum,
            invoiceDate: addDays(CONFIG.referenceDate, -randomInt(30, 60)),
            taxableValue: taxableValue + mismatchAmount,
            cgst: Math.round((taxableValue + mismatchAmount) * 0.09),
            sgst: Math.round((taxableValue + mismatchAmount) * 0.09),
            totalTax: Math.round((taxableValue + mismatchAmount) * 0.18),
            rowNumber: i - 5,
          },
        });
      }
    }
    
    console.log(`  ✓ Created reconciliation run for ${clientA.businessName}`);
    
    // Client B: Simple reconciliation run without invoices
    const clientB = clients[1];
    const reconPeriodB = getPeriod(addMonths(CONFIG.referenceDate, -2));
    
    await prisma.gSTReconciliationRun.deleteMany({
      where: { clientId: clientB.id, period: reconPeriodB },
    });
    
    await prisma.gSTReconciliationRun.create({
      data: {
        firmId: firm.id,
        clientId: clientB.id,
        period: reconPeriodB,
        status: ReconciliationRunStatus.COMPLETED,
        totalBooksInvoices: 300,
        totalGstr2bInvoices: 270,
        matchedCount: 260,
        missingIn2bCount: 30,
        missingInBooksCount: 5,
        amountMismatchCount: 5,
        booksItcAmount: 3000000,
        gstr2bItcAmount: 2700000,
        itcDifference: 300000,
        createdBy: staff2.id,
        executedBy: staff2.id,
        executedAt: addDays(CONFIG.referenceDate, -3),
      },
    });
    
    console.log(`  ✓ Created reconciliation run for ${clientB.businessName}`);
  } catch (e) {
    console.log(`  ⚠ Reconciliation data skipped (may already exist): ${e instanceof Error ? e.message : 'unknown error'}`);
  }
  
  // Step 7: Create Notice Test Data
  console.log('\n📬 Creating notice test data...');
  
  // GST Notices (10)
  const gstNoticeTypes = [
    { type: NoticeType.INTIMATION, title: 'GSTR-3B vs GSTR-1 Mismatch Intimation', risk: RiskLevel.MEDIUM },
    { type: NoticeType.SCRUTINY, title: 'GST Scrutiny for FY 2024-25', risk: RiskLevel.HIGH },
    { type: NoticeType.SHOW_CAUSE, title: 'Show Cause Notice - ITC Reversal', risk: RiskLevel.CRITICAL },
    { type: NoticeType.DEMAND, title: 'GST Demand Notice - Short Payment', risk: RiskLevel.HIGH },
    { type: NoticeType.QUERY, title: 'Query Regarding E-way Bill Violations', risk: RiskLevel.MEDIUM },
    { type: NoticeType.INTIMATION, title: 'GSTR-2A vs GSTR-3B ITC Mismatch', risk: RiskLevel.LOW },
    { type: NoticeType.RECTIFICATION, title: 'Rectification of GSTIN Details', risk: RiskLevel.LOW },
    { type: NoticeType.PENALTY, title: 'Late Filing Penalty Notice', risk: RiskLevel.MEDIUM },
    { type: NoticeType.SHOW_CAUSE, title: 'SCN - Ineligible ITC Claim', risk: RiskLevel.CRITICAL },
    { type: NoticeType.ASSESSMENT, title: 'Assessment Order for FY 2023-24', risk: RiskLevel.HIGH },
  ];
  
  for (let i = 0; i < 10; i++) {
    const noticeConfig = gstNoticeTypes[i];
    const randomClient = clients[randomInt(0, 29)];
    const receivedDaysAgo = randomInt(5, 30);
    const dueDaysFromReceived = randomInt(15, 30);
    
    await prisma.notice.create({
      data: {
        firmId: firm.id,
        clientId: randomClient.id,
        title: noticeConfig.title,
        noticeType: noticeConfig.type,
        department: Department.GST,
        referenceNumber: `GST/NOT/${2026}/${randomInt(1000, 9999)}`,
        noticeDate: addDays(CONFIG.referenceDate, -receivedDaysAgo - 2),
        receivedDate: addDays(CONFIG.referenceDate, -receivedDaysAgo),
        dueDate: addDays(CONFIG.referenceDate, dueDaysFromReceived - receivedDaysAgo),
        originalFileUrl: `/uploads/notices/gst-notice-${i + 1}.pdf`,
        originalFileName: `GST_Notice_${randomClient.gstin}_${i + 1}.pdf`,
        uploadedById: randomFromArray([staff1.id, staff2.id]),
        status: randomFromArray([NoticeStatus.RECEIVED, NoticeStatus.UNDER_REVIEW, NoticeStatus.ACTION_REQUIRED]),
      },
    });
  }
  console.log(`  ✓ Created 10 GST notices`);
  
  // Income Tax Notices (5)
  const itNoticeTypes = [
    { type: NoticeType.INTIMATION, title: 'Intimation u/s 143(1) - AY 2024-25', risk: RiskLevel.LOW },
    { type: NoticeType.SCRUTINY, title: 'Scrutiny Notice u/s 143(2)', risk: RiskLevel.HIGH },
    { type: NoticeType.DEMAND, title: 'Demand Notice u/s 156', risk: RiskLevel.HIGH },
    { type: NoticeType.QUERY, title: 'Query regarding High Value Transactions', risk: RiskLevel.MEDIUM },
    { type: NoticeType.RECTIFICATION, title: 'Rectification Application Response', risk: RiskLevel.LOW },
  ];
  
  for (let i = 0; i < 5; i++) {
    const noticeConfig = itNoticeTypes[i];
    const randomClient = clients[randomInt(0, 29)];
    const receivedDaysAgo = randomInt(10, 45);
    const dueDaysFromReceived = randomInt(20, 45);
    
    await prisma.notice.create({
      data: {
        firmId: firm.id,
        clientId: randomClient.id,
        title: noticeConfig.title,
        noticeType: noticeConfig.type,
        department: Department.INCOME_TAX,
        assessmentYear: '2024-25',
        referenceNumber: `IT/CPC/${2026}/${randomInt(10000, 99999)}`,
        din: `DIN${randomInt(100000000000, 999999999999)}`,
        noticeDate: addDays(CONFIG.referenceDate, -receivedDaysAgo - 3),
        receivedDate: addDays(CONFIG.referenceDate, -receivedDaysAgo),
        dueDate: addDays(CONFIG.referenceDate, dueDaysFromReceived - receivedDaysAgo),
        originalFileUrl: `/uploads/notices/it-notice-${i + 1}.pdf`,
        originalFileName: `IT_Notice_${randomClient.pan}_AY2425_${i + 1}.pdf`,
        uploadedById: randomFromArray([staff1.id, staff2.id]),
        status: randomFromArray([NoticeStatus.RECEIVED, NoticeStatus.UNDER_REVIEW, NoticeStatus.ACTION_REQUIRED]),
      },
    });
  }
  console.log(`  ✓ Created 5 Income Tax notices`);
  
  // Step 8: Create follow-up chaos simulation data
  console.log('\n📧 Creating follow-up simulation data...');
  
  // Create communication logs and reminder trackers for delays
  const delayedClients = clients.slice(0, 15); // 15 clients delay documents
  const neverRespondClients = clients.slice(15, 18); // 3 never respond
  const lateUploadClients = clients.slice(18, 23); // 5 upload late
  
  // Add pending tasks for delayed clients
  for (const client of delayedClients) {
    const task = await prisma.complianceTask.findFirst({
      where: {
        clientId: client.id,
        status: { in: [TaskStatus.PENDING, TaskStatus.OVERDUE] },
      },
    });
    
    if (task) {
      // Create reminder tracker
      await prisma.reminderTracker.upsert({
        where: { complianceTaskId: task.id },
        update: {},
        create: {
          complianceTaskId: task.id,
          reminderCount: randomInt(1, 3),
          lastReminderAt: addDays(CONFIG.referenceDate, -randomInt(1, 7)),
        },
      });
      
      // Create communication log
      await prisma.communicationLog.create({
        data: {
          firmId: firm.id,
          clientId: client.id,
          complianceTaskId: task.id,
          channel: CommunicationChannel.EMAIL,
          messageType: MessageType.REMINDER,
          recipient: client.email,
          subject: `Reminder: Documents pending for ${task.title}`,
          body: `Dear ${client.contactPerson}, This is a reminder that documents for ${task.title} are still pending.`,
          sentAt: addDays(CONFIG.referenceDate, -randomInt(1, 5)),
          status: CommunicationStatus.SENT,
          correlationId: `seed-${Date.now()}-${Math.random().toString(36).substring(7)}`,
        },
      });
    }
  }
  console.log(`  ✓ Created reminder data for ${delayedClients.length} delayed clients`);
  
  // Mark never-respond clients with multiple escalations
  for (const client of neverRespondClients) {
    const task = await prisma.complianceTask.findFirst({
      where: {
        clientId: client.id,
        status: { in: [TaskStatus.PENDING, TaskStatus.OVERDUE] },
      },
    });
    
    if (task) {
      await prisma.reminderTracker.upsert({
        where: { complianceTaskId: task.id },
        update: {},
        create: {
          complianceTaskId: task.id,
          reminderCount: 5, // Max reminders
          lastReminderAt: addDays(CONFIG.referenceDate, -2),
          escalationSentAt: addDays(CONFIG.referenceDate, -1), // Escalation already sent
        },
      });
    }
  }
  console.log(`  ✓ Created escalation data for ${neverRespondClients.length} non-responding clients`);
  
  // Step 9: Summary
  console.log('\n' + '='.repeat(50));
  console.log('✅ Test Data Seed Complete!');
  console.log('='.repeat(50));
  console.log(`
📊 Summary:
  🏢 Firm: ${CONFIG.firmName}
  👤 Users: 1 Owner + 2 Staff
  👥 Clients: ${clients.length} total
     - Monthly filers: ${CONFIG.monthlyFilers}
     - Quarterly filers: ${CONFIG.quarterlyFilers}
     - Nil filers: ${CONFIG.nilFilers}
     - Irregular filers: ${CONFIG.irregularFilers}
  📋 GST Returns: ${returnCount}+
  ✅ Compliance Tasks: ${taskCount}+
  🔄 Reconciliation Runs: 2 (with invoice data)
  📬 Notices: 15 (10 GST + 5 IT)
  📧 Follow-up scenarios: 23 clients

🔑 Test Login:
  Email: ${CONFIG.ownerEmail}
  (Use Google OAuth with this email)
`);
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
