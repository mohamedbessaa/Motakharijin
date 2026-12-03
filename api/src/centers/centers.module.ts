import { Module } from '@nestjs/common';
import { CentersController } from './centers.controller.js';
import { CentersService } from './centers.service.js';
import { CenterOperatorsController } from './center-operators.controller.js';
import { CenterOperatorsService } from './center-operators.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { DocumentsModule } from '../documents/documents.module.js';

@Module({
  imports: [AuthModule, DocumentsModule],
  controllers: [CentersController, CenterOperatorsController],
  providers: [CentersService, CenterOperatorsService],
  exports: [CentersService, CenterOperatorsService],
})
export class CentersModule {}
