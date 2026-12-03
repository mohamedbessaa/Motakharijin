import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ExcelMappingService } from './excel-mapping.service.js';
import { ExcelMappingController } from './excel-mapping.controller.js';

@Module({
  imports: [PrismaModule],
  controllers: [ExcelMappingController],
  providers: [ExcelMappingService],
  exports: [ExcelMappingService],
})
export class SettingsModule {}
