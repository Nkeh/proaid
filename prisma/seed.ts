/**
 * Development/preview seed data. Refuses to run against a production database (checked both by
 * NODE_ENV and, defensively, nothing here ever runs unless explicitly invoked via `npm run
 * db:seed` or `prisma migrate dev`/`db seed`). Every provider, employer, and household detail
 * below is fictional - no real people, addresses, or documents.
 *
 * Idempotent: every write is an upsert keyed on a field the schema already makes unique (phone,
 * userId, City.nameEn, the ProviderServiceCategory compound key) or, where no unique constraint
 * exists yet (Office, ServiceCategory, FeeConfig - all small, fixed sets), a find-or-create. Safe
 * to run again against a database that already has this seed data.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { SRS_V2_FEE_CONFIG } from "../src/domain/fees";
import type { ProviderVerificationStatus } from "../src/domain/providerVerification";

/**
 * Not a real password hash (bcrypt/Argon2 hashing is FR-AUTH-01's job, built in Iteration 3,
 * which doesn't exist yet). Every seeded account shares this clearly-fake placeholder so nobody
 * mistakes it for a usable credential.
 */
const PLACEHOLDER_PASSWORD_HASH = "seed-fixture-not-a-real-password-hash";

interface CityRef {
  id: string;
  nameEn: string;
}

interface OfficeRef {
  id: string;
  cityId: string;
}

async function upsertOffice(prisma: PrismaClient, cityId: string, address: string): Promise<OfficeRef> {
  const existing = await prisma.office.findFirst({ where: { cityId } });
  if (existing) {
    return existing;
  }
  return prisma.office.create({ data: { cityId, address } });
}

async function seedCitiesAndOffices(
  prisma: PrismaClient
): Promise<{ douala: CityRef; bamenda: CityRef; offices: OfficeRef[] }> {
  const douala = await prisma.city.upsert({
    where: { nameEn: "Douala" },
    update: {},
    create: { nameEn: "Douala", nameFr: "Douala" },
  });
  const bamenda = await prisma.city.upsert({
    where: { nameEn: "Bamenda" },
    update: {},
    create: { nameEn: "Bamenda", nameFr: "Bamenda" },
  });

  const doualaOffice = await upsertOffice(prisma, douala.id, "12 Rue de la Joie, Akwa, Douala (placeholder address)");
  const bamendaOffice = await upsertOffice(prisma, bamenda.id, "8 Commercial Avenue, Bamenda (placeholder address)");

  return { douala, bamenda, offices: [doualaOffice, bamendaOffice] };
}

/** SRS §3.2/CLAUDE.md intro: the five Release 1 care categories. */
const CARE_CATEGORIES = [
  { nameEn: "Nanny", nameFr: "Nounou" },
  { nameEn: "House Help & Cleaning", nameFr: "Aide ménagère et nettoyage" },
  { nameEn: "Cook", nameFr: "Cuisinier(ère)" },
  { nameEn: "Elderly Care", nameFr: "Aide aux personnes âgées" },
  { nameEn: "Housemate Support", nameFr: "Soutien à domicile" },
] as const;

/** SRS §1.3 Release 4 home-service list - seeded inactive; FR-HOME-01 is not built yet. */
const HOME_SERVICE_CATEGORIES = [
  { nameEn: "Janitorial & Deep Cleaning", nameFr: "Nettoyage en profondeur" },
  { nameEn: "Housekeeping", nameFr: "Entretien ménager" },
  { nameEn: "Plumbing", nameFr: "Plomberie" },
  { nameEn: "Electrical Work", nameFr: "Travaux électriques" },
  { nameEn: "Repairs", nameFr: "Réparations" },
] as const;

async function upsertServiceCategory(
  prisma: PrismaClient,
  nameEn: string,
  nameFr: string,
  group: "CARE" | "HOME_SERVICE",
  pricingClass: "LONG_ALLOWED" | "SHORT_ONLY",
  isActive: boolean
) {
  const existing = await prisma.serviceCategory.findFirst({ where: { nameEn } });
  if (existing) {
    return existing;
  }
  return prisma.serviceCategory.create({
    data: { nameEn, nameFr, group, pricingClass, isActive, requiredVettingChecks: [] },
  });
}

async function seedServiceCategories(prisma: PrismaClient) {
  const careIds: string[] = [];
  for (const category of CARE_CATEGORIES) {
    const created = await upsertServiceCategory(
      prisma,
      category.nameEn,
      category.nameFr,
      "CARE",
      "LONG_ALLOWED",
      true
    );
    careIds.push(created.id);
  }
  for (const category of HOME_SERVICE_CATEGORIES) {
    await upsertServiceCategory(
      prisma,
      category.nameEn,
      category.nameFr,
      "HOME_SERVICE",
      "SHORT_ONLY",
      false
    );
  }
  return careIds;
}

/** The default BR-FEE table, mirrored from src/domain/fees.ts's SRS_V2_FEE_CONFIG. */
async function seedFeeConfig(prisma: PrismaClient) {
  const effectiveFrom = new Date(`${SRS_V2_FEE_CONFIG.effectiveFrom}T00:00:00.000Z`);
  const existing = await prisma.feeConfig.findFirst({ where: { effectiveFrom } });
  if (existing) {
    return existing;
  }
  return prisma.feeConfig.create({
    data: {
      effectiveFrom,
      shortJobRateBasisPoints: SRS_V2_FEE_CONFIG.shortJobRateBasisPoints,
      // src/domain's LoyaltyLevel[] has literal-typed fields that don't structurally match
      // Prisma's generic Json input type; it's still a plain JSON-serializable array.
      loyaltyLevels: SRS_V2_FEE_CONFIG.loyaltyLevels as unknown as Prisma.InputJsonValue,
    },
  });
}

const STAFF_ROLES = [
  "SUPER_ADMIN",
  "OPERATIONS_VETTING_OFFICER",
  "SUPPORT_AGENT",
  "FINANCE_OFFICER",
  "CONTENT_MANAGER",
] as const;

async function seedStaff(prisma: PrismaClient, offices: OfficeRef[]) {
  for (const [index, role] of STAFF_ROLES.entries()) {
    const phone = `+23760000${String(index + 1).padStart(3, "0")}`;
    await prisma.user.upsert({
      where: { phone },
      update: {},
      create: {
        phone,
        email: `${role.toLowerCase()}@seed.proaid.test`,
        passwordHash: PLACEHOLDER_PASSWORD_HASH,
        role,
        twoFactorEnabled: true, // FR-AUTH-08: staff accounts must use 2FA.
        staffOfficeId: offices[index % offices.length]?.id,
      },
    });
  }
}

/** Fictional first names + initial - no real people. */
const FICTIONAL_PROVIDER_NAMES = [
  "Amina N.",
  "Jean-Paul K.",
  "Grace T.",
  "Emmanuel F.",
  "Beatrice M.",
  "Olivier D.",
  "Clarisse E.",
  "Desmond A.",
  "Florence B.",
  "Patrick S.",
  "Ngozi I.",
  "Samuel W.",
  "Delphine O.",
  "Christian L.",
  "Marthe Y.",
  "Victor P.",
  "Agnes C.",
  "Herve R.",
  "Solange H.",
  "Brice G.",
] as const;

/** Cycled across the 20 fictional providers for a representative spread of §7.1 statuses. */
const VERIFICATION_STATUS_CYCLE: ProviderVerificationStatus[] = [
  "APPROVED",
  "APPROVED",
  "APPROVED",
  "APPROVED",
  "APPROVED",
  "APPROVED",
  "APPROVED",
  "APPROVED",
  "SUBMITTED",
  "SUBMITTED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_SCHEDULED",
  "UNDER_REVIEW",
  "UNDER_REVIEW",
  "PROFILE_INCOMPLETE",
  "PROFILE_INCOMPLETE",
  "REJECTED",
  "RENEWAL_REQUIRED",
  "SUSPENDED",
  "BANNED",
];

async function seedProviders(
  prisma: PrismaClient,
  douala: CityRef,
  bamenda: CityRef,
  careCategoryIds: string[]
) {
  for (const [index, fullName] of FICTIONAL_PROVIDER_NAMES.entries()) {
    const phone = `+23761${String(index + 1).padStart(6, "0")}`;
    const city = index % 2 === 0 ? douala : bamenda;
    const verificationStatus = VERIFICATION_STATUS_CYCLE[index];
    const availability = verificationStatus === "APPROVED" ? (index % 5 === 0 ? "ENGAGED" : "AVAILABLE") : "UNAVAILABLE";
    const primaryCategoryId = careCategoryIds[index % careCategoryIds.length];

    const user = await prisma.user.upsert({
      where: { phone },
      update: {},
      create: {
        phone,
        email: `provider${index + 1}@seed.proaid.test`,
        passwordHash: PLACEHOLDER_PASSWORD_HASH,
        role: "PROVIDER",
        status: verificationStatus === "BANNED" ? "SUSPENDED" : "ACTIVE",
      },
    });

    const provider = await prisma.providerProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        fullName,
        cityId: city.id,
        yearsExperience: 1 + (index % 8),
        languages: index % 3 === 0 ? ["English", "French"] : ["French"],
        workTypes: ["live-out", "part-time"], // FR-PROF-01's own wording; no enum defined yet.
        verificationStatus,
        availability,
      },
    });

    await prisma.providerServiceCategory.upsert({
      where: {
        providerProfileId_serviceCategoryId: {
          providerProfileId: provider.id,
          serviceCategoryId: primaryCategoryId,
        },
      },
      update: {},
      create: {
        providerProfileId: provider.id,
        serviceCategoryId: primaryCategoryId,
        isPrimary: true,
      },
    });
  }
}

/** Fictional employer household names - no real people. */
const FICTIONAL_EMPLOYER_NAMES = ["Household A", "Household B", "Household C", "Household D", "Household E"] as const;

async function seedEmployers(prisma: PrismaClient, douala: CityRef, bamenda: CityRef) {
  for (const [index, fullName] of FICTIONAL_EMPLOYER_NAMES.entries()) {
    const phone = `+23762${String(index + 1).padStart(6, "0")}`;
    const city = index % 2 === 0 ? douala : bamenda;

    const user = await prisma.user.upsert({
      where: { phone },
      update: {},
      create: {
        phone,
        email: `employer${index + 1}@seed.proaid.test`,
        passwordHash: PLACEHOLDER_PASSWORD_HASH,
        role: "EMPLOYER",
      },
    });

    await prisma.employerProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        fullName,
        cityId: city.id,
        referralCode: `SEED-EMP-${String(index + 1).padStart(2, "0")}`,
      },
    });
  }
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to seed: NODE_ENV is 'production'. This fixture data is for development and " +
        "preview databases only."
    );
  }

  const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL (or DIRECT_URL) must be set to seed a database - see .env.example.");
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg(connectionString) });

  try {
    const { douala, bamenda, offices } = await seedCitiesAndOffices(prisma);
    const careCategoryIds = await seedServiceCategories(prisma);
    await seedFeeConfig(prisma);
    await seedStaff(prisma, offices);
    await seedProviders(prisma, douala, bamenda, careCategoryIds);
    await seedEmployers(prisma, douala, bamenda);
    console.log("Seed complete.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
