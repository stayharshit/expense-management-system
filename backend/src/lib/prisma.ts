import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

export async function getUserPermissions(userId: string): Promise<string[]> {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: {
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  });

  const permissionSet = new Set<string>();
  for (const ur of userRoles) {
    for (const rp of ur.role.permissions) {
      permissionSet.add(rp.permission.key);
    }
  }
  return Array.from(permissionSet);
}

export async function getUserWithRoles(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: { include: { role: true } },
      manager: { select: { id: true, name: true, email: true } },
    },
  });
}
