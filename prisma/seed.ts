import { PrismaClient, SubscriptionPlan } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Seed plan configurations
  const plans = [
    {
      plan: SubscriptionPlan.FREE,
      displayName: 'Free Trial',
      description: 'Try CAFlow AI with limited features',
      monthlyPrice: 0,
      yearlyPrice: 0,
      clientsLimit: 3,
      aiCreditsLimit: 10,
      storageLimitMb: 100,
      membersLimit: 1,
      features: [
        '3 Clients',
        'Basic Compliance Calendar',
        'Limited AI Features (10 credits/month)',
        '100 MB Storage',
        'Email Support',
      ],
      sortOrder: 1,
      isActive: true,
    },
    {
      plan: SubscriptionPlan.STARTER,
      displayName: 'Starter',
      description: 'Perfect for solo CAs starting their practice',
      monthlyPrice: 999,
      yearlyPrice: 9990,
      clientsLimit: 25,
      aiCreditsLimit: 100,
      storageLimitMb: 1024,
      membersLimit: 2,
      features: [
        'Up to 25 Clients',
        'Full Compliance Calendar',
        'GST Return Tracking',
        'Basic GST Reconciliation',
        '100 AI Credits/month',
        '1 GB Storage',
        '2 Team Members',
        'Email Support',
      ],
      sortOrder: 2,
      isActive: true,
    },
    {
      plan: SubscriptionPlan.PROFESSIONAL,
      displayName: 'Professional',
      description: 'For growing CA firms with multiple staff',
      monthlyPrice: 2499,
      yearlyPrice: 24990,
      clientsLimit: 100,
      aiCreditsLimit: 500,
      storageLimitMb: 5120,
      membersLimit: 10,
      features: [
        'Up to 100 Clients',
        'Full Compliance Calendar',
        'GST Return Tracking',
        'Advanced GST Reconciliation',
        'AI Notice Summarizer',
        '500 AI Credits/month',
        '5 GB Storage',
        '10 Team Members',
        'Client Portal Access',
        'Priority Support',
        'Custom Branding',
      ],
      sortOrder: 3,
      isActive: true,
    },
    {
      plan: SubscriptionPlan.ENTERPRISE,
      displayName: 'Enterprise',
      description: 'For large firms with unlimited needs',
      monthlyPrice: 4999,
      yearlyPrice: 49990,
      clientsLimit: 500,
      aiCreditsLimit: 2000,
      storageLimitMb: 20480,
      membersLimit: 50,
      features: [
        'Up to 500 Clients',
        'Full Compliance Calendar',
        'GST Return Tracking',
        'Advanced GST Reconciliation',
        'AI Notice Summarizer',
        '2000 AI Credits/month',
        '20 GB Storage',
        '50 Team Members',
        'Client Portal Access',
        'Dedicated Support',
        'Custom Branding',
        'API Access',
        'Custom Integrations',
      ],
      sortOrder: 4,
      isActive: true,
    },
  ];

  for (const plan of plans) {
    await prisma.planConfig.upsert({
      where: { plan: plan.plan },
      update: plan,
      create: plan,
    });
    console.log(`✅ Plan created: ${plan.displayName}`);
  }

  console.log('✅ Database seeded successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
