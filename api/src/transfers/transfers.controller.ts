import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Role, TransferStatus } from '@prisma/client';
import { TransfersService } from './transfers.service.js';
import { InitiateTransferDto } from './dto/initiate-transfer.dto.js';

@ApiTags('transfers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('transfers')
export class TransfersController {
  constructor(private readonly transfersService: TransfersService) {}

  @Post()
  @Roles(
    Role.CENTRAL_ADMIN,
    Role.CENTER_LICENCE,
    Role.CENTER_MASTER,
    Role.SUPER_OPERATOR,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR
  )
  @ApiOperation({
    summary: "Effectuer un transfert direct d'étudiant",
    description:
      "Permet aux centres ou aux auditeurs d'effectuer un transfert direct et immédiat d'un étudiant vers un autre centre. L'audit central SDED conserve une visibilité complète sur le registre des transferts.",
  })
  @ApiResponse({ status: 201, description: 'Transfert effectué et étudiant réaffecté avec succès.' })
  async initiateTransfer(
    @Body() dto: InitiateTransferDto,
    @CurrentUser() user: any
  ) {
    return this.transfersService.initiateTransfer(dto, user);
  }

  @Get()
  @Roles(
    Role.SUPER_OPERATOR,
    Role.CENTRAL_AUDITOR,
    Role.SUB_AUDITOR,
    Role.CENTRAL_ADMIN
  )
  @ApiOperation({
    summary: 'Consulter le registre des transferts',
    description:
      'Renvoie les transferts liés au centre connecté (pour les opérateurs) ou tous les transferts (pour les auditeurs).',
  })
  @ApiResponse({ status: 200, description: 'Liste des transferts récupérée.' })
  async findAll(
    @CurrentUser() user: any,
    @Query('status') status?: TransferStatus,
    @Query('search') search?: string,
    @Query('academicYearId') academicYearId?: string
  ) {
    return this.transfersService.findAll(user, {
      status,
      search,
      academicYearId: academicYearId ? Number(academicYearId) : undefined,
    });
  }
}

