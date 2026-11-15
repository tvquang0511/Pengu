import { Injectable } from '@nestjs/common';
import { ComicStatus } from '@storycanvas/contracts';

@Injectable()
export class AppService {
  getHello(): string {
    return `Hello World! (${ComicStatus.DRAFT})`;
  }
}
