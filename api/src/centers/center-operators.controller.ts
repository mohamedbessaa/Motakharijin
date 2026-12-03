import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CenterOperatorsService } from './center-operators.service.js';
import { CreateOperatorDto } from './dto/create-operator.dto.js';
import { UpdateOperatorDto } from './dto/update-operator.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@ApiTags('center-operators')
@Controller('center')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CenterOperatorsController {
  constructor(
    private readonly centerOperatorsService: CenterOperatorsService,
  ) {}

  private async resolveCenterId(user: any, requestedCenterId?: string | number): Promise<number> {
    if (user.role === Role.SUPER_OPERATOR) {
      if (!user.centerId) {
        throw new ForbiddenException(
          'Accès refusé : votre compte Directeur de centre n’est rattaché à aucun centre régional.',
        );
      }
      return user.centerId;
    }

    if (user.role === Role.CENTRAL_ADMIN) {
      if (requestedCenterId) {
        return Number(requestedCenterId);
      }
      if (user.centerId) {
        return user.centerId;
      }
      const firstActiveId = await this.centerOperatorsService.resolveFirstActiveCenterId();
      if (firstActiveId) {
        return firstActiveId;
      }
      throw new BadRequestException(
        'Veuillez spécifier le paramètre centerId pour consulter ou gérer les opérateurs d’un centre.',
      );
    }

    throw new ForbiddenException(
      'Accès refusé : privilèges insuffisants pour gérer les opérateurs de centre.',
    );
  }

  /**
   * GET /api/center/operators
   * Lists operators for the center
   */
  @Get('operators')
  @Roles(Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN)
  @ApiOperation({ summary: 'Lister les opérateurs du centre régional' })
  @ApiQuery({ name: 'centerId', required: false, type: Number })
  async getOperators(
    @CurrentUser() user: any,
    @Query('centerId') centerIdParam?: string,
  ) {
    const centerId = await this.resolveCenterId(user, centerIdParam);
    return this.centerOperatorsService.getCenterOperators(centerId);
  }

  /**
   * POST /api/center/operators
   * Creates a new operator account for the center
   */
  @Post('operators')
  @Roles(Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer un nouvel opérateur pour le centre' })
  async createOperator(
    @CurrentUser() user: any,
    @Body() dto: CreateOperatorDto,
    @Query('centerId') centerIdParam?: string,
  ) {
    const centerId = await this.resolveCenterId(user, centerIdParam);
    return this.centerOperatorsService.createCenterOperator(centerId, dto);
  }

  /**
   * PATCH /api/center/operators/:id
   * Updates an existing operator
   */
  @Patch('operators/:id')
  @Roles(Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN)
  @ApiOperation({ summary: 'Modifier un compte opérateur de son centre' })
  @ApiParam({ name: 'id', type: Number })
  async updateOperator(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() dto: UpdateOperatorDto,
    @Query('centerId') centerIdParam?: string,
  ) {
    const operatorId = parseInt(id, 10);
    if (isNaN(operatorId)) {
      throw new BadRequestException('ID opérateur invalide.');
    }
    const centerId = await this.resolveCenterId(user, centerIdParam);
    return this.centerOperatorsService.updateCenterOperator(
      centerId,
      operatorId,
      dto,
    );
  }

  /**
   * DELETE /api/center/operators/:id
   * Deactivates or removes an operator
   */
  @Delete('operators/:id')
  @Roles(Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Désactiver ou supprimer un opérateur du centre' })
  @ApiParam({ name: 'id', type: Number })
  async deleteOperator(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Query('centerId') centerIdParam?: string,
  ) {
    const operatorId = parseInt(id, 10);
    if (isNaN(operatorId)) {
      throw new BadRequestException('ID opérateur invalide.');
    }
    const centerId = await this.resolveCenterId(user, centerIdParam);
    return this.centerOperatorsService.deleteCenterOperator(
      centerId,
      operatorId,
    );
  }

  /**
   * GET /api/center/analytics/operators
   * Aggregates operator productivity statistics for today
   */
  @Get('analytics/operators')
  @Roles(Role.SUPER_OPERATOR, Role.CENTRAL_ADMIN)
  @ApiOperation({
    summary: 'Suivi de productivité quotidienne des opérateurs du centre',
  })
  @ApiQuery({ name: 'centerId', required: false, type: Number })
  async getOperatorAnalytics(
    @CurrentUser() user: any,
    @Query('centerId') centerIdParam?: string,
  ) {
    const centerId = await this.resolveCenterId(user, centerIdParam);
    return this.centerOperatorsService.getOperatorAnalytics(centerId);
  }
}

