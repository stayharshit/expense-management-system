import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PERMISSIONS, ROLE_PERMISSION_MAP, SYSTEM_ROLES } from "../src/config/permissions.js";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // Permissions
  const allPermissions = Object.values(PERMISSIONS);
  for (const key of allPermissions) {
    await prisma.permission.upsert({
      where: { key },
      create: { key, description: key.replace(/:/g, " ") },
      update: {},
    });
  }

  const permissionRecords = await prisma.permission.findMany();
  const permByKey = Object.fromEntries(permissionRecords.map((p) => [p.key, p.id]));

  // Roles
  for (const [roleName, permKeys] of Object.entries(ROLE_PERMISSION_MAP)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      create: {
        name: roleName,
        description: `System role: ${roleName}`,
        isSystem: true,
      },
      update: {},
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: permKeys.map((key) => ({
        roleId: role.id,
        permissionId: permByKey[key],
      })),
    });
  }

  // Categories
  const categories = [
    { name: "Travel", description: "Flights, hotels, taxis, mileage" },
    { name: "Food", description: "Meals, team lunches, client dining" },
    { name: "Office Supplies", description: "Stationery, equipment, software" },
    { name: "Training", description: "Courses, conferences, certifications" },
    { name: "Other", description: "Miscellaneous expenses" },
  ];

  for (const cat of categories) {
    await prisma.expenseCategory.upsert({
      where: { name: cat.name },
      create: cat,
      update: {},
    });
  }

  const password = await bcrypt.hash("password123", 10);

  // Users
  const admin = await prisma.user.upsert({
    where: { email: "admin@company.com" },
    create: {
      email: "admin@company.com",
      passwordHash: password,
      name: "System Admin",
      department: "IT",
    },
    update: {},
  });

  const ceo = await prisma.user.upsert({
    where: { email: "ceo@company.com" },
    create: {
      email: "ceo@company.com",
      passwordHash: password,
      name: "Alex CEO",
      department: "Executive",
    },
    update: {},
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@company.com" },
    create: {
      email: "manager@company.com",
      passwordHash: password,
      name: "Jordan Manager",
      department: "Engineering",
    },
    update: {},
  });

  const employee1 = await prisma.user.upsert({
    where: { email: "alice@company.com" },
    create: {
      email: "alice@company.com",
      passwordHash: password,
      name: "Alice Engineer",
      department: "Engineering",
      managerId: manager.id,
    },
    update: { managerId: manager.id },
  });

  const employee2 = await prisma.user.upsert({
    where: { email: "bob@company.com" },
    create: {
      email: "bob@company.com",
      passwordHash: password,
      name: "Bob Developer",
      department: "Engineering",
      managerId: manager.id,
    },
    update: { managerId: manager.id },
  });

  const finance = await prisma.user.upsert({
    where: { email: "finance@company.com" },
    create: {
      email: "finance@company.com",
      passwordHash: password,
      name: "Fiona Finance",
      department: "Finance",
    },
    update: {},
  });

  const hr = await prisma.user.upsert({
    where: { email: "hr@company.com" },
    create: {
      email: "hr@company.com",
      passwordHash: password,
      name: "Hannah HR",
      department: "HR",
    },
    update: {},
  });

  const roleMap = Object.fromEntries(
    (await prisma.role.findMany()).map((r) => [r.name, r.id])
  );

  const assignments: [string, string][] = [
    [admin.id, SYSTEM_ROLES.ADMIN],
    [ceo.id, SYSTEM_ROLES.CEO],
    [manager.id, SYSTEM_ROLES.LINE_MANAGER],
    [employee1.id, SYSTEM_ROLES.EMPLOYEE],
    [employee2.id, SYSTEM_ROLES.EMPLOYEE],
    [finance.id, SYSTEM_ROLES.FINANCE],
    [hr.id, SYSTEM_ROLES.HR],
  ];

  for (const [userId, roleName] of assignments) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: roleMap[roleName] } },
      create: { userId, roleId: roleMap[roleName] },
      update: {},
    });
  }

  // Sample expenses
  const travelCat = await prisma.expenseCategory.findUnique({ where: { name: "Travel" } });
  const foodCat = await prisma.expenseCategory.findUnique({ where: { name: "Food" } });

  if (travelCat && foodCat) {
    const existing = await prisma.expense.count();
    if (existing === 0) {
      await prisma.expense.createMany({
        data: [
          {
            title: "Client site visit - taxi",
            amount: 45.5,
            categoryId: travelCat.id,
            submittedById: employee1.id,
            expenseDate: new Date("2025-06-01"),
            status: "APPROVED",
            reviewedById: manager.id,
            reviewNote: "Approved - valid client travel",
          },
          {
            title: "Team lunch",
            amount: 120.0,
            categoryId: foodCat.id,
            submittedById: employee2.id,
            expenseDate: new Date("2025-06-10"),
            status: "PENDING",
          },
          {
            title: "Conference flight",
            amount: 450.0,
            categoryId: travelCat.id,
            submittedById: employee1.id,
            expenseDate: new Date("2025-06-12"),
            status: "PENDING",
          },
        ],
      });
    }
  }

  console.log("Seed complete. Demo accounts (password: password123):");
  console.log("  admin@company.com     - Admin");
  console.log("  manager@company.com   - Line Manager");
  console.log("  alice@company.com     - Employee");
  console.log("  bob@company.com       - Employee");
  console.log("  finance@company.com   - Finance");
  console.log("  hr@company.com        - HR");
  console.log("  ceo@company.com       - CEO");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
