import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { Role } from '@prisma/client';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: any;

  beforeEach(async () => {
    authService = {
      login: vi.fn(),
      getProfile: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should call authService.login and return token and user profile', async () => {
    const mockResponse = {
      accessToken: 'sample_token',
      access_token: 'sample_token',
      user: {
        id: 1,
        username: 'admin.sded',
        fullName: 'SDED Director',
        role: Role.CENTRAL_ADMIN,
        centerId: null,
        center: null,
      },
    };
    authService.login.mockResolvedValue(mockResponse);

    const dto = { username: 'admin.sded', password: 'password123' };
    const mockReq = { headers: {}, ip: '127.0.0.1' } as any;
    const result = await controller.login(dto, mockReq);

    expect(authService.login).toHaveBeenCalledWith(dto, '127.0.0.1');
    expect(result).toBe(mockResponse);
  });

  it('should return current user in getProfile', async () => {
    const mockUser = {
      id: 1,
      username: 'admin.sded',
      role: Role.CENTRAL_ADMIN,
    };
    authService.getProfile.mockResolvedValue(mockUser);

    const result = await controller.getProfile(mockUser);
    expect(result).toBe(mockUser);
  });
});
