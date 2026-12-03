import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller.js';
import { DocumentTypesController } from './document-types.controller.js';
import { DocumentsService } from './documents.service.js';
import { LocalStorageService } from './local-storage.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [DocumentsController, DocumentTypesController],
  providers: [DocumentsService, LocalStorageService],
  exports: [DocumentsService, LocalStorageService],
})
export class DocumentsModule {}
