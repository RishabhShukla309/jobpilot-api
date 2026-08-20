import { Controller, Get, Header, HttpCode, HttpStatus } from '@nestjs/common';
import { HealthService } from './health.service';
import type { HealthResponse } from './health.service';
import { HealthUnavailableException } from './health-unavailable.exception';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  live(): HealthResponse {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready(): Promise<HealthResponse> {
    const result = await this.healthService.checkReadiness();

    if (result.status === 'down') {
      throw new HealthUnavailableException(result);
    }

    return result;
  }
}
