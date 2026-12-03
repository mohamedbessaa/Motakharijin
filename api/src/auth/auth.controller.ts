import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { UpdatePasswordDto } from './dto/update-password.dto.js';
import { UpdateInitialPasswordDto } from './dto/update-initial-password.dto.js';
import { UpdateHotkeysDto } from '../users/dto/update-hotkeys.dto.js';
import { CreateUserDto } from '../users/dto/create-user.dto.js';
import { UpdateUserDto } from '../users/dto/update-user.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { Roles } from './decorators/roles.decorator.js';
import { CurrentUser } from './decorators/current-user.decorator.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Exposes POST /api/auth/login endpoint with HTTP 200 status code
   * Throttled to 30 requests/minute per client IP (a center behind one NAT IP logs in together);
   * per-account brute-force protection (lock after 5 failures per IP+username) is in AuthService.
   */
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Connexion utilisateur et émission du jeton JWT' })
  @ApiResponse({
    status: 200,
    description: 'Connexion réussie avec token JWT et profil utilisateur',
  })
  @ApiResponse({
    status: 401,
    description: 'Identifiants invalides ou compte inactif',
  })
  async login(
    @Body() loginDto: LoginDto,
    @Req() req: any,
    @Res({ passthrough: true }) res?: Response,
  ) {
    // req.ip is the real client IP (resolved from X-Forwarded-For only through the trusted proxy,
    // see main.ts). Reading the header directly would let a client spoof its IP and dodge the lock.
    const rawIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
    const result = await this.authService.login(loginDto, rawIp);

    if (res && typeof res.cookie === 'function') {
      const isProduction = process.env.NODE_ENV === 'production';
      res.cookie('access_token', result.accessToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'lax',
        path: '/',
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
      });
    }

    return result;
  }

  /**
   * Exposes POST /api/auth/logout endpoint
   */
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Déconnexion utilisateur et enregistrement d’activité' })
  @ApiResponse({
    status: 200,
    description: 'Déconnexion réussie et enregistrée',
  })
  async logout(
    @CurrentUser() user: any,
    @Res({ passthrough: true }) res?: Response,
  ) {
    if (res && typeof res.clearCookie === 'function') {
      const isProduction = process.env.NODE_ENV === 'production';
      res.clearCookie('access_token', {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: isProduction,
      });
      res.clearCookie('accessToken', {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: isProduction,
      });
    }
    return this.authService.logout(user.id);
  }

  /**
   * Exposes GET /api/auth/me to return current authenticated user claims
   */
  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Récupérer les revendications de l’utilisateur connecté' })
  @ApiResponse({
    status: 200,
    description: 'Revendications de l’utilisateur authentifié',
  })
  async getMe(@CurrentUser() user: any) {
    return user;
  }

  /**
   * Exposes GET /api/auth/profile to return full detailed profile of logged-in user
   */
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Récupérer le profil complet de l’utilisateur connecté' })
  @ApiResponse({
    status: 200,
    description: 'Détails du profil, centre rattaché et portées d’audit',
  })
  async getProfile(@CurrentUser() user: any) {
    return this.authService.getProfile(user.id);
  }

  /**
   * Exposes PATCH /api/auth/password to update user's password after validation
   */
  @UseGuards(JwtAuthGuard)
  @Patch('password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Modifier le mot de passe de l’utilisateur connecté' })
  @ApiResponse({
    status: 200,
    description: 'Mot de passe mis à jour avec succès',
  })
  @ApiResponse({
    status: 400,
    description: 'Mot de passe actuel incorrect ou nouveau mot de passe invalide',
  })
  async updatePassword(
    @CurrentUser() user: any,
    @Body() dto: UpdatePasswordDto,
  ) {
    return this.authService.updatePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  /**
   * Exposes POST /api/auth/update-initial-password
   * Enforces changing the temporary initial password on first login
   */
  @UseGuards(JwtAuthGuard)
  @Post('update-initial-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mettre a jour le mot de passe initial lors de la premiere connexion' })
  @ApiResponse({
    status: 200,
    description: 'Mot de passe initial mis a jour avec succes',
  })
  @ApiResponse({
    status: 400,
    description: 'Mot de passe temporaire incorrect ou nouveau mot de passe non conforme',
  })
  async updateInitialPassword(
    @CurrentUser() user: any,
    @Body() dto: UpdateInitialPasswordDto,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const result = await this.authService.updateInitialPassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
    );

    if (res && typeof res.cookie === 'function' && result.accessToken) {
      const isProduction = process.env.NODE_ENV === 'production';
      res.cookie('access_token', result.accessToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: 'lax',
        path: '/',
        maxAge: 24 * 60 * 60 * 1000,
      });
    }

    return result;
  }

  /**
   * Exposes POST /api/auth/heartbeat to record real-time operator presence.
   */
  @UseGuards(JwtAuthGuard)
  @SkipThrottle() // presence ping every 30 s per open tab: must never consume the request budget
  @Post('heartbeat')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enregistrer le signal de présence (heartbeat) de l’utilisateur connecté' })
  @ApiResponse({
    status: 200,
    description: 'Signal de présence enregistré avec succès',
  })
  async heartbeat(@CurrentUser() user: any) {
    return this.authService.updateLastActive(user.id);
  }

  /**
   * Exposes PATCH /api/auth/profile/hotkeys to update Focus Mode hotkeys
   */
  @UseGuards(JwtAuthGuard)
  @Patch('profile/hotkeys')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Mettre a jour les raccourcis clavier du mode focus' })
  async updateHotkeys(
    @CurrentUser() user: any,
    @Body() dto: UpdateHotkeysDto,
  ) {
    return this.authService.updateHotkeys(user.id, dto);
  }

  /**
   * GET /api/auth/users
   * Lists all platform users across all centers and central roles.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Get('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lister tous les comptes utilisateurs de la plateforme' })
  async findAllUsers() {
    return this.authService.findAllUsers();
  }

  /**
   * POST /api/auth/users
   * Creates a new user account with role and optional regional center.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Post('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Créer un nouvel utilisateur (Agent régional ou Auditeur)' })
  async createUser(@Body() dto: CreateUserDto) {
    return this.authService.createUser(dto);
  }

  /**
   * PATCH /api/auth/users/:id
   * Updates an existing user's details or resets password.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Patch('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Modifier les informations d’un compte utilisateur' })
  async updateUser(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.authService.updateUser(parseInt(id, 10), dto);
  }

  /**
   * PATCH /api/auth/users/:id/toggle-status
   * Activates or deactivates a user account.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Patch('users/:id/toggle-status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activer ou désactiver un compte utilisateur' })
  async toggleUserStatus(@Param('id') id: string) {
    return this.authService.toggleUserStatus(parseInt(id, 10));
  }

  /**
   * DELETE /api/auth/users/:id
   * Deletes a user account.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Delete('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Supprimer un compte utilisateur (Safe Delete)' })
  @ApiResponse({ status: 200, description: 'Compte utilisateur vierge supprimé avec succès.' })
  @ApiResponse({ status: 409, description: 'Suppression bloquée : compte lié à des documents ou audits existants.' })
  async deleteUser(@Param('id') id: string, @CurrentUser() user: any) {
    return this.authService.deleteUser(parseInt(id, 10), user?.id);
  }

  /**
   * GET /api/auth/users/:id/audit-logs
   * Retrieves immutable audit trail and activity metrics for a specific user.
   * Restricted strictly to CENTRAL_ADMIN.
   */
  @Get('users/:id/audit-logs')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.CENTRAL_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consulter le journal d audit et d activite d un utilisateur' })
  async getUserAuditLogs(
    @Param('id') id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.authService.getUserAuditLogs(
      parseInt(id, 10),
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 50,
      startDate,
      endDate,
    );
  }
}

