import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';

import { PrismaModule } from './prisma/prisma.module.js';
import { CentersModule } from './centers/centers.module.js';
import { StudentsModule } from './students/students.module.js';
import { DocumentsModule } from './documents/documents.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AnalyticsModule } from './analytics/analytics.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { TransfersModule } from './transfers/transfers.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ForeignStudentsModule } from './foreign-students/foreign-students.module.js';
import { TrackingModule } from './tracking/tracking.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config: Record<string, any>) => {
        const secret = config.JWT_SECRET;

        // Require exactly 32 cryptographically random bytes,
        // represented as 64 hexadecimal characters.
        if (
          typeof secret !== 'string' ||
          !/^[a-fA-F0-9]{64}$/.test(secret)
        ) {
          throw new Error(
            'FATAL SECURITY CONFIGURATION: JWT_SECRET must be a 64-character hexadecimal secret generated using a cryptographically secure random generator.',
          );
        }

        return config;
      },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        // Per client IP. Sized for a whole center (or the rectorat) working behind one shared
        // NAT IP: up to ~10 users, auditors opening several document images per student.
        limit: 1200,
      },
    ]),
    PrismaModule,
    AuthModule,
    UsersModule,
    CentersModule,
    StudentsModule,
    DocumentsModule,
    AuditModule,
    AnalyticsModule,
    SettingsModule,
    TransfersModule,
    AdminModule,
    ForeignStudentsModule,
    TrackingModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule { }
