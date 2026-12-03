import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CenterOwnershipGuard } from './center-ownership.guard.js';

describe('CenterOwnershipGuard', () => {
  let guard: CenterOwnershipGuard;

  beforeEach(() => {
    guard = new CenterOwnershipGuard();
  });

  const createMockContext = (user: any, params: any = {}, query: any = {}, body: any = {}): ExecutionContext => {
    const request = {
      user,
      params,
      query,
      body,
      centerId: undefined as number | undefined,
    };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  };

  it('should throw UnauthorizedException if no user is present', () => {
    const ctx = createMockContext(null);
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('should allow CENTRAL_ADMIN to bypass center check', () => {
    const ctx = createMockContext({
      id: 1,
      role: Role.CENTRAL_ADMIN,
      centerId: null,
    }, { centerId: '99' });

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should allow CENTRAL_AUDITOR to bypass center check', () => {
    const ctx = createMockContext({
      id: 2,
      role: Role.CENTRAL_AUDITOR,
      centerId: null,
    }, { centerId: '42' });

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('should allow CENTER_LICENCE accessing their assigned centerId', () => {
    const user = { id: 3, role: Role.CENTER_LICENCE, centerId: 5 };
    const ctx = createMockContext(user, { centerId: '5' });

    expect(guard.canActivate(ctx)).toBe(true);
    const req = ctx.switchToHttp().getRequest();
    expect(req.centerId).toBe(5);
  });

  it('should allow CENTER_MASTER accessing their assigned centerId via query params', () => {
    const user = { id: 4, role: Role.CENTER_MASTER, centerId: 8 };
    const ctx = createMockContext(user, {}, { centerId: '8' });

    expect(guard.canActivate(ctx)).toBe(true);
    const req = ctx.switchToHttp().getRequest();
    expect(req.centerId).toBe(8);
  });

  it('should deny CENTER_LICENCE attempting to access another centerId', () => {
    const user = { id: 3, role: Role.CENTER_LICENCE, centerId: 5 };
    const ctx = createMockContext(user, { centerId: '12' });

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('should deny CENTER_MASTER if user has no assigned centerId', () => {
    const user = { id: 4, role: Role.CENTER_MASTER, centerId: null };
    const ctx = createMockContext(user, { centerId: '1' });

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('should automatically bind centerId when no target centerId is explicitly specified', () => {
    const user = { id: 5, role: Role.CENTER_LICENCE, centerId: 7 };
    const ctx = createMockContext(user);

    expect(guard.canActivate(ctx)).toBe(true);
    const req = ctx.switchToHttp().getRequest();
    expect(req.centerId).toBe(7);
  });
});
