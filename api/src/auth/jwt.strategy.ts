import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service.js';

export interface JwtPayload {
  sub: number;
  username: string;
  role: string;
  centerId?: number | null;
  mustChangePassword?: boolean;
  iat?: number;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    const secret = configService.getOrThrow<string>('JWT_SECRET');

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: any) => {
          if (!req || !req.headers) return null;
          return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
        },
        (req: any) => {
          if (!req) return null;
          if (req.cookies && (req.cookies.access_token || req.cookies.accessToken)) {
            return req.cookies.access_token || req.cookies.accessToken;
          }
          if (req.headers && req.headers.cookie) {
            const match = req.headers.cookie.match(/(?:^|;\s*)(?:accessToken|access_token)=([^;]+)/);
            return match ? decodeURIComponent(match[1]) : null;
          }
          return null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ['HS256'],
      issuer: 'motakharijin-api',
      audience: 'motakharijin-client',
    });
  }

  async validate(payload: JwtPayload) {
    if (!payload?.sub) {
      throw new UnauthorizedException('Jeton JWT invalide');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        center: true,
        auditorScopes: {
          include: {
            center: true,
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Utilisateur introuvable ou compte inactif');
    }

    if (user.center && !user.center.isActive) {
      throw new UnauthorizedException('Le centre rattaché à ce compte est inactif');
    }

    // Returned object is automatically injected into request.user by Passport
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      centerId: user.centerId,
      center: user.center,
      mustChangePassword: user.mustChangePassword,
      auditorScopes: user.auditorScopes || [],
    };
  }
}
