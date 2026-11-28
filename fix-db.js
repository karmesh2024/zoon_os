const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  try {
    await prisma.$executeRawUnsafe(`ALTER TABLE function_pipelines ADD COLUMN IF NOT EXISTS edges JSONB;`);
    console.log('Successfully added edges column to function_pipelines');
  } catch (error) {
    console.error('Error adding edges column:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
