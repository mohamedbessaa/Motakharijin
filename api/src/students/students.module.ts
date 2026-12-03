import { Module } from '@nestjs/common';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';
import { ImportService } from './import.service.js';
import { ExcelService } from '../import/excel.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [StudentsController],
  providers: [StudentsService, ImportService, ExcelService],
  exports: [StudentsService, ImportService, ExcelService],
})
export class StudentsModule {}
