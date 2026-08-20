import { HttpException, HttpStatus } from '@nestjs/common';
import type { HealthResponse } from './health.service';

export class HealthUnavailableException extends HttpException {
  constructor(response: HealthResponse) {
    super(response, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
