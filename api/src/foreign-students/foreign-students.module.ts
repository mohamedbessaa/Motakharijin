import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { ForeignStudentsController } from './foreign-students.controller.js';
import { ForeignStudentsService } from './foreign-students.service.js';

@Module({
  imports: [AuthModule, DocumentsModule],
  controllers: [ForeignStudentsController],
  providers: [ForeignStudentsService],
})
export class ForeignStudentsModule {}
